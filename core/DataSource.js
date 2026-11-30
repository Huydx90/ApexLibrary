/**
 * ApexGrid v2.0 — DataSource.js
 * Tầng dữ liệu trung tâm: hỗ trợ local array, remote API, filter/sort/paging,
 * lookup với cache, CRUD operations.
 */

import { TypeSystem } from './TypeSystem.js';
import { CustomStore } from './CustomStore.js';

/** Cache đơn giản cho lookup URL */
const _lookupCache = new Map();

export class DataSource {
  constructor(options = {}) {
    this.opts = {
      key:         'id',
      remote:      false,
      url:         null,
      method:      'GET',
      headers:     {},
      dataField:   null,   // path vào response JSON, VD: 'data' hoặc 'result.items'
      totalField:  null,   // path lấy totalCount từ response
      data:        [],
      store:       null,   // CustomStore instance (hoặc { key, load, insert, update, remove })
      pageSize:    20,
      onLoading:   null,
      onLoaded:    null,
      onError:     null,
      ...options,
    };

    // Cho phép truyền store dạng plain object { load, insert, update, remove }
    // — tự động bọc thành CustomStore, không bắt buộc phải `new CustomStore(...)`.
    if (this.opts.store && !(this.opts.store instanceof CustomStore)) {
      this.opts.store = new CustomStore(this.opts.store);
    }

    this._store     = [...(this.opts.data || [])];
    this._total     = this._store.length;
    this._cache     = null;
    this._loading   = false;
    this._pending   = 0;     // số request load() đang chạy
    this._loadSeq   = 0;     // tăng mỗi lần load() — để caller bỏ kết quả cũ
    this._listeners = {};
  }

  // ── Event emitter ──────────────────────────────────────
  on(event, fn) {
    if (!this._listeners[event]) this._listeners[event] = [];
    this._listeners[event].push(fn);
    return this;
  }
  _emit(event, ...args) {
    (this._listeners[event] || []).forEach(fn => fn(...args));
  }

  // ── Main load ──────────────────────────────────────────
  /**
   * @param {object} params
   * @param {number}  params.skip
   * @param {number}  params.take
   * @param {string}  params.search     - global keyword
   * @param {Array}   params.filter     - [{field,op,value,value2,logic}]
   * @param {Array}   params.sort       - [{field,dir}]
   * @param {boolean} params.requireTotalCount
   */
  async load(params = {}) {
    // Trước đây: đang load thì trả ngay { data: [] } cho lần gọi sau → grid
    // hiển thị trống rồi bị kết quả CŨ của request đầu đè lên (vd gõ tìm
    // kiếm nhanh). Giờ mọi lần gọi đều chạy thật; kết quả có kèm `seq`
    // (không enumerable) để caller tự bỏ qua response đã lỗi thời.
    const seq = ++this._loadSeq;
    this._pending++;
    this._loading = true;
    this._emit('loading', params);
    this.opts.onLoading && this.opts.onLoading(params);

    try {
      let result;
      if (this.opts.store) {
        result = await this._loadFromStore(params);
      } else if (this.opts.remote && this.opts.url) {
        result = await this._loadRemote(params);
      } else {
        result = this._loadLocal(params);
      }
      Object.defineProperty(result, 'seq', { value: seq, enumerable: false });
      this._emit('loaded', result);
      this.opts.onLoaded && this.opts.onLoaded(result);
      return result;
    } catch (err) {
      this._emit('error', err);
      this.opts.onError && this.opts.onError(err);
      console.error('[DataSource]', err);
      const empty = { data: [], totalCount: 0 };
      Object.defineProperty(empty, 'seq', { value: seq, enumerable: false });
      return empty;
    } finally {
      this._pending--;
      this._loading = this._pending > 0;
    }
  }

  // ── Remote load ────────────────────────────────────────
  async _loadRemote(params) {
    const { skip = 0, take = this.opts.pageSize, search, filter, sort } = params;
    const url   = new URL(this.opts.url, location.href);
    const isGet = (this.opts.method || 'GET').toUpperCase() === 'GET';

    let fetchOpts = {
      method: this.opts.method || 'GET',
      headers: { 'Content-Type': 'application/json', ...this.opts.headers },
    };

    const body = { skip, take };
    if (search) body.search = search;
    if (filter?.length) body.filter = filter;
    if (sort?.length)   body.sort   = sort;

    if (isGet) {
      Object.entries(body).forEach(([k, v]) =>
        url.searchParams.set(k, typeof v === 'object' ? JSON.stringify(v) : v)
      );
    } else {
      fetchOpts.body = JSON.stringify(body);
    }

    const res = await fetch(url.toString(), fetchOpts);
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);

    const raw = await res.json();
    const data       = this._extractPath(raw, this.opts.dataField) || raw;
    const totalCount = this.opts.totalField
      ? Number(this._extractPath(raw, this.opts.totalField) || 0)
      : (Array.isArray(data) ? data.length : 0);

    return { data: Array.isArray(data) ? data : [], totalCount };
  }

  _extractPath(obj, path) {
    if (!path) return obj;
    return path.split('.').reduce((o, k) => o?.[k], obj);
  }

  // ── Load qua CustomStore ────────────────────────────────
  // loadOptions dùng tên field giống DevExtreme (skip, take, filter, sort,
  // searchValue) để quen thuộc với ai từng dùng CustomStore của DevExtreme.
  // Hàm load() của store có thể trả về mảng thuần HOẶC {data, totalCount}.
  async _loadFromStore(params) {
    const { skip = 0, take = this.opts.pageSize, search, filter, sort } = params;
    const loadOptions = { skip, take };
    if (search)        loadOptions.searchValue = search;
    if (filter?.length) loadOptions.filter = filter;
    if (sort?.length)   loadOptions.sort   = sort;

    const raw = await this.opts.store.load(loadOptions);
    if (Array.isArray(raw)) {
      return { data: raw, totalCount: raw.length };
    }
    return {
      data:       Array.isArray(raw?.data) ? raw.data : [],
      totalCount: Number(raw?.totalCount ?? raw?.data?.length ?? 0),
    };
  }

  // ── CRUD qua CustomStore (dùng bởi ApexGrid khi dataSource.store được cấu hình) ──
  hasStore() { return !!this.opts.store; }
  insertRemote(values)      { return this.opts.store.insert(values); }
  updateRemote(key, values) { return this.opts.store.update(key, values); }
  removeRemote(key)         { return this.opts.store.remove(key); }

  // ── Local load ─────────────────────────────────────────
  _loadLocal(params) {
    const { skip = 0, take = this.opts.pageSize, search, filter, sort } = params;
    let data = [...this._store];

    // 1. Global search
    if (search && search.trim()) {
      const kw = search.trim().toLowerCase();
      data = data.filter(row =>
        Object.values(row).some(v =>
          v !== null && typeof v === 'object' ? false : String(v ?? '').toLowerCase().includes(kw))
      );
    }

    // 2. Column filters
    if (filter?.length) {
      data = this._applyFilter(data, filter);
    }

    // 3. Sort
    if (sort?.length) {
      data = this._applySort(data, sort);
    }

    const totalCount = data.length;

    // 4. Pagination
    if (take > 0) {
      data = data.slice(skip, skip + take);
    }

    return { data, totalCount };
  }

  _applyFilter(data, filterGroup, columns = []) {
    // Build dataType map from columns
    const dataTypeMap = {};
    columns.forEach(col => {
      if (col.field && col.dataType) dataTypeMap[col.field] = col.dataType;
    });

    // Hỗ trợ cả flat array (legacy) và nested {logic, rules}
    if (!Array.isArray(filterGroup)) {
      return this._applyFilterGroup(data, filterGroup, dataTypeMap);
    }

    // flat array: treat as AND
    return data.filter(row =>
      filterGroup.every(rule => {
        if (rule.rules) return this._matchGroup(row, rule, dataTypeMap); // nested group
        const val = this._getField(row, rule.field);
        return TypeSystem.applyOperator(val, rule.op, rule.value, rule.value2, rule.dataType || dataTypeMap[rule.field]);
      })
    );
  }

  _applyFilterGroup(data, group, dataTypeMap = {}) {
    return data.filter(row => this._matchGroup(row, group, dataTypeMap));
  }

  _matchGroup(row, group, dataTypeMap = {}) {
    const logic = (group.logic || 'and').toLowerCase();
    const rules  = group.rules || [];
    const fn = logic === 'or' ? 'some' : 'every';
    return rules[fn](rule => {
      if (rule.rules) return this._matchGroup(row, rule, dataTypeMap); // nested
      const val = this._getField(row, rule.field);
      return TypeSystem.applyOperator(val, rule.op, rule.value, rule.value2, rule.dataType || dataTypeMap[rule.field]);
    });
  }

  _applySort(data, sort) {
    return [...data].sort((a, b) => {
      for (const { field, dir } of sort) {
        const va = this._getField(a, field);
        const vb = this._getField(b, field);
        const aNull = va === null || va === undefined || va === '';
        const bNull = vb === null || vb === undefined || vb === '';
        if (aNull || bNull) {
          if (aNull && bNull) continue;
          return aNull ? 1 : -1;                     // null luôn xếp cuối
        }
        const cmp = TypeSystem.compare(va, vb);
        if (cmp !== 0) return dir === 'desc' ? -cmp : cmp;
      }
      return 0;
    });
  }

  _getField(row, field) {
    return field.split('.').reduce((o, k) => o?.[k], row);
  }

  // ── Lookup ─────────────────────────────────────────────
  /**
   * Resolve lookup config → [{valueExpr, displayExpr}]
   * Supports: Array, URL string, function
   */
  static async resolveLookup(lookup, { force = false } = {}) {
    if (!lookup) return [];
    const src = lookup.dataSource;
    const vExpr = lookup.valueExpr || lookup.valueField || 'id';
    const dExpr = lookup.displayExpr || lookup.displayField || 'name';

    let items = [];

    if (Array.isArray(src)) {
      items = src;
    } else if (typeof src === 'string') {
      // URL — check cache. force=true (vd: mỗi lần mở dropdown) bỏ qua
      // cache cũ và gọi lại API, ghi đè cache bằng kết quả mới.
      if (!force && _lookupCache.has(src)) {
        items = await _lookupCache.get(src);
      } else {
        const promise = fetch(src, { headers: lookup.headers || {} })
          .then(r => { if (!r.ok) throw new Error(`Lookup HTTP ${r.status}`); return r.json(); })
          .then(raw => {
            // Fix: trước đây split nhầm chuỗi URL (src) thay vì dataField
            // → lookup URL có dataField luôn ra mảng rỗng.
            const arr = lookup.dataField
              ? lookup.dataField.split('.').reduce((o, k) => o?.[k], raw)
              : raw;
            return Array.isArray(arr) ? arr : [];
          })
          .catch(err => {
            // Không cache kết quả lỗi — lần sau gọi lại API
            if (_lookupCache.get(src) === promise) _lookupCache.delete(src);
            console.warn('[DataSource] lookup failed:', src, err);
            return [];
          });
        _lookupCache.set(src, promise);
        items = await promise;
      }
    } else if (typeof src === 'function') {
      const result = src(lookup.rowData);
      items = result instanceof Promise ? (await result) : result;
    }

    if (!Array.isArray(items)) items = [];
    lookup._resolved  = items;
    lookup._vExpr     = vExpr;
    lookup._dExpr     = dExpr;

    return items;
  }

  /** Xoá cache của 1 URL lookup cụ thể (hoặc toàn bộ nếu không truyền url) */
  static clearLookupCache(url) {
    if (url) _lookupCache.delete(url);
    else _lookupCache.clear();
  }

  static getLookupDisplay(val, lookup) {
    if (!lookup?._resolved) return val;
    const item = lookup._resolved.find(d =>
      String(d[lookup._vExpr]) === String(val)
    );
    return item ? item[lookup._dExpr] : val;
  }

  // ── CRUD ───────────────────────────────────────────────
  insert(row) {
    this._store.push(row);
    this._cache = null;
    this._emit('inserted', row);
  }

  update(key, changes) {
    const idx = this._store.findIndex(r => String(r[this.opts.key]) === String(key));
    if (idx !== -1) {
      this._store[idx] = { ...this._store[idx], ...changes };
      this._cache = null;
      this._emit('updated', this._store[idx]);
    }
  }

  remove(key) {
    const before = this._store.length;
    this._store = this._store.filter(r => String(r[this.opts.key]) !== String(key));
    if (this._store.length !== before) {
      this._cache = null;
      this._emit('removed', key);
    }
  }

  byKey(key) {
    return this._store.find(r => String(r[this.opts.key]) === String(key)) || null;
  }

  setStore(data) {
    this._store = Array.isArray(data) ? [...data] : [];
    this._cache = null;
    this._emit('storeChanged', this._store);
  }

  getStore() { return this._store; }
  getTotalCount() { return this._store.length; }
  isLoading() { return this._loading; }
  /** seq của lần load() mới nhất — so với result.seq để biết kết quả còn mới không */
  get lastLoadSeq() { return this._loadSeq; }
}
