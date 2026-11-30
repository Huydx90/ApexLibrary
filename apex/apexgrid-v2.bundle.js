/**
 * ApexGrid v2.0.0 — Complete Bundle
 * All modules · Single file · UMD compatible · ~500KB unminified
 * License: MIT
 *
 * Usage:
 *   <script src="apexgrid-v2.bundle.js"></script>
 *   const { ApexGrid, ApexForm, Toast, QueryBuilder,
 *           ExcelExporter, AIParser, ChartPanel,
 *           ColumnChooser, MasterDetail, ContextMenu } = ApexGridV2;
 */
(function(global, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    global.ApexGridV2 = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function() {
'use strict';

// ── TypeSystem.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — TypeSystem.js
 */
/**
 * ApexGrid v2.0 — TypeSystem.js
 * Hệ thống kiểu dữ liệu: định nghĩa FieldTypes, toán tử lọc và formatter.
 */

// ── Tiny helper: HTML escape (chống XSS) ──────────────────────
var esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');

// Collator dùng chung cho sort chuỗi: đúng thứ tự tiếng Việt ("Ánh" trước
// "Bình") và so số trong chuỗi tự nhiên ("A2" trước "A10").
var _collator = new Intl.Collator('vi', { numeric: true });

var _DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
var _ISO_LIKE_RE  = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

/**
 * Parse giá trị ngày → Date (hoặc null nếu không hợp lệ).
 * Chuỗi "yyyy-MM-dd" được hiểu là ngày LOCAL (new Date('2024-05-01') mặc
 * định parse theo UTC → lệch ngày ở múi giờ âm).
 */
function _toDate(v) {
  if (v instanceof Date) return isNaN(v) ? null : v;
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'string') {
    const m = _DATE_ONLY_RE.exec(v.trim());
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  }
  const d = new Date(v);
  return isNaN(d) ? null : d;
}

var _isDateType = t => t === 'date' || t === 'datetime';

var FieldTypes = {
  STRING:   'string',
  NUMBER:   'number',
  DATE:     'date',
  DATETIME: 'datetime',
  BOOLEAN:  'boolean',
  ENUM:     'enum',
  CURRENCY: 'currency',
};

var OPERATOR_LABELS = {
  '=':           'Bằng',
  '!=':          'Khác',
  '>':           'Lớn hơn',
  '>=':          'Lớn hơn hoặc bằng',
  '<':           'Nhỏ hơn',
  '<=':          'Nhỏ hơn hoặc bằng',
  'contains':    'Chứa',
  'notcontains': 'Không chứa',
  'startswith':  'Bắt đầu với',
  'endswith':    'Kết thúc với',
  'between':     'Trong khoảng',
  'anyof':       'Trong danh sách',
  'noneof':      'Ngoài danh sách',
  'isblank':     'Trống',
  'isnotblank':  'Không trống',
};

class TypeSystem {
  /** Trả về danh sách toán tử phù hợp với kiểu dữ liệu */
  static getOperators(type) {
    const map = {
      [FieldTypes.STRING]:   ['=','!=','contains','notcontains','startswith','endswith','isblank','isnotblank'],
      [FieldTypes.NUMBER]:   ['=','!=','>','>=','<','<=','between','isblank','isnotblank'],
      [FieldTypes.CURRENCY]: ['=','!=','>','>=','<','<=','between'],
      [FieldTypes.DATE]:     ['=','!=','>','<','between','isblank','isnotblank'],
      [FieldTypes.DATETIME]: ['=','!=','>','<','between'],
      [FieldTypes.BOOLEAN]:  ['=','!='],
      [FieldTypes.ENUM]:     ['=','!=','anyof','noneof'],
    };
    return (map[type] || ['=','!=']).map(op => ({ value: op, label: OPERATOR_LABELS[op] || op }));
  }

  /**
   * Chuyển giá trị sang dạng so sánh được cho các toán tử >, <, between...
   * - dataType date/datetime (hoặc giá trị là Date / chuỗi ISO) → timestamp
   * - còn lại → Number
   * Trước đây luôn dùng Number(), nên Number('2024-05-01') = NaN khiến mọi
   * bộ lọc ngày (> < between) luôn trả false.
   */
  static _toComparable(v, dataType) {
    if (_isDateType(dataType) || v instanceof Date ||
        (typeof v === 'string' && _ISO_LIKE_RE.test(v.trim()))) {
      const d = _toDate(v);
      return d ? d.getTime() : NaN;
    }
    return Number(v);
  }

  /** Khoá ngày "yyyy-MM-dd" (local) để so sánh = / != cho kiểu date */
  static _dayKey(v) {
    const d = _toDate(v);
    return d ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : null;
  }

  /**
   * Comparator dùng chung cho sort (grid local + DataSource):
   * số so số, Date/chuỗi ISO so theo thời gian, chuỗi so theo collator
   * tiếng Việt. null/undefined luôn xếp cuối (do caller xử lý dir).
   */
  static compare(a, b) {
    if (a === b) return 0;
    if (a === null || a === undefined || a === '') return (b === null || b === undefined || b === '') ? 0 : 1;
    if (b === null || b === undefined || b === '') return -1;
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
    if (a instanceof Date || b instanceof Date) {
      const ta = TypeSystem._toComparable(a, 'date'), tb = TypeSystem._toComparable(b, 'date');
      if (!isNaN(ta) && !isNaN(tb)) return ta - tb;
    }
    return _collator.compare(String(a), String(b));
  }

  /** Kiểm tra điều kiện lọc cho một giá trị */
  static applyOperator(itemVal, op, filterVal, filterVal2, dataType) {
    if (op === 'isblank')    return itemVal === null || itemVal === undefined || itemVal === '';
    if (op === 'isnotblank') return itemVal !== null && itemVal !== undefined && itemVal !== '';

    if (itemVal === null || itemVal === undefined) return false;

    switch (op) {
      case '=':
        // Fix: So sánh theo dataType để tránh "10" !== "10.0"
        if (dataType === 'number' || dataType === 'currency') {
          return Number(itemVal) === Number(filterVal);
        }
        // date: so theo NGÀY ("2024-05-01" = "2024-05-01T08:30:00")
        if (dataType === 'date') {
          const a = TypeSystem._dayKey(itemVal), b = TypeSystem._dayKey(filterVal);
          return a !== null && a === b;
        }
        if (dataType === 'datetime') {
          const a = TypeSystem._toComparable(itemVal, dataType), b = TypeSystem._toComparable(filterVal, dataType);
          return !isNaN(a) && a === b;
        }
        return String(itemVal).toLowerCase() === String(filterVal).toLowerCase();
      case '!=':
        return !TypeSystem.applyOperator(itemVal, '=', filterVal, filterVal2, dataType);
      case '>':
      case '>=':
      case '<':
      case '<=': {
        const a = TypeSystem._toComparable(itemVal, dataType);
        const b = TypeSystem._toComparable(filterVal, dataType);
        if (isNaN(a) || isNaN(b)) return false;
        return op === '>' ? a > b : op === '>=' ? a >= b : op === '<' ? a < b : a <= b;
      }
      case 'contains':    return String(itemVal).toLowerCase().includes(String(filterVal).toLowerCase());
      case 'notcontains': return !String(itemVal).toLowerCase().includes(String(filterVal).toLowerCase());
      case 'startswith':  return String(itemVal).toLowerCase().startsWith(String(filterVal).toLowerCase());
      case 'endswith':    return String(itemVal).toLowerCase().endsWith(String(filterVal).toLowerCase());
      case '!startswith': return !String(itemVal).toLowerCase().startsWith(String(filterVal).toLowerCase());
      case '!endswith':   return !String(itemVal).toLowerCase().endsWith(String(filterVal).toLowerCase());
      case 'between': {
        const n  = TypeSystem._toComparable(itemVal, dataType);
        const lo = TypeSystem._toComparable(filterVal, dataType);
        let   hi = TypeSystem._toComparable(filterVal2, dataType);
        if (isNaN(n) || isNaN(lo) || isNaN(hi)) return false;
        // date: cận trên "yyyy-MM-dd" tính trọn ngày đó (tới 23:59:59.999)
        if (dataType === 'date' && typeof filterVal2 === 'string' && _DATE_ONLY_RE.test(filterVal2.trim())) {
          hi += 86400000 - 1;
        }
        return n >= lo && n <= hi;
      }
      case 'anyof': {
        const arr = Array.isArray(filterVal) ? filterVal : [filterVal];
        return arr.map(String).includes(String(itemVal));
      }
      case 'noneof': {
        const arr = Array.isArray(filterVal) ? filterVal : [filterVal];
        return !arr.map(String).includes(String(itemVal));
      }
      default: return true;
    }
  }

  /**
   * Format Date/chuỗi ISO theo format string kiểu .NET/DevExpress
   * ("MM/dd/yyyy HH:mm:ss", "dd-MM-yyyy", "yyyy-MM-dd"...).
   * Không truyền `format` → fallback hành vi cũ (toLocaleDateString('vi-VN')).
   * Dùng chung cho formatValue() (cột grid), DateBox, ApexChart (nhãn trục).
   */
  static formatDate(value, format) {
    const d = value instanceof Date ? value : new Date(value);
    if (isNaN(d)) return value;
    if (!format) return d.toLocaleDateString('vi-VN');
    const pad = n => String(n).padStart(2, '0');
    const tokens = {
      yyyy: d.getFullYear(),
      yy:   String(d.getFullYear()).slice(-2),
      MM:   pad(d.getMonth() + 1),
      dd:   pad(d.getDate()),
      HH:   pad(d.getHours()),
      mm:   pad(d.getMinutes()),
      ss:   pad(d.getSeconds()),
    };
    // Thứ tự token trong regex: dài trước ngắn (yyyy trước yy) để khớp đúng,
    // tránh "yyyy" bị tách nhầm thành 2 lần "yy".
    return format.replace(/yyyy|yy|MM|dd|HH|mm|ss/g, m => tokens[m]);
  }

  /** Format giá trị để hiển thị trên cell */
  static formatValue(value, type, options = {}) {
    if (value === null || value === undefined || value === '') return '';

    switch (type) {
      case FieldTypes.NUMBER:
        return new Intl.NumberFormat('vi-VN').format(value);

      case FieldTypes.CURRENCY: {
        const currency = options.currency || 'VND';
        return new Intl.NumberFormat('vi-VN', {
          style: 'currency', currency,
          maximumFractionDigits: 0,
        }).format(value);
      }

      case FieldTypes.DATE: {
        const d = _toDate(value);
        if (!d) return esc(value);
        return options.format ? TypeSystem.formatDate(d, options.format) : d.toLocaleDateString('vi-VN');
      }

      case FieldTypes.DATETIME: {
        const d = value instanceof Date ? value : new Date(value);
        if (isNaN(d)) return esc(value);
        return options.format ? TypeSystem.formatDate(d, options.format) : d.toLocaleString('vi-VN');
      }

      case FieldTypes.BOOLEAN:
        return value
          ? '<span class="apx-bool-yes">✓</span>'
          : '<span class="apx-bool-no">✗</span>';

      default:
        return esc(value);
    }
  }

  /** Phát hiện tự động kiểu dữ liệu từ giá trị */
  static detect(value) {
    if (typeof value === 'boolean') return FieldTypes.BOOLEAN;
    if (typeof value === 'number') return FieldTypes.NUMBER;
    if (value instanceof Date) return FieldTypes.DATE;
    if (typeof value === 'string') {
      if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return FieldTypes.DATETIME;
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return FieldTypes.DATE;
    }
    return FieldTypes.STRING;
  }
}

// ── CustomStore.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — CustomStore.js
 */
/**
 * ApexGrid v2.0 — CustomStore.js
 * Store CRUD tùy biến, phỏng theo DevExpress.data.CustomStore (JS SDK):
 * bạn tự viết load/insert/update/remove — gọi API/axios/$.ajax bất kỳ cách
 * nào, trả về giá trị thường hoặc Promise — ApexGrid tự gọi đúng lúc và tự
 * đồng bộ UI (loading overlay, thoát edit mode, toast lỗi qua onError...).
 *
 * Ví dụ:
 *   const store = new CustomStore({
 *     key: 'id',
 *     load: (loadOptions) => fetch('/api/users?' + new URLSearchParams({
 *       skip: loadOptions.skip, take: loadOptions.take
 *     })).then(r => r.json()),               // trả [] hoặc {data, totalCount}
 *     insert: (values) => fetch('/api/users', {
 *       method: 'POST', body: JSON.stringify(values)
 *     }).then(r => r.json()),                 // trả object đã tạo (có id thật)
 *     update: (key, values) => fetch(`/api/users/${key}`, {
 *       method: 'PUT', body: JSON.stringify(values)
 *     }),
 *     remove: (key) => fetch(`/api/users/${key}`, { method: 'DELETE' }),
 *   });
 *
 *   new ApexGrid('#grid', { dataSource: { store }, keyField: 'id', columns:[...] });
 */
class CustomStore {
  constructor(options = {}) {
    this.key    = options.key || 'id';
    this._load   = typeof options.load   === 'function' ? options.load   : null;
    this._insert = typeof options.insert === 'function' ? options.insert : null;
    this._update = typeof options.update === 'function' ? options.update : null;
    this._remove = typeof options.remove === 'function' ? options.remove : null;
  }

  /**
   * @param {object} loadOptions { skip, take, search|searchValue, filter, sort }
   * @returns {Promise<Array|{data:Array, totalCount:number}>}
   */
  load(loadOptions) {
    if (!this._load) return Promise.resolve({ data: [], totalCount: 0 });
    return Promise.resolve(this._load(loadOptions));
  }

  insert(values) {
    if (!this._insert) return Promise.reject(new Error('CustomStore: insert() chưa được khai báo'));
    return Promise.resolve(this._insert(values));
  }

  update(key, values) {
    if (!this._update) return Promise.reject(new Error('CustomStore: update() chưa được khai báo'));
    return Promise.resolve(this._update(key, values));
  }

  remove(key) {
    if (!this._remove) return Promise.reject(new Error('CustomStore: remove() chưa được khai báo'));
    return Promise.resolve(this._remove(key));
  }
}

// ── DataSource.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — DataSource.js
 */
/**
 * ApexGrid v2.0 — DataSource.js
 * Tầng dữ liệu trung tâm: hỗ trợ local array, remote API, filter/sort/paging,
 * lookup với cache, CRUD operations.
 */



/** Cache đơn giản cho lookup URL */
var _lookupCache = new Map();

class DataSource {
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

// ── StateManager.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — StateManager.js
 */
/**
 * ApexGrid v2.0 — StateManager.js
 * Lưu trí nhớ người dùng: độ rộng cột, thứ tự, sort, pageSize vào localStorage.
 */
class StateManager {
  constructor(gridId) {
    this._key = `apx_state_${gridId}`;
  }

  save(state) {
    try {
      localStorage.setItem(this._key, JSON.stringify(state));
    } catch (e) {
      // localStorage full or disabled
    }
  }

  load() {
    try {
      const raw = localStorage.getItem(this._key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  patch(partial) {
    const current = this.load() || {};
    this.save({ ...current, ...partial });
  }

  clear() {
    localStorage.removeItem(this._key);
  }

  // Specific helpers
  saveColumnWidths(widths)   { this.patch({ columnWidths: widths }); }
  saveColumnOrder(order)     { this.patch({ columnOrder: order }); }
  saveSort(sort)             { this.patch({ sort }); }
  savePageSize(size)         { this.patch({ pageSize: size }); }
  saveFilters(filters)       { this.patch({ filters }); }
  saveHiddenColumns(hidden)  { this.patch({ hiddenColumns: hidden }); }

  getColumnWidths()   { return this.load()?.columnWidths || {}; }
  getColumnOrder()    { return this.load()?.columnOrder || null; }
  getSort()           { return this.load()?.sort || []; }
  getPageSize()       { return this.load()?.pageSize || null; }
  getFilters()        { return this.load()?.filters || {}; }
  getHiddenColumns()  { return this.load()?.hiddenColumns || []; }
}

// ── ValidationEngine.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ValidationEngine.js
 */
/**
 * ApexGrid v2.0 — ValidationEngine.js
 * Engine kiểm tra hợp lệ dữ liệu: required, pattern, range, email, custom async.
 */
class ValidationEngine {
  constructor(schema = {}) {
    this.schema = schema;
    this._customRules = {};
  }

  /** Thêm rule tùy chỉnh có thể tái sử dụng */
  registerRule(name, fn) {
    this._customRules[name] = fn;
  }

  /** Validate toàn bộ model theo schema */
  async validate(model) {
    const errors = {};
    for (const field in this.schema) {
      const rules = this.schema[field];
      const value = this._getField(model, field);
      const fieldErrors = await this._validateField(field, value, rules, model);
      if (fieldErrors.length) errors[field] = fieldErrors;
    }
    return { isValid: Object.keys(errors).length === 0, errors };
  }

  /** Validate một field đơn lẻ */
  async validateField(field, value, model = {}) {
    const rules = this.schema[field] || [];
    const errors = await this._validateField(field, value, rules, model);
    return { isValid: errors.length === 0, errors };
  }

  async _validateField(field, value, rules, model) {
    const errors = [];
    for (const rule of rules) {
      const { isValid, message } = await this._checkRule(rule, value, model, field);
      if (!isValid) errors.push(message);
    }
    return errors;
  }

  async _checkRule(rule, value, model, field) {
    const FAIL = (msg) => ({ isValid: false, message: msg });
    const OK   = () => ({ isValid: true });
    const label = rule.label || field || 'Trường này';
    const msg   = rule.message;

    switch (rule.type) {
      case 'required':
        return (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length))
          ? FAIL(msg || `${label} là bắt buộc`)
          : OK();

      case 'minLength':
        if (value === null || value === undefined || value === '') return OK();
        return String(value).length < rule.min
          ? FAIL(msg || `${label} tối thiểu ${rule.min} ký tự`)
          : OK();

      case 'maxLength':
        if (value === null || value === undefined || value === '') return OK();
        return String(value).length > rule.max
          ? FAIL(msg || `${label} tối đa ${rule.max} ký tự`)
          : OK();

      case 'min':
        if (value === null || value === undefined || value === '') return OK();
        return Number(value) < rule.min
          ? FAIL(msg || `${label} không được nhỏ hơn ${rule.min}`)
          : OK();

      case 'max':
        if (value === null || value === undefined || value === '') return OK();
        return Number(value) > rule.max
          ? FAIL(msg || `${label} không được lớn hơn ${rule.max}`)
          : OK();

      case 'pattern':
        return !(rule.regex instanceof RegExp ? rule.regex : new RegExp(rule.regex)).test(String(value ?? ''))
          ? FAIL(msg || `${label} không đúng định dạng`)
          : OK();

      case 'email': {
        const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return !re.test(String(value ?? ''))
          ? FAIL(msg || `${label} không đúng định dạng email`)
          : OK();
      }

      case 'phone': {
        const re = /^(\+84|0)[0-9]{8,10}$/;
        return !re.test(String(value ?? '').replace(/[\s-]/g, ''))
          ? FAIL(msg || `${label} không đúng định dạng số điện thoại`)
          : OK();
      }

      case 'compare': {
        const otherVal = this._getField(model, rule.field);
        let passed;
        switch (rule.op || '=') {
          case '=':  passed = value === otherVal; break;
          case '!=': passed = value !== otherVal; break;
          case '>':  passed = value > otherVal;   break;
          case '<':  passed = value < otherVal;   break;
          default:   passed = true;
        }
        return !passed ? FAIL(msg || `${label} không khớp`) : OK();
      }

      case 'custom': {
        try {
          const fn   = rule.validator || this._customRules[rule.name];
          if (!fn) return OK();
          const res  = await Promise.resolve(fn(value, model));
          const pass = res === true || res === null || res === undefined;
          const errMsg = typeof res === 'string' ? res : (msg || `${label} không hợp lệ`);
          return pass ? OK() : FAIL(errMsg);
        } catch (e) {
          return FAIL(msg || `${label}: lỗi validation`);
        }
      }

      default:
        return OK();
    }
  }

  _getField(obj, path) {
    if (!path) return undefined;
    return path.split('.').reduce((o, k) => o?.[k], obj);
  }
}

// ── VirtualScroll.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — VirtualScroll.js
 */
/**
 * ApexGrid v2.0 — VirtualScroll.js
 * Engine cuộn ảo: chỉ render những hàng nằm trong viewport.
 * Hỗ trợ 100,000+ dòng mà không lag trình duyệt.
 */
class VirtualScroll {
  constructor(container, options = {}) {
    this.container  = container;       // phần tử scroll (div.apx-vs-viewport)
    this.opts = {
      rowHeight:    options.rowHeight   || 38,
      buffer:       options.buffer      || 8,    // số hàng đệm trên/dưới viewport
      renderFn:     options.renderFn    || null, // fn(startIdx, endIdx) => HTMLString
      onRangeChange: options.onRangeChange || null,
    };

    this._total       = 0;
    this._startIdx    = 0;
    this._endIdx      = 0;
    this._rafId       = null;
    this._lastScrollTop = 0;

    this._buildDOM();
    this._bindScroll();
  }

  _buildDOM() {
    // Cấu trúc: container > spacer (chiều cao tổng) > content-slab (transform)
    this.container.style.position = 'relative';
    this.container.style.overflow = 'auto';

    this._spacer = document.createElement('div');
    this._spacer.className = 'apx-vs-spacer';
    this._spacer.style.cssText = 'position:absolute;top:0;left:0;width:1px;pointer-events:none;';
    this.container.appendChild(this._spacer);

    this._slab = document.createElement('div');
    this._slab.className = 'apx-vs-slab';
    this._slab.style.cssText = 'position:absolute;top:0;left:0;width:100%;will-change:transform;';
    this.container.appendChild(this._slab);
  }

  _bindScroll() {
    const onScroll = () => {
      if (this._rafId) cancelAnimationFrame(this._rafId);
      this._rafId = requestAnimationFrame(() => this._update());
    };
    this.container.addEventListener('scroll', onScroll, { passive: true });
    this._destroyScroll = () => this.container.removeEventListener('scroll', onScroll);
  }

  /** Cập nhật tổng số hàng (gọi sau mỗi lần data thay đổi) */
  setTotal(total) {
    this._total = total;
    const totalH = total * this.opts.rowHeight;
    this._spacer.style.height = totalH + 'px';
    this.container.style.minHeight = '1px'; // ensure scroll
    this._update();
  }

  /** Buộc re-render không scroll */
  forceRender() {
    this._update(true);
  }

  _update(force = false) {
    const scrollTop    = this.container.scrollTop;
    const viewportH    = this.container.clientHeight;
    const rowH         = this.opts.rowHeight;
    const buf          = this.opts.buffer;

    const startIdx = Math.max(0, Math.floor(scrollTop / rowH) - buf);
    const visCount = Math.ceil(viewportH / rowH);
    const endIdx   = Math.min(this._total, startIdx + visCount + buf * 2);

    // Tránh render lại nếu range không đổi
    if (!force && startIdx === this._startIdx && endIdx === this._endIdx) return;

    this._startIdx = startIdx;
    this._endIdx   = endIdx;

    if (!this.opts.renderFn) return;

    const html    = this.opts.renderFn(startIdx, endIdx);
    const offsetY = startIdx * rowH;

    this._slab.style.transform = `translateY(${offsetY}px)`;
    this._slab.innerHTML = html;

    this.opts.onRangeChange && this.opts.onRangeChange(startIdx, endIdx);
  }

  /** Cuộn đến hàng cụ thể */
  scrollToRow(idx) {
    this.container.scrollTop = idx * this.opts.rowHeight;
  }

  getVisibleRange() {
    return { start: this._startIdx, end: this._endIdx };
  }

  /** Cập nhật chiều cao hàng (khi thay đổi density) */
  setRowHeight(h) {
    this.opts.rowHeight = h;
    this.setTotal(this._total);
  }

  destroy() {
    this._destroyScroll && this._destroyScroll();
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this.container.innerHTML = '';
  }
}

// ── Editors.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — Editors.js
 */
/**
 * ApexGrid v2.0 — Editors.js
 * BaseEditor, TextBox, NumberBox, DateBox, ComboBox (với lookup async)
 * Dùng cho inline editing trong grid và ApexForm.
 */

// ── Shared utilities ──────────────────────────────────────────
var _uidCtr = 0;
var uid = () => `apx_ed_${++_uidCtr}`;
var esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

function debounce(fn, ms) {
  let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// ══════════════════════════════════════════════════════════════
// BASE EDITOR
// ══════════════════════════════════════════════════════════════
class BaseEditor {
  constructor(el, options = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      value:            null,
      disabled:         false,
      readOnly:         false,
      label:            '',
      placeholder:      '',
      validationRules:  [],
      onValueChanged:   null,
      onFocus:          null,
      onBlur:           null,
      ...options,
    };
    this._id      = uid();
    this._value   = this.opts.value;
    this._errors  = [];
    this._touched = false;
  }

  getValue()  { return this._value; }
  getErrors() { return [...this._errors]; }
  isValid()   { return this._errors.length === 0; }

  setValue(val, silent = false) {
    const prev = this._value;
    this._value = val;
    this._updateDisplay();
    if (!silent && prev !== val) {
      this.opts.onValueChanged?.({ value: val, previousValue: prev, component: this });
    }
  }

  setDisabled(v) { this.opts.disabled = v; this._updateDisabled(); }
  setReadOnly(v)  { this.opts.readOnly = v; this._updateReadOnly(); }
  focus()  { this._$input?.focus(); }
  blur()   { this._$input?.blur(); }

  validate() {
    this._touched = true;
    this._errors  = [];
    const val     = this._value;
    const rules   = this.opts.validationRules || [];

    for (const rule of rules) {
      const err = this._checkRule(rule, val);
      if (err) { this._errors.push(err); break; }
    }
    this._renderError();
    return this._errors;
  }

  _checkRule(rule, val) {
    const empty = val === null || val === undefined || val === '';
    if (rule.type === 'required' && empty) return rule.message || 'Trường này bắt buộc';
    if (empty) return null;
    if (rule.type === 'minLength' && String(val).length < rule.min) return rule.message || `Tối thiểu ${rule.min} ký tự`;
    if (rule.type === 'maxLength' && String(val).length > rule.max) return rule.message || `Tối đa ${rule.max} ký tự`;
    if (rule.type === 'min'  && Number(val) < rule.min) return rule.message || `Không được nhỏ hơn ${rule.min}`;
    if (rule.type === 'max'  && Number(val) > rule.max) return rule.message || `Không được lớn hơn ${rule.max}`;
    if (rule.type === 'pattern' && !(new RegExp(rule.regex)).test(String(val))) return rule.message || 'Định dạng không hợp lệ';
    if (rule.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val))) return rule.message || 'Email không hợp lệ';
    if (rule.type === 'custom' && typeof rule.validator === 'function') {
      const res = rule.validator(val);
      if (res !== true && res !== null && res !== undefined) return typeof res === 'string' ? res : (rule.message || 'Không hợp lệ');
    }
    return null;
  }

  _renderError() {
    const errEl = this.el.querySelector('.apx-editor-error');
    if (!errEl) return;
    if (this._errors.length) {
      errEl.textContent  = this._errors[0];
      errEl.style.display = 'block';
      this.el.classList.add('apx-editor-invalid');
      this.el.classList.remove('apx-editor-valid');
    } else {
      errEl.style.display = 'none';
      this.el.classList.remove('apx-editor-invalid');
      if (this._touched) this.el.classList.add('apx-editor-valid');
    }
  }

  _wrapHTML(inputHTML, hint = '') {
    const label = this.opts.label
      ? `<label class="apx-ed-label" for="${this._id}">${esc(this.opts.label)}</label>` : '';
    return `
      <div class="apx-editor-inner">
        ${label}
        <div class="apx-ed-control-wrap">${inputHTML}</div>
        ${hint ? `<div class="apx-ed-hint">${esc(hint)}</div>` : ''}
        <div class="apx-editor-error" style="display:none"></div>
      </div>`;
  }

  _updateDisplay() { /* override */ }
  _updateDisabled() { /* override */ }
  _updateReadOnly()  { /* override */ }

  reset() {
    this.setValue(this.opts.value, true);
    this._errors  = [];
    this._touched = false;
    this._renderError();
    this.el.classList.remove('apx-editor-invalid','apx-editor-valid');
  }

  destroy() { this.el.innerHTML = ''; }
}

// ══════════════════════════════════════════════════════════════
// TEXT BOX
// ══════════════════════════════════════════════════════════════
class TextBox extends BaseEditor {
  constructor(el, opts = {}) {
    super(el, {
      mode:           'text',   // text|password|email|tel|search
      mask:           null,
      clearButton:    true,
      debounce:       0,
      maxLength:      null,
      prefix:         null,
      suffix:         null,
      ...opts,
    });
    this._render();
  }

  _render() {
    const { mode, placeholder, disabled, readOnly, maxLength, prefix, suffix } = this.opts;
    const inputType = mode === 'password' ? 'password' : mode === 'email' ? 'email' : mode === 'tel' ? 'tel' : 'text';

    this.el.className = (this.el.className || '') + ' apx-editor apx-textbox';
    this.el.innerHTML = this._wrapHTML(`
      <div class="apx-input-group${disabled ? ' apx-disabled' : ''}">
        ${prefix ? `<span class="apx-input-prefix">${esc(prefix)}</span>` : ''}
        <input id="${this._id}" type="${inputType}"
          class="apx-input"
          placeholder="${esc(placeholder)}"
          value="${esc(this._value ?? '')}"
          ${maxLength ? `maxlength="${maxLength}"` : ''}
          ${disabled ? 'disabled' : ''}
          ${readOnly ? 'readonly' : ''}
          autocomplete="off">
        <div class="apx-input-icons">
          ${this.opts.clearButton ? `<button class="apx-icon-btn apx-clear-btn" type="button" style="display:none" title="Xóa">✕</button>` : ''}
          ${mode === 'password' ? `<button class="apx-icon-btn apx-eye-btn" type="button">👁</button>` : ''}
          ${suffix ? `<span class="apx-input-suffix">${esc(suffix)}</span>` : ''}
        </div>
      </div>
    `);

    this._$input   = this.el.querySelector('.apx-input');
    this._$clearBtn = this.el.querySelector('.apx-clear-btn');
    this._$eyeBtn   = this.el.querySelector('.apx-eye-btn');
    this._$group    = this.el.querySelector('.apx-input-group');

    this._bindEvents();
    this._updateClearBtn();
  }

  _bindEvents() {
    const fireChange = this.opts.debounce > 0
      ? debounce(v => this._fireChange(v), this.opts.debounce)
      : v => this._fireChange(v);

    this._$input.addEventListener('input', e => {
      let val = e.target.value;
      if (this.opts.mask) val = this._applyMask(val, this.opts.mask);
      this._value = val;
      this._updateClearBtn();
      fireChange(val);
      if (this._touched) this.validate();
    });

    this._$input.addEventListener('focus', () => {
      this._$group.classList.add('apx-focused');
      this.opts.onFocus?.({ component: this });
    });

    this._$input.addEventListener('blur', () => {
      this._$group.classList.remove('apx-focused');
      this._touched = true;
      if (this.opts.validationRules?.length) this.validate();
      this.opts.onBlur?.({ component: this });
    });

    this._$clearBtn?.addEventListener('click', () => {
      this.setValue('');
      this._$input.focus();
    });

    this._$eyeBtn?.addEventListener('click', () => {
      const isPass = this._$input.type === 'password';
      this._$input.type = isPass ? 'text' : 'password';
      this._$eyeBtn.textContent = isPass ? '🙈' : '👁';
    });
  }

  _fireChange(val) {
    this.opts.onValueChanged?.({ value: val, component: this });
  }

  _applyMask(raw, mask) {
    const digits = raw.replace(/\D/g, '');
    let out = '', di = 0;
    for (let i = 0; i < mask.length && di < digits.length; i++) {
      if (mask[i] === '0') { out += digits[di++]; }
      else { out += mask[i]; if (mask[i+1] === '0') {} }
    }
    return out;
  }

  _updateClearBtn() {
    if (this._$clearBtn)
      this._$clearBtn.style.display = (this._value && !this.opts.disabled) ? 'flex' : 'none';
  }

  _updateDisplay() {
    if (this._$input) {
      this._$input.value = this._value ?? '';
      this._updateClearBtn();
    }
  }

  _updateDisabled() {
    if (this._$input) this._$input.disabled = this.opts.disabled;
    this._$group?.classList.toggle('apx-disabled', this.opts.disabled);
  }

  _updateReadOnly() {
    if (this._$input) this._$input.readOnly = this.opts.readOnly;
  }
}

// ══════════════════════════════════════════════════════════════
// NUMBER BOX
// ══════════════════════════════════════════════════════════════
class NumberBox extends BaseEditor {
  constructor(el, opts = {}) {
    super(el, {
      min:             null,
      max:             null,
      step:            1,
      format:          null,    // { decimals, currency, prefix, suffix }
      showSpinButtons: true,
      ...opts,
    });
    this._render();
  }

  _render() {
    this.el.className = (this.el.className || '') + ' apx-editor apx-numberbox';
    this.el.innerHTML = this._wrapHTML(`
      <div class="apx-input-group apx-number-group">
        ${this.opts.showSpinButtons ? `<button class="apx-spin-btn apx-spin-dn" type="button">−</button>` : ''}
        <input id="${this._id}" type="text" inputmode="decimal"
          class="apx-input apx-number-input"
          placeholder="${esc(this.opts.placeholder || '0')}"
          value="${esc(this._formatDisplay(this._value))}"
          ${this.opts.disabled ? 'disabled' : ''}
          ${this.opts.readOnly ? 'readonly' : ''}
          autocomplete="off">
        ${this.opts.showSpinButtons ? `<button class="apx-spin-btn apx-spin-up" type="button">+</button>` : ''}
      </div>
    `);

    this._$input  = this.el.querySelector('.apx-input');
    this._$spinDn = this.el.querySelector('.apx-spin-dn');
    this._$spinUp = this.el.querySelector('.apx-spin-up');
    this._$group  = this.el.querySelector('.apx-input-group');

    this._bindEvents();
  }

  _bindEvents() {
    this._$input.addEventListener('focus', () => {
      this._$group.classList.add('apx-focused');
      if (this._value !== null) this._$input.value = String(this._value);
      this._$input.select();
    });

    this._$input.addEventListener('blur', () => {
      this._$group.classList.remove('apx-focused');
      const parsed = this._parse(this._$input.value);
      const clamped = this._clamp(parsed);
      this._value = clamped;
      this._$input.value = this._formatDisplay(clamped);
      this._touched = true;
      if (this.opts.validationRules?.length) this.validate();
      this.opts.onValueChanged?.({ value: clamped, component: this });
    });

    this._$input.addEventListener('keydown', e => {
      if (e.key === 'ArrowUp')   { e.preventDefault(); this._spin(1); }
      if (e.key === 'ArrowDown') { e.preventDefault(); this._spin(-1); }
    });

    if (this._$spinUp) {
      let interval;
      const startSpin = dir => { this._spin(dir); interval = setInterval(() => this._spin(dir), 100); };
      const stopSpin  = () => clearInterval(interval);
      this._$spinUp.addEventListener('mousedown', () => startSpin(1));
      this._$spinDn.addEventListener('mousedown', () => startSpin(-1));
      ['mouseup','mouseleave'].forEach(ev => {
        this._$spinUp.addEventListener(ev, stopSpin);
        this._$spinDn.addEventListener(ev, stopSpin);
      });
    }
  }

  _spin(dir) {
    const next = this._clamp((this._value ?? 0) + dir * this.opts.step);
    this.setValue(next);
  }

  _parse(str) {
    const n = parseFloat(String(str).replace(/[^\d.,-]/g,'').replace(',','.'));
    return isNaN(n) ? null : n;
  }

  _clamp(val) {
    if (val === null) return val;
    if (this.opts.min !== null && val < this.opts.min) return this.opts.min;
    if (this.opts.max !== null && val > this.opts.max) return this.opts.max;
    return val;
  }

  _formatDisplay(val) {
    if (val === null || val === undefined) return '';
    if (this.opts.format) {
      const { decimals = 0, currency, prefix = '', suffix = '' } = this.opts.format;
      if (currency) {
        return new Intl.NumberFormat('vi-VN', { style: 'currency', currency, maximumFractionDigits: decimals }).format(val);
      }
      return prefix + new Intl.NumberFormat('vi-VN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(val) + suffix;
    }
    return String(val);
  }

  _updateDisplay() {
    if (this._$input && document.activeElement !== this._$input) {
      this._$input.value = this._formatDisplay(this._value);
    }
  }
}

// ══════════════════════════════════════════════════════════════
// COMBO BOX  (SelectBox with lookup from Array or API)
// ══════════════════════════════════════════════════════════════
class ComboBox extends BaseEditor {
  constructor(el, opts = {}) {
    super(el, {
      dataSource:      [],
      valueExpr:       'id',
      displayExpr:     'name',
      searchEnabled:   true,
      searchTimeout:   300,
      minSearchLength: 0,
      placeholder:     'Chọn...',
      noDataText:      'Không có dữ liệu',
      showClearButton: true,
      itemTemplate:    null,   // fn(item) => string
      maxHeight:       260,
      // Multi-select options
      multiSelect:     false,  // Enable multi-select with checkboxes
      liveUpdate:      false,  // true (dùng bởi TagBox): sync this._value + bắn onValueChanged
                                // ngay mỗi lần tick/bỏ tick, không cần nút "Áp dụng"
      multiSelectOptions: {
        showSelectAll: true,    // Show "Select All" checkbox
        showConfirm: true,      // Show Confirm/Cancel buttons
        maxTags: 5,             // Max tags to display before showing "+N"
        placeholder: 'Chọn nhiều...',
        confirmText: 'Áp dụng',
        cancelText: 'Hủy',
        selectAllText: 'Chọn tất cả',
        ...opts.multiSelectOptions
      },
      // Events for multi-select
      onSelectionChanged: null,  // fn({ values, value, added, removed })
      onSelectAll: null,         // fn({ values })
      onDeselectAll: null,       // fn()
      onItemsLoaded: null,       // fn(items) — fired khi data load xong
      ...opts,
    });

    this._items       = [];
    this._filtered    = [];
    this._isOpen      = false;
    this._activeIdx   = -1;
    this._selectedValues = [];  // For multi-select mode
    this._itemsLoaded = false;  // Flag to track if items are loaded

    this._render();
    this._loadItems();
  }

  _render() {
    const isMulti = this.opts.multiSelect;
    const msOpts = this.opts.multiSelectOptions;
    
    this.el.className = (this.el.className || '') + ' apx-editor apx-combobox' + (isMulti ? ' apx-combobox-multiselect' : '');
    this.el.innerHTML = this._wrapHTML(`
      <div class="apx-input-group apx-cb-trigger" tabindex="0" role="combobox" aria-expanded="false" aria-haspopup="listbox">
        <div class="apx-cb-display apx-placeholder">${esc(isMulti ? msOpts.placeholder : this.opts.placeholder)}</div>
        <div class="apx-input-icons">
          ${this.opts.showClearButton
            ? `<button class="apx-icon-btn apx-clear-btn" type="button" style="display:none">✕</button>`
            : ''}
          <span class="apx-cb-chevron">▾</span>
        </div>
      </div>
      <div class="apx-dropdown" style="display:none" role="listbox">
        ${this.opts.searchEnabled ? `
          <div class="apx-dd-search">
            <span class="apx-dd-search-icon">🔍</span>
            <input class="apx-dd-search-input" type="text" placeholder="Tìm..." autocomplete="off">
          </div>` : ''}
        <div class="apx-dd-list" style="max-height:${this.opts.maxHeight}px"></div>
        ${isMulti && msOpts.showConfirm ? `
        <div class="apx-dd-footer">
          <button class="apx-btn apx-btn-ghost apx-dd-cancel">${esc(msOpts.cancelText)}</button>
          <button class="apx-btn apx-btn-primary apx-dd-confirm">${esc(msOpts.confirmText)}</button>
        </div>` : ''}
        <div class="apx-dd-empty" style="display:none">${esc(this.opts.noDataText)}</div>
      </div>
    `);

    this._$trigger    = this.el.querySelector('.apx-cb-trigger');
    this._$display    = this.el.querySelector('.apx-cb-display');
    this._$clearBtn   = this.el.querySelector('.apx-clear-btn');
    this._$dropdown   = this.el.querySelector('.apx-dropdown');
    this._$list       = this.el.querySelector('.apx-dd-list');
    this._$empty      = this.el.querySelector('.apx-dd-empty');
    this._$searchInput = this.el.querySelector('.apx-dd-search-input');
    this._$chevron    = this.el.querySelector('.apx-cb-chevron');
    this._$group      = this._$trigger;
    this._$confirmBtn = this.el.querySelector('.apx-dd-confirm');
    this._$cancelBtn  = this.el.querySelector('.apx-dd-cancel');

    this._bindTriggerEvents();
    this._bindDropdownEvents();
    
    // Bind confirm/cancel buttons for multi-select
    if (isMulti && msOpts.showConfirm) {
      this._$confirmBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        this._applyMultiSelect();
      });
      this._$cancelBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        this._cancelMultiSelect();
      });
    }
  }

  _bindTriggerEvents() {
    // Use mousedown to open dropdown - prevents double-fire issue
    this._$trigger.addEventListener('mousedown', e => {
      if (e.target.closest('.apx-clear-btn')) return;
      if (this.opts.disabled) return;
      e.preventDefault();
      e.stopPropagation();
      
      // Only open, don't toggle - let click outside handle closing
      if (!this._isOpen) {
        this._open();
      }
    });
    
    // Click handler just prevents default
    this._$trigger.addEventListener('click', e => {
      if (e.target.closest('.apx-clear-btn')) return;
      if (this.opts.disabled) return;
      e.preventDefault();
      e.stopPropagation();
    });

    this._$trigger.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { 
        e.preventDefault(); 
        e.stopPropagation();
        if (!this._isOpen) {
          this._open();
        }
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        this._close();
      }
      if (e.key === 'ArrowDown' && !this._isOpen) {
        e.preventDefault();
        this._open();
      }
    });

    this._$clearBtn?.addEventListener('click', e => {
      e.stopPropagation();
      e.preventDefault();
      this.setValue(null);
      this._close();
    });

    // Close when clicking outside - store reference for cleanup
    // Fix: prevent multiple listeners from being registered
    this._outsideClickHandler = (e) => {
      if (this._$trigger.contains(e.target) || this._$dropdown.contains(e.target)) {
        return;
      }
      if (this._isOpen && !this.el.contains(e.target)) {
        this._close();
      }
    };
    document.addEventListener('mousedown', this._outsideClickHandler);
  }

  _bindDropdownEvents() {
    const isMulti = this.opts.multiSelect;
    
    // Prevent dropdown from closing when clicking inside it
    this._$dropdown.addEventListener('mousedown', e => {
      e.stopPropagation();
    });
    
    if (this._$searchInput) {
      const doSearch = debounce(async q => {
        const term = q.toLowerCase();
        this._filtered = term
          ? this._items.filter(i => String(i[this.opts.displayExpr] ?? '').toLowerCase().includes(term))
          : [...this._items];
        this._renderList();
      }, this.opts.searchTimeout);

      this._$searchInput.addEventListener('input', e => doSearch(e.target.value));
      this._$searchInput.addEventListener('keydown', e => this._onDropdownKey(e));
    }

    // In multi-select mode, don't handle mousedown on items - let _bindMultiSelectEvents handle it
    if (!isMulti) {
      this._$list.addEventListener('mousedown', e => {
        const item = e.target.closest('.apx-dd-item');
        if (item && !e.target.matches('input[type="checkbox"]')) {
          e.preventDefault();
          const idx = parseInt(item.dataset.idx, 10);
          const row = this._filtered[idx];
          if (row) { this.setValue(row[this.opts.valueExpr]); this._close(); }
        }
      });
    }
  }

  _onDropdownKey(e) {
    const count = this._filtered.length;
    if (e.key === 'ArrowDown') { e.preventDefault(); this._activeIdx = Math.min(this._activeIdx + 1, count - 1); this._hilite(); }
    if (e.key === 'ArrowUp')   { e.preventDefault(); this._activeIdx = Math.max(this._activeIdx - 1, 0); this._hilite(); }
    if (e.key === 'Enter' && this._activeIdx >= 0) {
      const row = this._filtered[this._activeIdx];
      if (row) { this.setValue(row[this.opts.valueExpr]); this._close(); }
    }
    if (e.key === 'Escape') this._close();
  }

  async _loadItems() {
    // Only call resolveLookup once - fix double API call bug
    const tmp = {
      dataSource:  this.opts.dataSource,
      _resolved:   null,
      _vExpr:      this.opts.valueExpr,
      _dExpr:      this.opts.displayExpr,
    };
    await DataSource.resolveLookup(tmp);
    this._items    = tmp._resolved || (Array.isArray(this.opts.dataSource) ? this.opts.dataSource : []);
    this._filtered = [...this._items];
    this._itemsLoaded = true;

    // Initialize _selectedValues from initial value for multi-select mode
    if (this.opts.multiSelect && this._value !== null && this._value !== undefined) {
      this._selectedValues = Array.isArray(this._value) ? [...this._value] : [this._value];
    }

    if (this.opts.multiSelect) {
      this._updateDisplayForMulti();
    } else {
      this._updateDisplayText(this._value);
    }
    if (this._isOpen) this._renderList();
    this.opts.onItemsLoaded?.(this._items);
  }

  _renderList() {
    // Show loading indicator if items are not loaded yet
    if (!this._itemsLoaded) {
      this._$list.innerHTML = '<div class="apx-dd-loading" style="padding:12px;text-align:center;color:#888;font-size:13px">Đang tải...</div>';
      this._$empty.style.display = 'none';
      this._$list.style.display = '';
      return;
    }

    const isMulti = this.opts.multiSelect;
    const msOpts = this.opts.multiSelectOptions;
    const items = this._filtered;
    
    this._$empty.style.display = items.length ? 'none' : 'block';
    this._$list.style.display  = items.length ? ''     : 'none';

    if (isMulti) {
      // Multi-select mode with checkboxes.
      // KHÔNG resync _selectedValues từ _value ở đây — _renderList() được
      // gọi lại liên tục khi cuộn (virtual scroll), nếu resync mỗi lần thì
      // mọi lựa chọn người dùng vừa tick (chưa bấm Áp dụng) sẽ bị ghi đè
      // về giá trị cũ ngay khi họ cuộn chuột. Việc đồng bộ ban đầu đã được
      // làm 1 lần duy nhất trong _open().
      
      // VIRTUAL SCROLL: Only render visible items
      const ITEM_HEIGHT = 32;  // Height of each item in px
      const BUFFER_SIZE = 10;  // Extra items to render above/below viewport
      const listHeight = parseInt(this._$list.style.maxHeight || '260', 10);
      const visibleCount = Math.ceil(listHeight / ITEM_HEIGHT) + BUFFER_SIZE * 2;
      
      // Get current scroll position
      const scrollTop = this._$list.scrollTop || 0;
      const startIndex = Math.max(0, Math.floor(scrollTop / ITEM_HEIGHT) - BUFFER_SIZE);
      const endIndex = Math.min(items.length, startIndex + visibleCount);
      
      // Tạo spacer chứa toàn bộ chiều cao ảo
      const totalHeight = items.length * ITEM_HEIGHT;
      this._$list.style.overflowY = 'auto';
      this._$list.style.position = 'relative';
      
      let html = '';
      
      // Create container for visible items with absolute positioning
      const containerTop = startIndex * ITEM_HEIGHT;
      html += `<div style="height:${totalHeight}px;position:relative;"><div class="apx-dd-virtual-container" style="position: absolute; top: ${containerTop}px; left: 0; right: 0;">`;
      
      // Select All checkbox (sticky at top)
      if (msOpts.showSelectAll && startIndex === 0) {
        const allSelected = this._items.length > 0 && this._selectedValues.length === this._items.length;
        html += `
          <div class="apx-dd-item apx-dd-select-all" style="position: sticky; top: 0; background: var(--apx-surface); z-index: 10;">
            <input type="checkbox" class="apx-dd-cb-all" ${allSelected ? 'checked' : ''}>
            <label>${esc(msOpts.selectAllText)} (${this._items.length})</label>
          </div>
        `;
      }
      
      // Only render visible items
      for (let idx = startIndex; idx < endIndex; idx++) {
        const item = items[idx];
        const val = item[this.opts.valueExpr];
        const valStr = String(val);
        const display = String(item[this.opts.displayExpr] ?? '');
        const isSelected = this._selectedValues.some(v => String(v) === valStr);
        html += `
          <div class="apx-dd-item${isSelected ? ' apx-dd-selected' : ''}" data-idx="${idx}" data-value="${esc(valStr)}" style="height: ${ITEM_HEIGHT}px; display: flex; align-items: center; gap: 8px; cursor: pointer;">
            <input type="checkbox" class="apx-dd-cb" data-value="${esc(valStr)}" ${isSelected ? 'checked' : ''}>
            <label style="flex: 1; pointer-events: none; user-select: none;">${esc(display)}</label>
          </div>
        `;
      }
      
      html += '</div>';  // Close virtual container
      this._$list.innerHTML = html;
      
      // Restore scroll position
      this._$list.scrollTop = scrollTop;
      
      // Bind scroll event for virtual scroll
      if (!this._virtualScrollBound) {
        this._$list.addEventListener('scroll', () => {
          this._renderList();  // Re-render on scroll
        });
        this._virtualScrollBound = true;
      }
      
      // Bind checkbox events and item click - always re-bind after render
      this._bindMultiSelectEvents();
    } else {
      // Single select mode - VIRTUAL SCROLL for large lists
      const ITEM_HEIGHT = 32;  // Height of each item in px
      const BUFFER_SIZE = 10;  // Extra items to render above/below viewport
      const listHeight = parseInt(this._$list.style.maxHeight || '260', 10);
      const visibleCount = Math.ceil(listHeight / ITEM_HEIGHT) + BUFFER_SIZE * 2;
      
      // Get current scroll position
      const scrollTop = this._$list.scrollTop || 0;
      const startIndex = Math.max(0, Math.floor(scrollTop / ITEM_HEIGHT) - BUFFER_SIZE);
      const endIndex = Math.min(items.length, startIndex + visibleCount);
      
      // Tạo spacer chứa toàn bộ chiều cao ảo
      const totalHeight = items.length * ITEM_HEIGHT;
      this._$list.style.overflowY = 'auto';
      this._$list.style.position = 'relative';
      
      // Create container for visible items with absolute positioning
      const containerTop = startIndex * ITEM_HEIGHT;
      let html = `<div style="height:${totalHeight}px;position:relative;"><div class="apx-dd-virtual-container" style="position: absolute; top: ${containerTop}px; left: 0; right: 0;">`;
      
      // Render only visible items
      for (let idx = startIndex; idx < endIndex; idx++) {
        const item = items[idx];
        const val = item[this.opts.valueExpr];
        const display = String(item[this.opts.displayExpr] ?? '');
        const sel = this._value !== null && String(val) === String(this._value);
        let content = this.opts.itemTemplate
          ? this.opts.itemTemplate(item)
          : `${sel ? '<span class="apx-dd-check">✓</span>' : '<span class="apx-dd-check"></span>'}${esc(display)}`;
        
        html += `<div class="apx-dd-item${sel ? ' apx-dd-selected' : ''}" data-idx="${idx}" role="option" aria-selected="${sel}" style="height: ${ITEM_HEIGHT}px; display: flex; align-items: center; cursor: pointer;">${content}</div>`;
      }
      
      html += '</div>';  // Close virtual container
      this._$list.innerHTML = html;
      
      // Restore scroll position
      this._$list.scrollTop = scrollTop;
      
      // Bind scroll event for virtual scroll
      if (!this._virtualScrollBound) {
        this._$list.addEventListener('scroll', () => {
          this._renderList();  // Re-render on scroll
          this._hilite();
        });
        this._virtualScrollBound = true;
      }
      
      this._activeIdx = items.findIndex(i => String(i[this.opts.valueExpr]) === String(this._value));
      this._hilite();
    }
  }
  
  _bindMultiSelectEvents() {
    const isMulti = this.opts.multiSelect;
    if (!isMulti) return;
    
    // Use event delegation - bind once on the list container
    if (this._multiEventsBound) return;
    
    this._$list.addEventListener('change', (e) => {
      const cb = e.target.closest('input[type="checkbox"]');
      if (!cb) return;
      
      e.stopPropagation();
      
      // Select All checkbox
      if (cb.classList.contains('apx-dd-cb-all')) {
        if (cb.checked) {
          this._selectAll();
        } else {
          this._deselectAll();
        }
        return;
      }
      
      // Individual checkbox
      // FIX: Lookup lại item gốc để lấy đúng giá trị nguyên bản (giữ kiểu number/string)
      // thay vì dùng trực tiếp dataset.value (luôn là string)
      const valStr = cb.dataset.value;
      const idx = parseInt(cb.closest('.apx-dd-item')?.dataset.idx || '0', 10);
      const item = this._filtered[idx];
      const val = item ? item[this.opts.valueExpr] : valStr;
      
      const $item = cb.closest('.apx-dd-item');
      
      if (cb.checked) {
        if (!this._selectedValues.some(v => String(v) === String(val))) {
          this._selectedValues.push(val);
        }
        $item?.classList.add('apx-dd-selected');
      } else {
        this._selectedValues = this._selectedValues.filter(v => String(v) !== String(val));
        $item?.classList.remove('apx-dd-selected');
      }
      
      this._updateSelectAllCheckbox();
      this._updateDisplayForMulti();
      
      this.opts.onSelectionChanged?.({ 
        values: [...this._selectedValues], 
        value: val,
        added: cb.checked,
        removed: !cb.checked
      });

      if (this.opts.liveUpdate) {
        const prevValue = this._value;
        this._value = [...this._selectedValues];
        this._touched = true;
        if (this.opts.validationRules?.length) this.validate();
        this.opts.onValueChanged?.({ value: [...this._selectedValues], previousValue: prevValue, component: this });
      }
    });
    
    // Item row click - use event delegation
    this._$list.addEventListener('mousedown', (e) => {
      const item = e.target.closest('.apx-dd-item:not(.apx-dd-select-all)');
      if (!item) return;
      
      // Don't trigger if clicking on checkbox itself
      if (e.target.matches('input[type="checkbox"]')) {
        return;
      }
      
      e.stopPropagation();
      e.preventDefault();
      
      const cb = item.querySelector('.apx-dd-cb');
      if (cb) {
        cb.checked = !cb.checked;
        cb.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    
    this._multiEventsBound = true;
  }
  
  _updateSelectAllCheckbox() {
    const $selectAll = this._$list?.querySelector('.apx-dd-cb-all');
    if (!$selectAll) return;
    const allSelected = this._items.length > 0 && this._selectedValues.length === this._items.length;
    $selectAll.checked = allSelected;
  }
  
  _selectAll() {
    this._selectedValues = this._items.map(i => i[this.opts.valueExpr]);
    this._$list.querySelectorAll('.apx-dd-cb').forEach(cb => {
      cb.checked = true;
      cb.closest('.apx-dd-item')?.classList.add('apx-dd-selected');
    });
    this._updateSelectAllCheckbox();
    this._updateDisplayForMulti();
    this.opts.onSelectAll?.({ values: [...this._selectedValues] });
    this.opts.onSelectionChanged?.({ values: [...this._selectedValues], added: true });

    if (this.opts.liveUpdate) {
      const prevValue = this._value;
      this._value = [...this._selectedValues];
      this.opts.onValueChanged?.({ value: [...this._selectedValues], previousValue: prevValue, component: this });
    }
  }
  
  _deselectAll() {
    this._selectedValues = [];
    this._$list.querySelectorAll('.apx-dd-cb').forEach(cb => {
      cb.checked = false;
      cb.closest('.apx-dd-item')?.classList.remove('apx-dd-selected');
    });
    this._updateSelectAllCheckbox();
    this._updateDisplayForMulti();
    this.opts.onDeselectAll?.();
    this.opts.onSelectionChanged?.({ values: [], removed: true });

    if (this.opts.liveUpdate) {
      const prevValue = this._value;
      this._value = [];
      this.opts.onValueChanged?.({ value: [], previousValue: prevValue, component: this });
    }
  }
  
  _applyMultiSelect() {
    // Apply selected values
    this._updateDisplayForMulti();
    
    // Store previous value before updating
    const prevValue = this._value;
    
    // Normalize to string for consistent comparison
    const normalizedValues = this._selectedValues.map(v => String(v));
    
    // Store values to _value as array for multi-select mode
    this._value = [...normalizedValues];
    
    this._close();
    
    const eventArg = {
      values: [...normalizedValues],
      value: [...normalizedValues],
      previousValue: prevValue,
      component: this
    };
    
    // Fire onConfirm (DevExpress-style) first
    this.opts.onConfirm?.(eventArg);
    // Fire onValueChanged for compatibility
    this.opts.onValueChanged?.(eventArg);
  }
  
  _cancelMultiSelect() {
    // Reset to previous values
    const prevValue = this._value;
    if (Array.isArray(prevValue)) {
      this._selectedValues = [...prevValue];
    } else {
      this._selectedValues = prevValue ? [prevValue] : [];
    }
    this._close();
  }
  
  _updateDisplayForMulti() {
    if (!this._$display) return;
    const msOpts = this.opts.multiSelectOptions;
    
    if (this._selectedValues.length === 0) {
      this._$display.textContent = msOpts.placeholder;
      this._$display.classList.add('apx-placeholder');
      this._$clearBtn?.style.setProperty('display', 'none');
    } else {
      const maxTags = msOpts.maxTags || 5;
      let displayText = '';
      
      if (this._selectedValues.length <= maxTags) {
        displayText = this._selectedValues.map(v => {
          const item = this._items.find(i => String(i[this.opts.valueExpr]) === String(v));
          return item ? item[this.opts.displayExpr] : v;
        }).join(', ');
      } else {
        const visible = this._selectedValues.slice(0, maxTags);
        displayText = visible.map(v => {
          const item = this._items.find(i => String(i[this.opts.valueExpr]) === String(v));
          return item ? item[this.opts.displayExpr] : v;
        }).join(', ');
        displayText += ` +${this._selectedValues.length - maxTags}`;
      }
      
      this._$display.textContent = displayText;
      this._$display.classList.remove('apx-placeholder');
      this._$clearBtn?.style.setProperty('display', 'flex');
    }
  }

  _hilite() {
    this._$list.querySelectorAll('.apx-dd-item').forEach((el, i) => {
      el.classList.toggle('apx-dd-active', i === this._activeIdx);
    });
    this._$list.querySelector('.apx-dd-active')?.scrollIntoView({ block: 'nearest' });
  }

  _open() {
    if (this._isOpen) return;
    this._isOpen = true;
    this._filtered = [...this._items];

    if (this.opts.multiSelect && Array.isArray(this._value)) {
      this._selectedValues = [...this._value];
    }

    this._renderList();

    // Fix: dùng visibility:hidden để đọc offsetHeight mà không bị flash
    // dropdown xuất hiện đúng vị trí, không nhảy từ (0,0)
    this._$dropdown.style.visibility = 'hidden';
    this._$dropdown.style.display = 'block';

    // Position NGAY BÂY GIỜ — offsetHeight đọc được vì display đã là block
    // visibility:hidden giữ layout nhưng ẩn với user
    this._positionDropdown();

    // Sau khi position xong mới cho hiện ra
    this._$dropdown.style.visibility = '';

    this._$trigger.setAttribute('aria-expanded', 'true');
    this._$trigger.classList.add('apx-focused');
    this._$chevron.textContent = '▴';

    setTimeout(() => {
      if (this._isOpen) this._$searchInput?.focus();
    }, 0);

    // Reload dataSource mỗi lần mở dropdown nếu là nguồn động (URL/hàm) —
    // đảm bảo luôn lấy dữ liệu mới nhất thay vì dùng lại kết quả cache từ
    // lần load đầu tiên. Mảng tĩnh thì bỏ qua vì không có gì để tải lại.
    if (this.opts.reloadOnOpen !== false && this.opts.dataSource != null && !Array.isArray(this.opts.dataSource)) {
      this._reloadItems();
    }
  }

  async _reloadItems() {
    const tmp = { dataSource: this.opts.dataSource, _resolved: null, _vExpr: this.opts.valueExpr, _dExpr: this.opts.displayExpr };
    await DataSource.resolveLookup(tmp, { force: true });
    this._items = tmp._resolved || [];
    this._filtered = [...this._items];
    if (this.opts.multiSelect) {
      // Giữ lại các lựa chọn còn hợp lệ với dataSource mới, bỏ những lựa
      // chọn không còn tồn tại trong danh sách vừa tải lại.
      this._selectedValues = (this._selectedValues || []).filter(v =>
        this._items.some(it => String(it[this.opts.valueExpr]) === String(v))
      );
    }
    if (this._isOpen) this._renderList();
  }
  
  _positionDropdown() {
    const triggerRect = this._$trigger.getBoundingClientRect();
    const dropdownHeight = this._$dropdown.offsetHeight;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const spaceBelow = viewportHeight - triggerRect.bottom;
    const dropdownWidth = Math.max(220, triggerRect.width);
    
    // Use fixed positioning to escape parent overflow
    this._$dropdown.style.position = 'fixed';
    
    // Always align left edge of dropdown with left edge of trigger
    let leftPos = triggerRect.left;
    // Ensure dropdown doesn't go off screen on the right
    if (leftPos + dropdownWidth > viewportWidth) {
      leftPos = Math.max(0, viewportWidth - dropdownWidth);
    }
    this._$dropdown.style.left = leftPos + 'px';
    
    // Always position dropdown at bottom of trigger
    let topPos = triggerRect.bottom + 4;
    // If not enough space below, flip to top
    if (spaceBelow < dropdownHeight + 10) {
      topPos = triggerRect.top - dropdownHeight - 4;
    }
    this._$dropdown.style.top = topPos + 'px';
    
    this._$dropdown.style.width = dropdownWidth + 'px';
    // 100000, không phải 99999: phải cao hơn .apx-edit-form-dialog (99999)
    // để dropdown mở từ ComboBox bên trong dialog sửa dòng không bị đè.
    this._$dropdown.style.zIndex = '100000';
  }

  _close() {
    this._isOpen = false;
    this._$dropdown.style.display = 'none';
    this._$trigger.setAttribute('aria-expanded', 'false');
    this._$trigger.classList.remove('apx-focused');
    this._$chevron.textContent = '▾';
    if (this._$searchInput) this._$searchInput.value = '';
    this._touched = true;
    if (this.opts.validationRules?.length) this.validate();
  }

  _toggle() { this._isOpen ? this._close() : this._open(); }

  _updateDisplayText(val) {
    if (!this._$display) return;
    if (val === null || val === undefined || val === '') {
      this._$display.textContent = this.opts.placeholder;
      this._$display.classList.add('apx-placeholder');
    } else {
      const item = this._items.find(i => String(i[this.opts.valueExpr]) === String(val));
      this._$display.textContent = item ? String(item[this.opts.displayExpr] ?? '') : String(val);
      this._$display.classList.remove('apx-placeholder');
    }
    if (this._$clearBtn) {
      this._$clearBtn.style.display = (val !== null && val !== undefined && val !== '') ? 'flex' : 'none';
    }
  }

  _updateDisplay()   { this._updateDisplayText(this._value); }
  _updateDisabled()  { this._$trigger?.classList.toggle('apx-disabled', this.opts.disabled); }

  async setDataSource(ds) {
    this.opts.dataSource = ds;
    this._items = [];
    if (Array.isArray(ds)) {
      this._items = ds;
    } else {
      const tmp = { dataSource: ds, _resolved: null, _vExpr: this.opts.valueExpr, _dExpr: this.opts.displayExpr };
      await DataSource.resolveLookup(tmp, { force: true });
      this._items = tmp._resolved || [];
    }
    this._filtered = [...this._items];
    if (this.opts.multiSelect) {
      // dataSource đổi (vd: phụ thuộc 1 field khác) → bỏ các lựa chọn cũ
      // không còn nằm trong danh sách mới, cập nhật lại badge hiển thị.
      this._selectedValues = (this._selectedValues || []).filter(v =>
        this._items.some(it => String(it[this.opts.valueExpr]) === String(v))
      );
      this._updateDisplayForMulti();
    } else {
      this._updateDisplayText(this._value);
    }
    if (this._isOpen) this._renderList();
  }

  // Override destroy() to cleanup document.mousedown listener
  destroy() {
    if (this._outsideClickHandler) {
      document.removeEventListener('mousedown', this._outsideClickHandler);
      this._outsideClickHandler = null;
    }
    this.el.innerHTML = '';
  }
}

// ══════════════════════════════════════════════════════════════
// AUTOCOMPLETE (kết hợp TextBox + ComboBox)
// ══════════════════════════════════════════════════════════════
// Khác với ComboBox (bấm để mở dropdown rồi mới gõ tìm trong ô search
// riêng), AutoComplete là 1 ô input thật — gõ trực tiếp là lọc droplist
// ngay (contains / startsWith / regex). Nếu không khớp mục nào, droplist
// hiện nút OK để submit giá trị vừa gõ thành 1 item mới, tự thêm vào danh
// sách và chọn luôn — tương tự acceptCustomValue của dxAutocomplete nhưng
// đi xa hơn: item mới được chèn thẳng vào dataSource, không chỉ chấp nhận
// text tự do.
class AutoComplete extends BaseEditor {
  constructor(el, opts = {}) {
    super(el, {
      dataSource:      [],
      valueExpr:       'id',
      displayExpr:     'name',
      searchMode:      'contains',  // 'contains' | 'startsWith' | 'regex'
      searchTimeout:   300,
      minSearchLength: 0,
      placeholder:     'Gõ để tìm...',
      noDataText:      'Không tìm thấy',
      showClearButton: true,
      itemTemplate:    null,     // fn(item) => string
      maxHeight:       260,
      maxSuggestions:  50,       // giới hạn số dòng render trong droplist (0 = không giới hạn) — bảo vệ hiệu năng với dataset lớn (vd 100k)
      allowCustomValue: true,    // cho phép thêm mới khi không tìm thấy
      addNewText:      (q) => `Thêm mới "${q}"`,   // fn(query) => string label cho nút OK
      onCustomValueAdd: null,    // fn(query) => item | Promise<item> — mặc định tự tạo {valueExpr:q, displayExpr:q}
      onItemInserted:  null,     // fn(item) — fires sau khi item mới được thêm + chọn
      onItemsLoaded:   null,     // fn(items)
      ...opts,
    });

    this._items       = [];
    this._filtered    = [];
    this._isOpen      = false;
    this._activeIdx   = -1;
    this._itemsLoaded = false;
    this._query       = '';

    this._render();
    this._loadItems();
  }

  _render() {
    this.el.className = (this.el.className || '') + ' apx-editor apx-autocomplete';
    this.el.innerHTML = this._wrapHTML(`
      <div class="apx-input-group apx-ac-group${this.opts.disabled ? ' apx-disabled' : ''}">
        <input id="${this._id}" type="text" class="apx-input apx-ac-input"
          placeholder="${esc(this.opts.placeholder)}"
          autocomplete="off"
          ${this.opts.disabled ? 'disabled' : ''}
          ${this.opts.readOnly ? 'readonly' : ''}>
        <div class="apx-input-icons">
          ${this.opts.showClearButton ? `<button class="apx-icon-btn apx-clear-btn" type="button" style="display:none" title="Xóa">✕</button>` : ''}
          <span class="apx-cb-chevron">🔍</span>
        </div>
      </div>
      <div class="apx-dropdown apx-ac-dropdown" style="display:none" role="listbox">
        <div class="apx-dd-list" style="max-height:${this.opts.maxHeight}px"></div>
        <div class="apx-dd-empty apx-ac-empty" style="display:none"></div>
      </div>
    `);

    this._$input    = this.el.querySelector('.apx-ac-input');
    this._$clearBtn = this.el.querySelector('.apx-clear-btn');
    this._$group    = this.el.querySelector('.apx-ac-group');
    this._$dropdown = this.el.querySelector('.apx-ac-dropdown');
    this._$list     = this.el.querySelector('.apx-dd-list');
    this._$empty    = this.el.querySelector('.apx-ac-empty');

    this._bindEvents();
  }

  _bindEvents() {
    // Lọc NGAY LẬP TỨC mỗi lần gõ (không debounce). Dữ liệu load 1 lần lúc
    // khởi tạo nên filter chỉ là duyệt mảng trong bộ nhớ — rất rẻ, không cần
    // debounce. Quan trọng hơn: debounce từng gây race condition — gõ nhanh
    // rồi Enter ngay khi debounce (300ms) chưa kịp chạy khiến _filtered vẫn
    // là kết quả CŨ (của ký tự trước đó), dẫn tới chọn nhầm dòng hoặc bấm
    // "Thêm mới" sai lúc thật ra đã có dòng khớp. Lọc đồng bộ loại bỏ hẳn
    // trường hợp này: Enter luôn thấy đúng _filtered của giá trị đang gõ.
    this._$input.addEventListener('input', e => {
      this._query = e.target.value;
      this._updateClearBtn();
      this._isOpen = true;
      this._$dropdown.style.display = 'block';
      this._$group.classList.add('apx-focused');
      this._runSearch(this._query);
    });

    // Bộ gõ tiếng Việt (Telex/VNI, kể cả bàn phím ảo Android/Gboard) gõ chữ
    // qua "composition": trình duyệt coi chuỗi đang gõ là "chưa chốt" cho
    // tới khi compositionend bắn ra — và với nhiều bộ gõ, phím Enter chính
    // là phím CHỐT composition đó. Nếu code của mình cũng xử lý Enter đó để
    // chọn/thêm item, giá trị sẽ bị xử lý 2 lần: 1 lần bởi handler của mình
    // (đổi input.value thành item đã chọn), 1 lần bởi trình duyệt tự chèn
    // nốt phần text đang composing vào — kết quả bị nối chuỗi kiểu
    // "Nguyễn Văn An" + "an" = "Nguyễn Văn Anan". Cờ _isComposing dưới đây
    // chặn Enter xử lý trong lúc đang composing, để trình duyệt chốt xong
    // trước đã.
    this._isComposing = false;
    this._$input.addEventListener('compositionstart', () => { this._isComposing = true; });
    this._$input.addEventListener('compositionend', () => {
      this._isComposing = false;
      // Sau khi IME chốt xong, đồng bộ lại droplist theo giá trị cuối cùng
      this._query = this._$input.value;
      this._runSearch(this._query);
    });

    this._$input.addEventListener('focus', () => {
      this._$group.classList.add('apx-focused');
      this.opts.onFocus?.({ component: this });
      if (!this._isOpen) this._open();
    });

    this._$input.addEventListener('blur', () => {
      // Delay so a click on a dropdown item / OK button registers first
      setTimeout(() => {
        if (!this.el.contains(document.activeElement)) this._close();
      }, 150);
    });

    this._$input.addEventListener('keydown', e => this._onKey(e));

    this._$clearBtn?.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      this.setValue(null);
      this._query = '';
      this._$input.value = '';
      this._$input.focus();
    });

    this._$dropdown.addEventListener('mousedown', e => e.preventDefault()); // giữ focus ô input

    this._$list.addEventListener('click', e => {
      const item = e.target.closest('.apx-dd-item');
      if (!item) return;
      const idx = parseInt(item.dataset.idx, 10);
      const row = this._filtered[idx];
      if (row) this._selectItem(row);
    });

    this._outsideClickHandler = (e) => {
      if (!this.el.contains(e.target) && this._isOpen) this._close();
    };
    document.addEventListener('mousedown', this._outsideClickHandler);
  }

  _onKey(e) {
    // Bỏ qua khi đang composing (IME đang gõ dở, vd bộ gõ tiếng Việt) — xử lý
    // Enter lúc này gây trùng chữ (xem giải thích ở compositionstart/end phía
    // trên). e.keyCode === 229 là cách nhận biết composing trên 1 số trình
    // duyệt Android không set e.isComposing chuẩn.
    if (e.isComposing || this._isComposing || e.keyCode === 229) return;

    const count = this._filtered.length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!this._isOpen) { this._open(); return; }
      this._activeIdx = Math.min(this._activeIdx + 1, count - 1);
      this._hilite();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this._activeIdx = Math.max(this._activeIdx - 1, 0);
      this._hilite();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      // An toàn: đồng bộ lại filter theo giá trị input hiện tại trước khi
      // quyết định (phòng trường hợp hiếm 'input' event chưa kịp chạy, vd
      // gõ tiếng Việt có dấu qua IME rồi Enter ngay khi đang composing).
      this._query = this._$input.value;
      this._runSearch(this._query);
      const freshCount = this._filtered.length;
      if (this._activeIdx >= 0 && this._filtered[this._activeIdx]) {
        this._selectItem(this._filtered[this._activeIdx]);
      } else if (freshCount === 0 && this._canAddNew()) {
        this._addNewValue();
      }
    } else if (e.key === 'Escape') {
      this._close();
    }
  }

  async _loadItems() {
    const tmp = {
      dataSource: this.opts.dataSource,
      _resolved:  null,
      _vExpr:     this.opts.valueExpr,
      _dExpr:     this.opts.displayExpr,
    };
    await DataSource.resolveLookup(tmp);
    this._items = tmp._resolved || (Array.isArray(this.opts.dataSource) ? this.opts.dataSource : []);
    this._itemsLoaded = true;
    this._runSearch(this._query, /* skipDebounceRender */ false);
    this._updateInputFromValue(this._value);
    this.opts.onItemsLoaded?.(this._items);
  }

  // ── Search (contains / startsWith / regex) ─────────────
  _matches(text, query) {
    const t = String(text ?? '');
    switch (this.opts.searchMode) {
      case 'startsWith':
        return t.toLowerCase().startsWith(query.toLowerCase());
      case 'regex':
        try { return new RegExp(query, 'i').test(t); }
        catch { return t.toLowerCase().includes(query.toLowerCase()); } // regex lỗi -> fallback contains
      case 'contains':
      default:
        return t.toLowerCase().includes(query.toLowerCase());
    }
  }

  _runSearch(rawQuery) {
    const q = (rawQuery ?? '').trim();
    if (q.length < this.opts.minSearchLength) {
      this._filtered = q ? [] : [...this._items];
    } else if (!q) {
      this._filtered = [...this._items];
    } else {
      this._filtered = this._items.filter(i => this._matches(i[this.opts.displayExpr], q));
    }
    this._activeIdx = this._filtered.length ? 0 : -1;
    this._renderList();
  }

  _canAddNew() {
    const q = this._query.trim();
    return this.opts.allowCustomValue && q.length >= Math.max(1, this.opts.minSearchLength);
  }

  _renderList() {
    if (!this._itemsLoaded) {
      this._$list.innerHTML = '<div class="apx-dd-loading" style="padding:12px;text-align:center;color:#888;font-size:13px">Đang tải...</div>';
      this._$list.style.display = '';
      this._$empty.style.display = 'none';
      return;
    }

    if (!this._filtered.length) {
      this._$list.style.display = 'none';
      this._$empty.style.display = 'block';
      const q = this._query.trim();
      if (this._canAddNew()) {
        this._$empty.innerHTML = `
          <div class="apx-ac-noresult-text">${esc(this.opts.noDataText)}</div>
          <button type="button" class="apx-btn apx-btn-primary apx-ac-addnew-btn">${esc(
            typeof this.opts.addNewText === 'function' ? this.opts.addNewText(q) : this.opts.addNewText
          )}</button>`;
        this._$empty.querySelector('.apx-ac-addnew-btn').addEventListener('mousedown', e => e.preventDefault());
        this._$empty.querySelector('.apx-ac-addnew-btn').addEventListener('click', e => {
          e.preventDefault();
          this._addNewValue();
        });
      } else {
        this._$empty.textContent = this.opts.noDataText;
      }
      return;
    }

    this._$list.style.display = '';
    this._$empty.style.display = 'none';
    // Chỉ render tối đa maxSuggestions dòng — dữ liệu lớn (vd 100k bản ghi)
    // mà gõ 1 ký tự phổ biến có thể khớp hàng nghìn dòng; render hết ra DOM
    // sẽ treo trình duyệt. _activeIdx/_filtered vẫn giữ đầy đủ để phím mũi
    // tên + Enter hoạt động đúng, chỉ phần hiển thị bị cắt bớt.
    const cap = this.opts.maxSuggestions;
    const shown = cap > 0 ? this._filtered.slice(0, cap) : this._filtered;
    let html = shown.map((item, idx) => {
      const label = this.opts.itemTemplate ? this.opts.itemTemplate(item) : esc(String(item[this.opts.displayExpr] ?? ''));
      const isSelected = String(item[this.opts.valueExpr]) === String(this._value);
      return `<div class="apx-dd-item${isSelected ? ' apx-dd-selected' : ''}${idx === this._activeIdx ? ' apx-dd-active' : ''}"
        data-idx="${idx}" role="option">${label}</div>`;
    }).join('');
    if (cap > 0 && this._filtered.length > cap) {
      html += `<div class="apx-dd-more-hint">+ ${this._filtered.length - cap} kết quả khác — gõ thêm để thu hẹp tìm kiếm</div>`;
    }
    this._$list.innerHTML = html;
  }

  _hilite() {
    this._$list.querySelectorAll('.apx-dd-item').forEach((el, i) => {
      el.classList.toggle('apx-dd-active', i === this._activeIdx);
    });
    this._$list.querySelector('.apx-dd-active')?.scrollIntoView({ block: 'nearest' });
  }

  _selectItem(row) {
    this.setValue(row[this.opts.valueExpr]);
    this._$input.value = String(row[this.opts.displayExpr] ?? '');
    this._query = this._$input.value;
    this._close();
  }

  // Submit ô đang gõ thành item mới: thêm vào danh sách + chọn luôn.
  // onCustomValueAdd có thể trả Promise (vd gọi API tạo record trước khi
  // chèn vào droplist) — trong lúc chờ, nút OK bị vô hiệu hoá.
  async _addNewValue() {
    const q = this._query.trim();
    if (!q) return;
    const btn = this._$empty.querySelector('.apx-ac-addnew-btn');
    if (btn) { btn.disabled = true; btn.textContent = '...'; }

    let item;
    try {
      item = this.opts.onCustomValueAdd
        ? await this.opts.onCustomValueAdd(q)
        : { [this.opts.valueExpr]: q, [this.opts.displayExpr]: q };
    } catch (err) {
      if (btn) { btn.disabled = false; btn.textContent = typeof this.opts.addNewText === 'function' ? this.opts.addNewText(q) : this.opts.addNewText; }
      console.error('[AutoComplete] onCustomValueAdd lỗi:', err);
      return;
    }
    if (!item || typeof item !== 'object') return;

    this._items.push(item);
    if (Array.isArray(this.opts.dataSource)) this.opts.dataSource.push(item); // đồng bộ ngược ra dataSource gốc nếu là mảng local
    this.opts.onItemInserted?.(item);
    this._selectItem(item);
  }

  _updateInputFromValue(val) {
    if (!this._$input) return;
    if (val === null || val === undefined || val === '') {
      this._$input.value = '';
    } else {
      const item = this._items.find(i => String(i[this.opts.valueExpr]) === String(val));
      this._$input.value = item ? String(item[this.opts.displayExpr] ?? '') : String(val);
    }
    this._updateClearBtn();
  }

  _updateClearBtn() {
    if (this._$clearBtn) this._$clearBtn.style.display = (this._$input.value && !this.opts.disabled) ? 'flex' : 'none';
  }

  _open() {
    if (this.opts.disabled) return;
    this._isOpen = true;
    this._$dropdown.style.display = 'block';
    this._$group.classList.add('apx-focused');
    this._runSearch(this._query);
  }

  _close() {
    this._isOpen = false;
    this._$dropdown.style.display = 'none';
    this._$group.classList.remove('apx-focused');
    this._touched = true;
    if (this.opts.validationRules?.length) this.validate();
  }

  _updateDisplay()  { this._updateInputFromValue(this._value); }
  _updateDisabled() {
    if (this._$input) this._$input.disabled = this.opts.disabled;
    this._$group?.classList.toggle('apx-disabled', this.opts.disabled);
  }
  _updateReadOnly() { if (this._$input) this._$input.readOnly = this.opts.readOnly; }

  async setDataSource(ds) {
    this.opts.dataSource = ds;
    const tmp = { dataSource: ds, _resolved: null, _vExpr: this.opts.valueExpr, _dExpr: this.opts.displayExpr };
    await DataSource.resolveLookup(tmp);
    this._items = tmp._resolved || (Array.isArray(ds) ? ds : []);
    this._runSearch(this._query);
    this._updateInputFromValue(this._value);
  }

  destroy() {
    if (this._outsideClickHandler) {
      document.removeEventListener('mousedown', this._outsideClickHandler);
      this._outsideClickHandler = null;
    }
    this.el.innerHTML = '';
  }
}

// ══════════════════════════════════════════════════════════════
// TAG BOX (multi-select với chip hiển thị) — thay thế dxTagBox
// ══════════════════════════════════════════════════════════════
// Về bản chất là ComboBox ở chế độ multiSelect + liveUpdate: mỗi lần tick
// checkbox, value (mảng) và onValueChanged bắn ngay lập tức — giống hệt
// hành vi dxTagBox (không cần nút "Áp dụng" như ComboBox multi-select
// thường). Kế thừa toàn bộ logic search/virtual-scroll/select-all có sẵn.
class TagBox extends ComboBox {
  constructor(el, opts = {}) {
    const multiSelectOptions = {
      showSelectAll: true,
      showConfirm:   false,          // dxTagBox không có nút Áp dụng/Hủy
      maxTags:       5,
      placeholder:   opts.placeholder || 'Chọn...',
      selectAllText: 'Chọn tất cả',
      ...(opts.multiSelectOptions || {}),
    };
    super(el, {
      ...opts,
      multiSelect:  true,   // TagBox luôn là multi-select — không cho opts ghi đè
      liveUpdate:   true,   // cập nhật giá trị tức thì, đúng hành vi dxTagBox
      multiSelectOptions,
    });
  }
}

// ── FormEditors.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — FormEditors.js
 */
/**
 * ApexGrid v2.0 — FormEditors.js
 * DateBox, CheckBox, Switch, MultiSwitch, TextArea, RadioGroup.
 *
 * DateBox/CheckBox/Switch/MultiSwitch/TextArea được TÁCH RA từ ApexForm.js
 * (trước đây là class nội bộ không export được — chỉ dùng qua ApexForm).
 * Từ nay dùng độc lập được: `new DateBox(el, opts)`, gắn trực tiếp vào
 * ApexGrid qua `editorType`, hoặc bất kỳ đâu ngoài ApexForm.
 * ApexForm.js import lại các class này (xem cuối file) thay vì định nghĩa
 * riêng — không đổi hành vi cũ, chỉ đổi chỗ định nghĩa.
 */


var esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

// ══════════════════════════════════════════════════════════════
// DATEBOX — thay dxDateBox. Hỗ trợ date / datetime / time, popup
// lịch/giờ tự vẽ (không dùng <input type=date> gốc trình duyệt).
// ══════════════════════════════════════════════════════════════
var DP_WEEKDAYS = ['T2','T3','T4','T5','T6','T7','CN'];
var DP_MONTHS   = ['Tháng 1','Tháng 2','Tháng 3','Tháng 4','Tháng 5','Tháng 6','Tháng 7','Tháng 8','Tháng 9','Tháng 10','Tháng 11','Tháng 12'];
var dp2 = n => String(n).padStart(2, '0');

class DateBox {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      value: null,
      type: 'date',  // 'date' | 'datetime' | 'time'
      disabled: false,
      readOnly: false,
      placeholder: null,
      onValueChanged: null,
      showDateTimeToggle: false,      // only meaningful when type:'date' — adds a "include time" checkbox
      dateTimeToggleLabel: 'Bao gồm giờ',
      format: null,                   // vd: "MM/dd/yyyy HH:mm:ss" — không set thì dùng format mặc định dd/mm/yyyy [HH:mm]
      ...opts
    };
    this._value      = this.opts.value || null;
    this._includeTime = this.opts.showDateTimeToggle && /T\d{2}:\d{2}/.test(String(this._value || ''));
    this._errors  = [];
    this._touched = false;
    this._popup   = null;
    this._pView   = 'days';   // 'days' | 'months'
    this._outsideHandler = e => {
      if (this._popup && !this._popup.contains(e.target) && !this.el.contains(e.target)) this._closePopup();
    };
    this._keyHandler = e => { if (e.key === 'Escape') this._closePopup(); };
    this._build();
  }

  _etype() {
    return (this.opts.type === 'date' && this._includeTime) ? 'datetime' : this.opts.type;
  }

  _parts(v) {
    if (!v) return null;
    if (this._etype() === 'time') {
      const m = /^(\d{1,2}):(\d{1,2})/.exec(String(v));
      if (!m) return null;
      return { y: null, mo: null, d: null, h: +m[1], mi: +m[2] };
    }
    const s = String(v);
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);
    if (m) return { y: +m[1], mo: +m[2] - 1, d: +m[3], h: m[4] !== undefined ? +m[4] : 0, mi: m[5] !== undefined ? +m[5] : 0 };
    const d2 = new Date(s);
    if (isNaN(d2)) return null;
    return { y: d2.getFullYear(), mo: d2.getMonth(), d: d2.getDate(), h: d2.getHours(), mi: d2.getMinutes() };
  }

  _serialize(p) {
    if (this._etype() === 'time') return `${dp2(p.h)}:${dp2(p.mi)}`;
    const datePart = `${p.y}-${dp2(p.mo + 1)}-${dp2(p.d)}`;
    if (this._etype() === 'datetime') return `${datePart}T${dp2(p.h)}:${dp2(p.mi)}`;
    return datePart;
  }

  _displayText(v) {
    const p = this._parts(v);
    if (!p) return '';
    if (this.opts.format) {
      // format string dùng cho cả 3 loại type — người dùng tự quyết định
      // token nào cần (vd type:'time' chỉ nên dùng "HH:mm" trong format)
      const d = this._etype() === 'time'
        ? new Date(1970, 0, 1, p.h, p.mi)
        : new Date(p.y, p.mo, p.d, p.h, p.mi);
      return TypeSystem.formatDate(d, this.opts.format);
    }
    if (this._etype() === 'time') return `${dp2(p.h)}:${dp2(p.mi)}`;
    const datePart = `${dp2(p.d)}/${dp2(p.mo + 1)}/${p.y}`;
    if (this._etype() === 'datetime') return `${datePart} ${dp2(p.h)}:${dp2(p.mi)}`;
    return datePart;
  }

  _placeholderText() {
    if (this.opts.placeholder) return this.opts.placeholder;
    if (this._etype() === 'time') return '--:--';
    if (this._etype() === 'datetime') return 'dd/mm/yyyy --:--';
    return 'dd/mm/yyyy';
  }

  _build() {
    const isTime = this.opts.type === 'time';
    const iconChar = isTime ? '🕐' : '📅';
    const pickTitle = isTime ? 'Chọn giờ' : this._etype() === 'datetime' ? 'Chọn ngày & giờ' : 'Chọn ngày';
    const showToggle = this.opts.showDateTimeToggle && this.opts.type === 'date';

    this.el.innerHTML = `
      <div class="apx-input-group apx-datebox-group">
        <input class="apx-input apx-dp-input" type="text" readonly
          placeholder="${esc(this._placeholderText())}"
          value="${esc(this._displayText(this._value))}"
          ${this.opts.disabled ? 'disabled' : ''}>
        <div class="apx-input-icons">
          <button type="button" class="apx-icon-btn apx-clear-btn apx-dp-clear" style="display:none" title="Xóa">✕</button>
          <button type="button" class="apx-icon-btn apx-picker-btn apx-dp-toggle" title="${pickTitle}">${iconChar}</button>
        </div>
      </div>
      ${showToggle ? `
        <label class="apx-dp-include-time">
          <input type="checkbox" class="apx-dp-include-time-cb" ${this._includeTime ? 'checked' : ''}>
          <span>${esc(this.opts.dateTimeToggleLabel)}</span>
        </label>` : ''}
      <div class="apx-editor-error" style="display:none"></div>`;

    this._$input    = this.el.querySelector('.apx-dp-input');
    this._$group    = this.el.querySelector('.apx-input-group');
    this._$err      = this.el.querySelector('.apx-editor-error');
    this._$pickerBtn = this.el.querySelector('.apx-dp-toggle');
    this._$clearBtn  = this.el.querySelector('.apx-dp-clear');
    this._$includeTimeCb = this.el.querySelector('.apx-dp-include-time-cb');

    this._updateClearBtn();

    const open = e => { e?.preventDefault(); e?.stopPropagation(); if (!this.opts.disabled && !this.opts.readOnly) this._togglePopup(); };
    this._$pickerBtn.addEventListener('click', open);
    this._$input.addEventListener('click', open);
    this._$input.addEventListener('focus', () => this._$group.classList.add('apx-focused'));

    this._$clearBtn.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      this.setValue(null);
      this._closePopup();
    });

    this._$includeTimeCb?.addEventListener('change', e => {
      this._includeTime = e.target.checked;
      this._$input.value = this._displayText(this._value);
      this._$input.placeholder = this._placeholderText();
    });
  }

  _updateClearBtn() {
    if (this._$clearBtn) this._$clearBtn.style.display = this._value ? '' : 'none';
  }

  _togglePopup() { this._popup ? this._closePopup() : this._openPopup(); }

  _openPopup() {
    if (this._popup) return;
    this._pView = 'days';
    this._popup = document.createElement('div');
    this._popup.className = 'apx-datepicker-popup';
    document.body.appendChild(this._popup);
    this._positionPopup();
    this._renderPopup();
    this._$group.classList.add('apx-focused');
    setTimeout(() => {
      document.addEventListener('mousedown', this._outsideHandler, true);
      document.addEventListener('keydown', this._keyHandler);
    }, 0);
  }

  _closePopup() {
    if (!this._popup) return;
    this._popup.remove();
    this._popup = null;
    this._$group?.classList.remove('apx-focused');
    document.removeEventListener('mousedown', this._outsideHandler, true);
    document.removeEventListener('keydown', this._keyHandler);
  }

  _positionPopup() {
    if (!this._popup) return;
    const r = this._$group.getBoundingClientRect();
    this._popup.style.position = 'fixed';
    this._popup.style.left = r.left + 'px';
    this._popup.style.top = (r.bottom + 4) + 'px';
    this._popup.style.minWidth = Math.max(r.width, 240) + 'px';
  }

  _renderPopup() {
    if (!this._popup) return;
    if (this._etype() === 'time') { this._renderTimePicker(); return; }
    const p = this._parts(this._value) || this._parts(new Date().toISOString());
    if (this._navDate === undefined) this._navDate = { y: p.y, mo: p.mo };
    this._pView === 'months' ? this._renderMonthGrid() : this._renderDayGrid(p);
  }

  _renderDayGrid(sel) {
    const { y, mo } = this._navDate;
    const first = new Date(y, mo, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday-first
    const daysInMonth = new Date(y, mo + 1, 0).getDate();
    const daysInPrev  = new Date(y, mo, 0).getDate();

    let cells = '';
    for (let i = 0; i < startOffset; i++) {
      cells += `<button type="button" class="apx-dp-day apx-dp-day-muted" data-d="${daysInPrev - startOffset + i + 1}" data-adj="-1">${daysInPrev - startOffset + i + 1}</button>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const isSel = sel && sel.y === y && sel.mo === mo && sel.d === d;
      const today = new Date();
      const isToday = today.getFullYear() === y && today.getMonth() === mo && today.getDate() === d;
      cells += `<button type="button" class="apx-dp-day${isSel ? ' apx-dp-day-sel' : ''}${isToday ? ' apx-dp-day-today' : ''}" data-d="${d}">${d}</button>`;
    }
    const totalCells = startOffset + daysInMonth;
    const trailing = (7 - (totalCells % 7)) % 7;
    for (let d = 1; d <= trailing; d++) {
      cells += `<button type="button" class="apx-dp-day apx-dp-day-muted" data-d="${d}" data-adj="1">${d}</button>`;
    }

    const timeRow = this._etype() === 'datetime' ? `
      <div class="apx-dp-sep"></div>
      <div class="apx-dp-time-row">
        <input type="number" class="apx-dp-h" min="0" max="23" value="${sel ? dp2(sel.h) : '00'}">
        <span>:</span>
        <input type="number" class="apx-dp-mi" min="0" max="59" value="${sel ? dp2(sel.mi) : '00'}">
      </div>` : '';

    this._popup.innerHTML = `
      <div class="apx-dp-cal">
        <div class="apx-dp-cal-head">
          <button type="button" class="apx-dp-nav apx-dp-prev">‹</button>
          <button type="button" class="apx-dp-monthlabel">${DP_MONTHS[mo]} ${y}</button>
          <button type="button" class="apx-dp-nav apx-dp-next">›</button>
        </div>
        <div class="apx-dp-weekdays">${DP_WEEKDAYS.map(w => `<span>${w}</span>`).join('')}</div>
        <div class="apx-dp-days">${cells}</div>
        ${timeRow}
      </div>
      <div class="apx-dp-footer">
        <button type="button" class="apx-dp-quick apx-dp-today-btn">Hôm nay</button>
      </div>`;

    this._popup.querySelector('.apx-dp-prev').addEventListener('click', () => { this._navMonth(-1); });
    this._popup.querySelector('.apx-dp-next').addEventListener('click', () => { this._navMonth(1); });
    this._popup.querySelector('.apx-dp-monthlabel').addEventListener('click', () => { this._pView = 'months'; this._renderPopup(); });
    this._popup.querySelector('.apx-dp-today-btn').addEventListener('click', () => {
      const t = new Date();
      this._navDate = { y: t.getFullYear(), mo: t.getMonth() };
      this._commitDay(t.getFullYear(), t.getMonth(), t.getDate());
    });
    this._popup.querySelectorAll('.apx-dp-day').forEach(btn => {
      btn.addEventListener('click', () => {
        const d = +btn.dataset.d;
        const adj = btn.dataset.adj ? +btn.dataset.adj : 0;
        let { y: yy, mo: mm } = this._navDate;
        if (adj) { mm += adj; if (mm < 0) { mm = 11; yy--; } if (mm > 11) { mm = 0; yy++; } this._navDate = { y: yy, mo: mm }; }
        this._commitDay(yy, mm, d);
      });
    });
    const hInp = this._popup.querySelector('.apx-dp-h');
    const miInp = this._popup.querySelector('.apx-dp-mi');
    hInp?.addEventListener('change', () => this._commitTimePart(+hInp.value, +miInp.value));
    miInp?.addEventListener('change', () => this._commitTimePart(+hInp.value, +miInp.value));
  }

  _renderMonthGrid() {
    const { y } = this._navDate;
    let cells = '';
    DP_MONTHS.forEach((m, i) => {
      cells += `<button type="button" class="apx-dp-month${i === this._navDate.mo ? ' apx-dp-month-sel' : ''}" data-mo="${i}">${m}</button>`;
    });
    this._popup.innerHTML = `
      <div class="apx-dp-cal">
        <div class="apx-dp-cal-head">
          <button type="button" class="apx-dp-nav apx-dp-prev">‹</button>
          <button type="button" class="apx-dp-monthlabel apx-dp-monthlabel-static">${y}</button>
          <button type="button" class="apx-dp-nav apx-dp-next">›</button>
        </div>
        <div class="apx-dp-months">${cells}</div>
      </div>`;
    this._popup.querySelector('.apx-dp-prev').addEventListener('click', () => { this._navDate.y--; this._renderMonthGrid(); });
    this._popup.querySelector('.apx-dp-next').addEventListener('click', () => { this._navDate.y++; this._renderMonthGrid(); });
    this._popup.querySelectorAll('.apx-dp-month').forEach(btn => {
      btn.addEventListener('click', () => { this._navDate.mo = +btn.dataset.mo; this._pView = 'days'; this._renderPopup(); });
    });
  }

  _renderTimePicker() {
    const p = this._parts(this._value) || { h: 0, mi: 0 };
    this._popup.innerHTML = `
      <div class="apx-dp-cal apx-dp-time-standalone-wrap">
        <div class="apx-dp-time-row apx-dp-time-standalone">
          <input type="number" class="apx-dp-h" min="0" max="23" value="${dp2(p.h)}">
          <span>:</span>
          <input type="number" class="apx-dp-mi" min="0" max="59" value="${dp2(p.mi)}">
        </div>
      </div>
      <div class="apx-dp-footer">
        <span></span>
        <button type="button" class="apx-btn apx-btn-primary apx-dp-ok apx-dp-time-ok">OK</button>
      </div>`;
    const hInp = this._popup.querySelector('.apx-dp-h');
    const miInp = this._popup.querySelector('.apx-dp-mi');
    this._popup.querySelector('.apx-dp-time-ok').addEventListener('click', () => {
      this.setValue(this._serialize({ h: +hInp.value || 0, mi: +miInp.value || 0 }));
      this._closePopup();
    });
  }

  _navMonth(dir) {
    let { y, mo } = this._navDate;
    mo += dir; if (mo < 0) { mo = 11; y--; } if (mo > 11) { mo = 0; y++; }
    this._navDate = { y, mo };
    this._renderDayGrid(this._parts(this._value));
  }

  _commitDay(y, mo, d) {
    const prev = this._parts(this._value);
    const h = this._etype() === 'datetime' ? (prev?.h ?? 0) : 0;
    const mi = this._etype() === 'datetime' ? (prev?.mi ?? 0) : 0;
    this.setValue(this._serialize({ y, mo, d, h, mi }));
    if (this._etype() !== 'datetime') this._closePopup();
    else this._renderDayGrid(this._parts(this._value));
  }

  _commitTimePart(h, mi) {
    const p = this._parts(this._value);
    if (!p) return;
    this.setValue(this._serialize({ ...p, h: h || 0, mi: mi || 0 }));
  }

  // ── Public API ───────────────────────────────────────────
  getValue() { return this._value; }
  setValue(v, silent = false) {
    this._value = v || null;
    if (this._$input) this._$input.value = this._displayText(this._value);
    this._updateClearBtn();
    if (!silent) this.opts.onValueChanged?.({ value: this._value, component: this });
    if (this._touched) this.validate();
  }
  validate() {
    this._errors = [];
    for (const rule of (this.opts.validationRules || [])) {
      if (rule.type === 'required' && !this._value) { this._errors.push(rule.message || 'Trường này bắt buộc'); break; }
    }
    if (this._$err) { this._$err.textContent = this._errors[0] || ''; this._$err.style.display = this._errors.length ? 'block' : 'none'; }
    this.el.classList.toggle('apx-editor-invalid', this._errors.length > 0);
    return this._errors;
  }
  isValid()   { return this._errors.length === 0; }
  getErrors() { return [...this._errors]; }
  setDisabled(v) { this.opts.disabled = v; if (this._$input) this._$input.disabled = v; }
  reset() { this.setValue(this.opts.value || null, true); this._errors = []; this._touched = false; this.el.classList.remove('apx-editor-invalid'); }
  focus() { this._$input?.focus(); }
  destroy() { this._closePopup(); this.el.innerHTML = ''; }
}

// ══════════════════════════════════════════════════════════════
// CHECKBOX — thay dxCheckBox
// ══════════════════════════════════════════════════════════════
class CheckBox {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = { value: false, text: '', disabled: false, onValueChanged: null, validationRules: [], ...opts };
    this._value  = !!this.opts.value;
    this._errors = [];
    this._touched = false;
    this._build();
  }
  _build() {
    const id = `apx_cb_${Math.random().toString(36).slice(2,8)}`;
    this.el.innerHTML = `
      <label class="apx-form-check-label" for="${id}">
        <input type="checkbox" id="${id}" class="apx-form-check-input" ${this._value ? 'checked' : ''} ${this.opts.disabled ? 'disabled' : ''}>
        <span class="apx-form-check-box"></span>
        <span class="apx-form-check-text">${esc(this.opts.text || this.opts.label || '')}</span>
      </label>
      <div class="apx-editor-error" style="display:none"></div>`;
    this._$input = this.el.querySelector('input');
    this._$err   = this.el.querySelector('.apx-editor-error');
    this._$input.addEventListener('change', () => {
      this._value = this._$input.checked;
      this.opts.onValueChanged?.({ value: this._value, component: this });
    });
  }
  getValue()   { return this._value; }
  setValue(v, silent = false) {
    this._value = !!v;
    if (this._$input) this._$input.checked = this._value;
    if (!silent) this.opts.onValueChanged?.({ value: this._value, component: this });
  }
  validate()   { return []; }
  isValid()    { return true; }
  getErrors()  { return []; }
  setDisabled(v) { this.opts.disabled = v; if (this._$input) this._$input.disabled = v; }
  reset()      { this.setValue(!!this.opts.value, true); }
  focus()      { this._$input?.focus(); }
  destroy()    { this.el.innerHTML = ''; }
}

// ══════════════════════════════════════════════════════════════
// SWITCH — thay dxSwitch
// ══════════════════════════════════════════════════════════════
class Switch {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = { value: false, onText: 'ON', offText: 'OFF', disabled: false, onValueChanged: null, ...opts };
    this._value = !!this.opts.value;
    this._build();
  }
  _build() {
    this.el.innerHTML = `
      <div class="apx-switch-track${this._value?' apx-on':''}" tabindex="0" role="switch" aria-checked="${this._value}">
        <span class="apx-switch-on-text">${esc(this.opts.onText)}</span>
        <span class="apx-switch-thumb"></span>
        <span class="apx-switch-off-text">${esc(this.opts.offText)}</span>
      </div>`;
    this._$track = this.el.querySelector('.apx-switch-track');
    const toggle = () => {
      if (this.opts.disabled) return;
      this.setValue(!this._value);
    };
    this._$track.addEventListener('click', toggle);
    this._$track.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); } });
  }
  getValue()   { return this._value; }
  setValue(v, silent = false) {
    this._value = !!v;
    this._$track?.classList.toggle('apx-on', this._value);
    this._$track?.setAttribute('aria-checked', String(this._value));
    if (!silent) this.opts.onValueChanged?.({ value: this._value, component: this });
  }
  validate()   { return []; }
  isValid()    { return true; }
  getErrors()  { return []; }
  setDisabled(v) { this.opts.disabled = v; this.el.style.opacity = v ? '.5' : ''; this.el.style.pointerEvents = v ? 'none' : ''; }
  reset()      { this.setValue(!!this.opts.value, true); }
  focus()      { this._$track?.focus(); }
  destroy()    { this.el.innerHTML = ''; }
}

// ══════════════════════════════════════════════════════════════
// MULTISWITCH — segmented control (không có tương đương trực tiếp
// bên DevExpress, hữu ích thay cho dxRadioGroup dạng "button group")
// ══════════════════════════════════════════════════════════════
class MultiSwitch {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      value: null,
      options: [],  // Array of { value, label, icon? }
      disabled: false,
      onValueChanged: null,
      ...opts
    };
    this._value = this.opts.value;
    this._build();
  }
  _build() {
    const options = this.opts.options || [];
    let buttonsHtml = '';
    options.forEach((opt, idx) => {
      const isActive = String(opt.value) === String(this._value);
      const icon = opt.icon ? `<span class="apx-ms-icon">${esc(opt.icon)}</span>` : '';
      buttonsHtml += `
        <button type="button" class="apx-ms-btn${isActive ? ' apx-active' : ''}" data-value="${esc(String(opt.value))}" data-idx="${idx}"${this.opts.disabled ? ' disabled' : ''}>
          ${icon}<span class="apx-ms-label">${esc(opt.label || opt.value)}</span>
        </button>`;
    });

    this.el.innerHTML = `
      <div class="apx-ms-track${this.opts.disabled ? ' apx-disabled' : ''}" role="radiogroup">
        ${buttonsHtml}
      </div>
      <div class="apx-editor-error" style="display:none"></div>`;

    this._$track = this.el.querySelector('.apx-ms-track');
    this._$err   = this.el.querySelector('.apx-editor-error');

    this._$track.addEventListener('click', (e) => {
      if (this.opts.disabled) return;
      const btn = e.target.closest('.apx-ms-btn');
      if (btn) this.setValue(btn.dataset.value);
    });
  }
  getValue()   { return this._value; }
  setValue(v, silent = false) {
    this._value = v;
    this._$track?.querySelectorAll('.apx-ms-btn').forEach(btn => {
      const isActive = String(btn.dataset.value) === String(v);
      btn.classList.toggle('apx-active', isActive);
      btn.setAttribute('aria-checked', isActive);
    });
    if (!silent) this.opts.onValueChanged?.({ value: this._value, component: this });
  }
  validate()   { return []; }
  isValid()    { return true; }
  getErrors()  { return []; }
  setDisabled(v) {
    this.opts.disabled = v;
    this._$track?.classList.toggle('apx-disabled', v);
    this._$track?.querySelectorAll('.apx-ms-btn').forEach(btn => btn.disabled = v);
  }
  reset()      { this.setValue(this.opts.value, true); }
  focus()      { this._$track?.querySelector('.apx-active')?.focus() || this._$track?.focus(); }
  destroy()    { this.el.innerHTML = ''; }
}

// ══════════════════════════════════════════════════════════════
// TEXTAREA — thay dxTextArea
// ══════════════════════════════════════════════════════════════
class TextArea {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = { value: '', rows: 3, maxLength: null, autoResize: true, showCounter: true,
                  placeholder: '', disabled: false, validationRules: [], onValueChanged: null, ...opts };
    this._value  = this.opts.value || '';
    this._errors = [];
    this._touched = false;
    this._build();
  }
  _build() {
    this.el.innerHTML = `
      <div class="apx-input-group apx-textarea-group">
        <textarea class="apx-input apx-textarea"
          rows="${this.opts.rows}"
          ${this.opts.maxLength ? `maxlength="${this.opts.maxLength}"` : ''}
          placeholder="${esc(this.opts.placeholder)}"
          ${this.opts.disabled ? 'disabled' : ''}>${esc(this._value)}</textarea>
      </div>
      ${this.opts.showCounter && this.opts.maxLength ? `<div class="apx-char-counter">${this._value.length}/${this.opts.maxLength}</div>` : ''}
      <div class="apx-editor-error" style="display:none"></div>`;
    this._$ta    = this.el.querySelector('textarea');
    this._$group = this.el.querySelector('.apx-input-group');
    this._$ctr   = this.el.querySelector('.apx-char-counter');
    this._$err   = this.el.querySelector('.apx-editor-error');
    this._$ta.addEventListener('input', () => {
      this._value = this._$ta.value;
      if (this.opts.autoResize) this._resize();
      if (this._$ctr) this._$ctr.textContent = `${this._value.length}/${this.opts.maxLength}`;
      this.opts.onValueChanged?.({ value: this._value, component: this });
      if (this._touched) this.validate();
    });
    this._$ta.addEventListener('focus', () => this._$group.classList.add('apx-focused'));
    this._$ta.addEventListener('blur',  () => { this._$group.classList.remove('apx-focused'); this._touched = true; this.validate(); });
    if (this.opts.autoResize) setTimeout(() => this._resize(), 0);
  }
  _resize() { this._$ta.style.height = 'auto'; this._$ta.style.height = this._$ta.scrollHeight + 'px'; }
  getValue()   { return this._value; }
  setValue(v, silent = false) {
    this._value = v ?? '';
    if (this._$ta) { this._$ta.value = this._value; if (this.opts.autoResize) this._resize(); }
    if (this._$ctr && this.opts.maxLength) this._$ctr.textContent = `${this._value.length}/${this.opts.maxLength}`;
    if (!silent) this.opts.onValueChanged?.({ value: this._value, component: this });
  }
  validate() {
    this._errors = [];
    for (const rule of (this.opts.validationRules || [])) {
      if (rule.type === 'required' && !this._value.trim()) { this._errors.push(rule.message || 'Trường này bắt buộc'); break; }
      if (rule.type === 'maxLength' && this._value.length > rule.max) { this._errors.push(rule.message || `Tối đa ${rule.max} ký tự`); break; }
    }
    if (this._$err) { this._$err.textContent = this._errors[0] || ''; this._$err.style.display = this._errors.length ? 'block' : 'none'; }
    this.el.classList.toggle('apx-editor-invalid', this._errors.length > 0);
    return this._errors;
  }
  isValid()    { return this._errors.length === 0; }
  getErrors()  { return [...this._errors]; }
  setDisabled(v) { this.opts.disabled = v; if (this._$ta) this._$ta.disabled = v; }
  reset()      { this.setValue(this.opts.value || '', true); this._errors = []; this._touched = false; this.el.classList.remove('apx-editor-invalid','apx-editor-valid'); if (this._$err) this._$err.style.display = 'none'; }
  focus()      { this._$ta?.focus(); }
  destroy()    { this.el.innerHTML = ''; }
}

// ══════════════════════════════════════════════════════════════
// RADIOGROUP — MỚI (Tier 2). Thay dxRadioGroup: danh sách radio
// button thật (semantics khác MultiSwitch — MultiSwitch là nút bấm
// dạng segmented control, RadioGroup là input[type=radio] chuẩn,
// hỗ trợ layout dọc/ngang).
// ══════════════════════════════════════════════════════════════
class RadioGroup {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      value: null,
      items: [],              // [{ value, text }] hoặc mảng string/number đơn giản
      valueExpr: 'value',
      displayExpr: 'text',
      layout: 'vertical',      // 'vertical' | 'horizontal'
      disabled: false,
      validationRules: [],
      onValueChanged: null,
      ...opts,
    };
    this._value  = this.opts.value ?? null;
    this._errors = [];
    this._name   = `apx_rg_${Math.random().toString(36).slice(2, 8)}`;
    this._build();
  }

  _norm(item) {
    if (item !== null && typeof item === 'object') {
      return { value: item[this.opts.valueExpr], text: item[this.opts.displayExpr] };
    }
    return { value: item, text: String(item) };
  }

  _build() {
    const items = (this.opts.items || []).map(i => this._norm(i));
    const itemsHtml = items.map((it, idx) => {
      const id = `${this._name}_${idx}`;
      const checked = String(it.value) === String(this._value);
      return `
        <label class="apx-radio-label" for="${id}">
          <input type="radio" id="${id}" name="${this._name}" class="apx-radio-input"
                 value="${esc(String(it.value))}" ${checked ? 'checked' : ''} ${this.opts.disabled ? 'disabled' : ''}>
          <span class="apx-radio-dot"></span>
          <span class="apx-radio-text">${esc(it.text)}</span>
        </label>`;
    }).join('');

    this.el.innerHTML = `
      <div class="apx-radiogroup apx-radiogroup-${this.opts.layout}" role="radiogroup">${itemsHtml}</div>
      <div class="apx-editor-error" style="display:none"></div>`;

    this._$group = this.el.querySelector('.apx-radiogroup');
    this._$err   = this.el.querySelector('.apx-editor-error');

    this._$group.addEventListener('change', (e) => {
      if (!e.target.matches('input[type="radio"]')) return;
      this._value = e.target.value;
      this.opts.onValueChanged?.({ value: this._value, component: this });
      this.validate();
    });
  }

  getValue()   { return this._value; }
  setValue(v, silent = false) {
    this._value = v;
    this._$group?.querySelectorAll('input[type="radio"]').forEach(inp => {
      inp.checked = String(inp.value) === String(v);
    });
    if (!silent) this.opts.onValueChanged?.({ value: this._value, component: this });
  }
  validate() {
    this._errors = [];
    for (const rule of (this.opts.validationRules || [])) {
      if (rule.type === 'required' && (this._value === null || this._value === undefined || this._value === '')) {
        this._errors.push(rule.message || 'Trường này bắt buộc'); break;
      }
    }
    if (this._$err) { this._$err.textContent = this._errors[0] || ''; this._$err.style.display = this._errors.length ? 'block' : 'none'; }
    this.el.classList.toggle('apx-editor-invalid', this._errors.length > 0);
    return this._errors;
  }
  isValid()    { return this._errors.length === 0; }
  getErrors()  { return [...this._errors]; }
  setDisabled(v) {
    this.opts.disabled = v;
    this._$group?.querySelectorAll('input[type="radio"]').forEach(inp => inp.disabled = v);
  }
  reset()      { this.setValue(this.opts.value ?? null, true); this._errors = []; this.el.classList.remove('apx-editor-invalid'); }
  focus()      { this._$group?.querySelector('input[type="radio"]')?.focus(); }
  destroy()    { this.el.innerHTML = ''; }
}

// ── RangeSlider.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — RangeSlider.js
 */
/**
 * ApexGrid v2.0 — RangeSlider.js
 * Dual-handle range slider. Thay dxRangeSlider.
 * Kéo 2 handle "start"/"end" trên 1 thanh trượt để chọn khoảng giá trị.
 *
 * Usage:
 *   new RangeSlider('#slider', {
 *     min: 0, max: 100, step: 1,
 *     start: 20, end: 80,
 *     tooltip: true,
 *     onValueChanged: (e) => console.log(e.start, e.end),
 *   });
 *
 * DevExpress → Apex:
 *   $(sel).dxRangeSlider(opts)   → new RangeSlider(sel, opts)
 *   opts.start / opts.end        → giữ nguyên tên
 *   onValueChanged(e)            → e.start, e.end (không còn e.value mảng)
 */

class RangeSlider {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      min: 0,
      max: 100,
      step: 1,
      start: 0,
      end: 100,
      tooltip: true,
      disabled: false,
      format: (v) => String(v),
      onValueChanged: null,
      ...opts,
    };
    this._start = this._clamp(this.opts.start);
    this._end   = this._clamp(this.opts.end);
    this._activeHandle = null;
    this._build();
  }

  _clamp(v) {
    const { min, max, step } = this.opts;
    const snapped = Math.round((v - min) / step) * step + min;
    return Math.min(max, Math.max(min, snapped));
  }

  _pct(v) {
    const { min, max } = this.opts;
    return max === min ? 0 : ((v - min) / (max - min)) * 100;
  }

  _build() {
    this.el.innerHTML = `
      <div class="apx-rs-wrap${this.opts.disabled ? ' apx-disabled' : ''}">
        <div class="apx-rs-track">
          <div class="apx-rs-range"></div>
          <div class="apx-rs-handle apx-rs-handle-start" tabindex="0" role="slider"></div>
          <div class="apx-rs-handle apx-rs-handle-end" tabindex="0" role="slider"></div>
        </div>
      </div>`;
    this._$track  = this.el.querySelector('.apx-rs-track');
    this._$range  = this.el.querySelector('.apx-rs-range');
    this._$hStart = this.el.querySelector('.apx-rs-handle-start');
    this._$hEnd   = this.el.querySelector('.apx-rs-handle-end');

    this._renderPositions();

    this._$hStart.addEventListener('mousedown', (e) => this._startDrag(e, 'start'));
    this._$hEnd.addEventListener('mousedown', (e) => this._startDrag(e, 'end'));
    this._$hStart.addEventListener('touchstart', (e) => this._startDrag(e.touches[0], 'start'), { passive: true });
    this._$hEnd.addEventListener('touchstart', (e) => this._startDrag(e.touches[0], 'end'), { passive: true });

    this._$hStart.addEventListener('keydown', (e) => this._keyNudge(e, 'start'));
    this._$hEnd.addEventListener('keydown', (e) => this._keyNudge(e, 'end'));

    this._moveHandler = (e) => this._onDrag(e.touches ? e.touches[0] : e);
    this._upHandler = () => this._endDrag();
  }

  _keyNudge(e, which) {
    if (this.opts.disabled) return;
    const { step } = this.opts;
    let delta = 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = step;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -step;
    else return;
    e.preventDefault();
    if (which === 'start') this._setStart(this._start + delta);
    else this._setEnd(this._end + delta);
    this._fireChange();
  }

  _startDrag(pointerLike, which) {
    if (this.opts.disabled) return;
    this._activeHandle = which;
    document.addEventListener('mousemove', this._moveHandler);
    document.addEventListener('mouseup', this._upHandler);
    document.addEventListener('touchmove', this._moveHandler, { passive: true });
    document.addEventListener('touchend', this._upHandler);
    this.el.querySelector(`.apx-rs-handle-${which}`).classList.add('apx-rs-active');
  }

  _onDrag(pointerLike) {
    if (!this._activeHandle) return;
    const rect = this._$track.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (pointerLike.clientX - rect.left) / rect.width));
    const raw = this.opts.min + ratio * (this.opts.max - this.opts.min);
    if (this._activeHandle === 'start') this._setStart(raw);
    else this._setEnd(raw);
  }

  _endDrag() {
    if (!this._activeHandle) return;
    this.el.querySelector(`.apx-rs-handle-${this._activeHandle}`).classList.remove('apx-rs-active');
    this._activeHandle = null;
    document.removeEventListener('mousemove', this._moveHandler);
    document.removeEventListener('mouseup', this._upHandler);
    document.removeEventListener('touchmove', this._moveHandler);
    document.removeEventListener('touchend', this._upHandler);
    this._fireChange();
  }

  _setStart(v) { this._start = Math.min(this._clamp(v), this._end); this._renderPositions(); }
  _setEnd(v)   { this._end   = Math.max(this._clamp(v), this._start); this._renderPositions(); }

  _renderPositions() {
    const pStart = this._pct(this._start);
    const pEnd   = this._pct(this._end);
    this._$hStart.style.left = pStart + '%';
    this._$hEnd.style.left   = pEnd + '%';
    this._$range.style.left  = pStart + '%';
    this._$range.style.width = (pEnd - pStart) + '%';
    this._$hStart.setAttribute('aria-valuenow', this._start);
    this._$hEnd.setAttribute('aria-valuenow', this._end);
    if (this.opts.tooltip) {
      this._$hStart.setAttribute('data-tip', this.opts.format(this._start));
      this._$hEnd.setAttribute('data-tip', this.opts.format(this._end));
    }
  }

  _fireChange() {
    this.opts.onValueChanged?.({ start: this._start, end: this._end, component: this });
  }

  // ── Public API ───────────────────────────────────────────
  getValue()  { return { start: this._start, end: this._end }; }
  setValue(v, silent = false) {
    if (!v) return;
    this._start = this._clamp(v.start ?? this._start);
    this._end   = this._clamp(v.end ?? this._end);
    this._renderPositions();
    if (!silent) this._fireChange();
  }
  setDisabled(v) {
    this.opts.disabled = v;
    this.el.querySelector('.apx-rs-wrap')?.classList.toggle('apx-disabled', v);
  }
  destroy() {
    document.removeEventListener('mousemove', this._moveHandler);
    document.removeEventListener('mouseup', this._upHandler);
    this.el.innerHTML = '';
  }
}

// ── DropDownBox.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — DropDownBox.js
 */
/**
 * ApexGrid v2.0 — DropDownBox.js
 * Input hiển thị 1 dòng text + dropdown chứa NỘI DUNG TỰ DO (contentTemplate)
 * — khác ComboBox ở chỗ dropdown không phải là 1 list cố định, mà là bất kỳ
 * UI nào bạn tự dựng (mini grid, cây thư mục, bảng chọn ngày phức tạp...).
 * Thay dxDropDownBox.
 *
 * Usage:
 *   const ddb = new DropDownBox('#ddb', {
 *     value: null,
 *     placeholder: 'Chọn khu vực...',
 *     displayValue: (v) => v ? `Zone ${v}` : '',
 *     width: 320,
 *     contentTemplate: (container, component) => {
 *       container.innerHTML = '<div>Nội dung tùy ý...</div>';
 *       // gọi component.setValue(x) rồi component.close() khi người dùng chọn xong
 *     },
 *   });
 *
 * DevExpress → Apex:
 *   $(sel).dxDropDownBox(opts)          → new DropDownBox(sel, opts)
 *   opts.contentTemplate(element)       → opts.contentTemplate(container, component)
 *                                          (container là DOM node thường, không phải
 *                                          jQuery; component để gọi setValue/close)
 *   opts.valueChangeEvent                → không cần, gọi component.setValue() trực tiếp
 */

class DropDownBox {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      value: null,
      placeholder: 'Chọn...',
      displayValue: (v) => (v ?? ''),
      width: null,          // dropdown width; default = trigger width
      disabled: false,
      readOnly: false,
      showClearButton: true,
      deferRendering: true, // chỉ gọi contentTemplate khi mở lần đầu
      contentTemplate: null, // (container, component) => void
      onValueChanged: null,
      onOpened: null,
      onClosed: null,
      ...opts,
    };
    this._value = this.opts.value ?? null;
    this._open  = false;
    this._contentRendered = false;

    this._outsideHandler = (e) => {
      if (this._popup && !this._popup.contains(e.target) && !this.el.contains(e.target)) this.close();
    };
    this._keyHandler = (e) => { if (e.key === 'Escape') this.close(); };

    this._build();
  }

  _build() {
    this.el.innerHTML = `
      <div class="apx-input-group apx-ddb-group">
        <input class="apx-input apx-ddb-input" type="text" readonly
          placeholder="${this._esc(this.opts.placeholder)}"
          value="${this._esc(this.opts.displayValue(this._value))}"
          ${this.opts.disabled ? 'disabled' : ''}>
        <div class="apx-input-icons">
          <button type="button" class="apx-icon-btn apx-clear-btn apx-ddb-clear" style="display:none" title="Xóa">✕</button>
          <button type="button" class="apx-icon-btn apx-picker-btn apx-ddb-toggle" title="Mở">▾</button>
        </div>
      </div>`;

    this._$input = this.el.querySelector('.apx-ddb-input');
    this._$group = this.el.querySelector('.apx-ddb-group');
    this._$clear = this.el.querySelector('.apx-ddb-clear');
    this._$toggle = this.el.querySelector('.apx-ddb-toggle');

    this._updateClear();

    const openHandler = (e) => { e.preventDefault(); if (!this.opts.disabled && !this.opts.readOnly) this.toggle(); };
    this._$input.addEventListener('click', openHandler);
    this._$toggle.addEventListener('click', openHandler);
    this._$clear.addEventListener('click', (e) => { e.stopPropagation(); this.setValue(null); });
  }

  _esc(s) { return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

  _updateClear() {
    this._$clear.style.display = (this.opts.showClearButton && this._value != null && this._value !== '') ? '' : 'none';
  }

  // ── Public API ───────────────────────────────────────────
  toggle() { this._open ? this.close() : this.open(); }

  open() {
    if (this._open || this.opts.disabled || this.opts.readOnly) return;
    this._open = true;
    this._$group.classList.add('apx-focused');
    this._$toggle.textContent = '▴';

    this._popup = document.createElement('div');
    this._popup.className = 'apx-ddb-popup';
    document.body.appendChild(this._popup);
    this._position();

    if (!this._contentRendered || !this.opts.deferRendering) {
      this._popup.innerHTML = '';
      this.opts.contentTemplate?.(this._popup, this);
      this._contentRendered = true;
    } else {
      // re-attach previously built content (giữ state, không render lại)
      this._popup.appendChild(this._cachedContent || document.createElement('div'));
    }

    setTimeout(() => {
      document.addEventListener('mousedown', this._outsideHandler, true);
      document.addEventListener('keydown', this._keyHandler);
    }, 0);

    this.opts.onOpened?.({ component: this });
  }

  close() {
    if (!this._open) return;
    this._open = false;
    this._$group.classList.remove('apx-focused');
    this._$toggle.textContent = '▾';
    if (this._popup) {
      // cache nội dung để lần mở sau khỏi phải render lại nếu deferRendering
      if (this.opts.deferRendering) this._cachedContent = this._popup.firstElementChild;
      this._popup.remove();
      this._popup = null;
    }
    document.removeEventListener('mousedown', this._outsideHandler, true);
    document.removeEventListener('keydown', this._keyHandler);
    this.opts.onClosed?.({ component: this });
  }

  _position() {
    if (!this._popup) return;
    const r = this._$group.getBoundingClientRect();
    this._popup.style.position = 'fixed';
    this._popup.style.left = r.left + 'px';
    this._popup.style.top = (r.bottom + 4) + 'px';
    this._popup.style.width = (this.opts.width || r.width) + 'px';
  }

  getValue() { return this._value; }
  setValue(v, silent = false) {
    this._value = v;
    if (this._$input) this._$input.value = this.opts.displayValue(v);
    this._updateClear();
    if (!silent) this.opts.onValueChanged?.({ value: v, component: this });
  }
  setDisabled(v) { this.opts.disabled = v; if (this._$input) this._$input.disabled = v; }
  reset() { this.setValue(this.opts.value ?? null, true); }
  focus() { this._$input?.focus(); }
  destroy() { this.close(); this.el.innerHTML = ''; }
}

// ── QueryBuilder.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — QueryBuilder.js
 */
/**
 * ApexGrid v2.0 — QueryBuilder.js
 * Giao diện xây dựng điều kiện lọc phức tạp kiểu DevExpress/Jira.
 * Hỗ trợ nhóm AND/OR lồng nhau, drag-drop, undo/redo.
 */

// ── Undo/Redo Stack ───────────────────────────────────────────
class HistoryStack {
  constructor(limit = 50) {
    this._undo = [];
    this._redo = [];
    this._limit = limit;
  }
  push(state) {
    this._undo.push(JSON.stringify(state));
    if (this._undo.length > this._limit) this._undo.shift();
    this._redo = [];
  }
  undo(current) {
    if (!this._undo.length) return null;
    this._redo.push(JSON.stringify(current));
    return JSON.parse(this._undo.pop());
  }
  redo(current) {
    if (!this._redo.length) return null;
    this._undo.push(JSON.stringify(current));
    return JSON.parse(this._redo.pop());
  }
  canUndo() { return this._undo.length > 0; }
  canRedo() { return this._redo.length > 0; }
}

class QueryBuilder {
  constructor(container, options = {}) {
    this.container = typeof container === 'string'
      ? document.querySelector(container) : container;
    this.opts = {
      fields:     options.fields    || [],   // [{field, label, dataType}]
      value:      options.value     || null, // initial filter group
      onChange:   options.onChange  || null,
      maxDepth:   options.maxDepth  || 3,
      ...options,
    };

    this._history = new HistoryStack();
    this._group   = this.opts.value
      ? JSON.parse(JSON.stringify(this.opts.value))
      : this._emptyGroup();

    this._build();
  }

  // ── Public API ─────────────────────────────────────────
  getValue()  { return JSON.parse(JSON.stringify(this._group)); }
  setValue(g) { this._group = JSON.parse(JSON.stringify(g)); this._render(); }
  clear()     { this._saveHistory(); this._group = this._emptyGroup(); this._render(); this._change(); }

  undo() {
    const prev = this._history.undo(this._group);
    if (prev) { this._group = prev; this._render(); this._change(); }
    this._updateUndoButtons();
  }
  redo() {
    const next = this._history.redo(this._group);
    if (next) { this._group = next; this._render(); this._change(); }
    this._updateUndoButtons();
  }

  // ── Internal ───────────────────────────────────────────
  _emptyGroup(logic = 'and') {
    return { logic, rules: [] };
  }

  _build() {
    this.container.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'apx-qb-wrap';
    wrap.innerHTML = `
      <div class="apx-qb-toolbar">
        <span class="apx-qb-title">🔍 Bộ lọc nâng cao</span>
        <div class="apx-qb-actions">
          <button class="apx-qb-btn apx-qb-undo" title="Hoàn tác">↩</button>
          <button class="apx-qb-btn apx-qb-redo" title="Làm lại">↪</button>
          <button class="apx-qb-btn apx-qb-clear">✕ Xóa tất cả</button>
        </div>
      </div>
      <div class="apx-qb-body"></div>
    `;
    this.container.appendChild(wrap);

    this._$body  = wrap.querySelector('.apx-qb-body');
    this._$undo  = wrap.querySelector('.apx-qb-undo');
    this._$redo  = wrap.querySelector('.apx-qb-redo');

    wrap.querySelector('.apx-qb-clear').addEventListener('click', () => this.clear());
    this._$undo.addEventListener('click', () => this.undo());
    this._$redo.addEventListener('click', () => this.redo());

    this._render();
    this._updateUndoButtons();
  }

  _render() {
    this._$body.innerHTML = '';
    this._renderGroup(this._$body, this._group, 0);
    this._updateUndoButtons();
  }

  _renderGroup(parent, group, depth) {
    const el = document.createElement('div');
    el.className = `apx-qb-group apx-qb-depth-${depth}`;
    el.innerHTML = `
      <div class="apx-qb-group-header">
        <div class="apx-qb-logic-toggle">
          <button class="apx-logic-btn ${group.logic === 'and' ? 'active' : ''}" data-logic="and">VÀ</button>
          <button class="apx-logic-btn ${group.logic === 'or'  ? 'active' : ''}" data-logic="or">HOẶC</button>
        </div>
        <div class="apx-qb-group-actions">
          ${depth < this.opts.maxDepth ? `<button class="apx-qb-add-group apx-qb-btn">+ Nhóm</button>` : ''}
          <button class="apx-qb-add-rule apx-qb-btn apx-qb-btn-primary">+ Điều kiện</button>
          ${depth > 0 ? `<button class="apx-qb-del-group apx-qb-btn apx-qb-btn-danger">✕</button>` : ''}
        </div>
      </div>
      <div class="apx-qb-rules-wrap"></div>
    `;

    const rulesWrap = el.querySelector('.apx-qb-rules-wrap');

    // Logic toggle
    el.querySelectorAll('.apx-logic-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this._saveHistory();
        group.logic = btn.dataset.logic;
        this._render();
        this._change();
      });
    });

    // Add rule
    el.querySelector('.apx-qb-add-rule').addEventListener('click', () => {
      this._saveHistory();
      group.rules.push(this._emptyRule());
      this._render();
      this._change();
    });

    // Add group
    el.querySelector('.apx-qb-add-group')?.addEventListener('click', () => {
      this._saveHistory();
      group.rules.push(this._emptyGroup());
      this._render();
      this._change();
    });

    // Delete group
    el.querySelector('.apx-qb-del-group')?.addEventListener('click', () => {
      this._saveHistory();
      this._deleteFromParent(this._group, group);
      this._render();
      this._change();
    });

    // Render children
    group.rules.forEach(rule => {
      if (rule.rules !== undefined) {
        // It's a sub-group
        this._renderGroup(rulesWrap, rule, depth + 1);
      } else {
        this._renderRule(rulesWrap, rule, group);
      }
    });

    parent.appendChild(el);
  }

  _renderRule(parent, rule, parentGroup) {
    const el = document.createElement('div');
    el.className = 'apx-qb-rule';
    el.draggable = true;

    const fieldOpts = this.opts.fields
      .map(f => `<option value="${esc(f.field)}" ${rule.field === f.field ? 'selected' : ''}>${esc(f.label)}</option>`)
      .join('');

    const selectedField = this.opts.fields.find(f => f.field === rule.field);
    const dataType      = selectedField?.dataType || 'string';
    const operators     = TypeSystem.getOperators(dataType);
    const opOpts        = operators
      .map(op => `<option value="${op.value}" ${rule.op === op.value ? 'selected' : ''}>${op.label}</option>`)
      .join('');

    const needsValue2   = rule.op === 'between';
    const noValue       = ['isblank', 'isnotblank'].includes(rule.op);

    el.innerHTML = `
      <div class="apx-qb-rule-drag" title="Kéo để sắp xếp">⠿</div>
      <select class="apx-qb-field apx-qb-sel">${fieldOpts}</select>
      <select class="apx-qb-op apx-qb-sel">${opOpts}</select>
      ${noValue ? '<span class="apx-qb-no-val"></span>' : `
        <input class="apx-qb-val apx-qb-input" type="${this._inputType(dataType)}"
          value="${esc(rule.value)}" placeholder="Giá trị...">
        ${needsValue2 ? `
          <span class="apx-qb-sep">—</span>
          <input class="apx-qb-val2 apx-qb-input" type="${this._inputType(dataType)}"
            value="${esc(rule.value2)}" placeholder="Đến...">
        ` : ''}
      `}
      <button class="apx-qb-del-rule apx-qb-btn apx-qb-btn-danger" title="Xóa điều kiện">✕</button>
    `;

    // Field change → update operators
    el.querySelector('.apx-qb-field').addEventListener('change', e => {
      this._saveHistory();
      rule.field  = e.target.value;
      rule.value  = '';
      rule.value2 = '';
      // Set default operator to first available operator for the new field's type
      const newField = this.opts.fields.find(f => f.field === rule.field);
      const newOps = TypeSystem.getOperators(newField?.dataType || 'string');
      rule.op = newOps[0]?.value || '=';
      this._render();
      this._change();
    });

    // Operator change
    el.querySelector('.apx-qb-op').addEventListener('change', e => {
      this._saveHistory();
      rule.op = e.target.value;
      this._render();
      this._change();
    });

    // Value inputs
    el.querySelector('.apx-qb-val')?.addEventListener('input', e => {
      rule.value = e.target.value;
      this._changeDebounced();
    });
    el.querySelector('.apx-qb-val2')?.addEventListener('input', e => {
      rule.value2 = e.target.value;
      this._changeDebounced();
    });

    // Delete rule
    el.querySelector('.apx-qb-del-rule').addEventListener('click', () => {
      this._saveHistory();
      const idx = parentGroup.rules.indexOf(rule);
      if (idx !== -1) parentGroup.rules.splice(idx, 1);
      this._render();
      this._change();
    });

    parent.appendChild(el);
  }

  _emptyRule() {
    const firstField = this.opts.fields[0];
    const ops        = TypeSystem.getOperators(firstField?.dataType || 'string');
    return {
      field:  firstField?.field || '',
      op:     ops[0]?.value || '=',
      value:  '',
      value2: '',
    };
  }

  _inputType(dataType) {
    if (dataType === 'date')     return 'date';
    if (dataType === 'datetime') return 'datetime-local';
    if (dataType === 'number' || dataType === 'currency') return 'number';
    return 'text';
  }

  _deleteFromParent(parent, target) {
    if (!parent.rules) return;
    const idx = parent.rules.indexOf(target);
    if (idx !== -1) { parent.rules.splice(idx, 1); return; }
    parent.rules.forEach(child => { if (child.rules) this._deleteFromParent(child, target); });
  }

  _saveHistory() {
    this._history.push(this._group);
  }

  _change() {
    this.opts.onChange && this.opts.onChange(this.getValue());
  }

  _changeDebounced() {
    clearTimeout(this._changeTimer);
    this._changeTimer = setTimeout(() => this._change(), 300);
  }

  _updateUndoButtons() {
    if (this._$undo) this._$undo.disabled = !this._history.canUndo();
    if (this._$redo) this._$redo.disabled = !this._history.canRedo();
  }

  destroy() {
    this.container.innerHTML = '';
  }
}

// ── ApexForm.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ApexForm.js
 */
/**
 * ApexGrid v2.0 — ApexForm.js
 * Form container: grid layout, grouping, cascade combobox,
 * validation summary, label modes, all editor types.
 */




var esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');


// DateBox, CheckBox, Switch, MultiSwitch, TextArea, RadioGroup — đã tách ra
// editors/FormEditors.js (import ở đầu file), không định nghĩa lại ở đây.

// ═══════════════════════════════════════════════════════════════
var EDITOR_MAP = {
  TextBox:     TextBox,
  NumberBox:   NumberBox,
  ComboBox:    ComboBox,
  SelectBox:   ComboBox,
  AutoComplete: AutoComplete,
  autocomplete: AutoComplete,   // lowercase alias
  DateBox:     DateBox,
  date:        DateBox,      // lowercase alias
  datetime:    DateBox,      // datetime-local
  time:        DateBox,      // time
  CheckBox:    CheckBox,
  checkBox:    CheckBox,       // lowercase alias
  checkbox:    CheckBox,       // lowercase alias
  Switch:      Switch,
  switch:      Switch,         // lowercase alias
  MultiSwitch: MultiSwitch,    // Segmented control for multiple values
  multiSwitch: MultiSwitch,   // lowercase alias
  TextArea:    TextArea,
  textArea:    TextArea,       // lowercase alias
  textarea:    TextArea,       // lowercase alias
  RadioGroup:  RadioGroup,
  radioGroup:  RadioGroup,         // lowercase alias
  radiogroup:  RadioGroup,         // lowercase alias
};

class ApexForm {
  constructor(container, options = {}) {
    this.container = typeof container === 'string'
      ? document.querySelector(container) : container;
    if (!this.container) throw new Error('[ApexForm] Container not found');

    this.opts = {
      items:                  [],
      colCount:               1,
      labelMode:              'top',       // 'top' | 'left' | 'floating'
      labelWidth:             160,
      labelAlign:             'left',      // 'left' | 'right'
      showRequiredMark:       true,
      showValidationSummary:  false,
      requiredMark:           ' *',
      disabled:               false,
      readOnly:               false,
      onFieldDataChanged:     null,
      onInitialized:          null,
      ...options,
    };

    this._formData  = { ...(options.formData || {}) };
    this._editors   = {};    // field → editor instance
    this._validators = {};   // field → rules
    this._engine    = new ValidationEngine();

    this._build();
    this.opts.onInitialized?.({ component: this });
  }

  // ── Build ─────────────────────────────────────────────
  _build() {
    this.container.innerHTML = '';
    this.container.classList.add('apx-form', `apx-form-cols-${this.opts.colCount}`, `apx-label-${this.opts.labelMode}`);

    if (this.opts.showValidationSummary) {
      this._$summary = document.createElement('div');
      this._$summary.className = 'apx-form-summary';
      this._$summary.style.display = 'none';
      this.container.appendChild(this._$summary);
    }

    this.opts.items.forEach(item => this._renderItem(this.container, item));
  }

  _renderItem(parent, item) {
    // ── Group ──
    if (item.itemType === 'group') {
      const grpEl = document.createElement('div');
      grpEl.className = `apx-form-group apx-form-cols-${item.colCount || this.opts.colCount}`;
      grpEl.style.gridColumn = `1 / -1`;

      if (item.caption) {
        const cap = document.createElement('div');
        cap.className = 'apx-form-group-caption';
        cap.textContent = item.caption;
        grpEl.appendChild(cap);
      }

      const body = document.createElement('div');
      body.className = `apx-form-group-body apx-form-cols-${item.colCount || this.opts.colCount}`;
      (item.items || []).forEach(child => this._renderItem(body, child));
      grpEl.appendChild(body);
      parent.appendChild(grpEl);
      return;
    }

    // ── Empty spacer ──
    if (item.itemType === 'empty') {
      const sp = document.createElement('div');
      sp.style.gridColumn = `span ${item.colSpan || 1}`;
      parent.appendChild(sp);
      return;
    }

    // ── Separator ──
    if (item.itemType === 'separator') {
      const sep = document.createElement('hr');
      sep.className = 'apx-form-separator';
      sep.style.gridColumn = '1 / -1';
      parent.appendChild(sep);
      return;
    }

    // ── Button ──
    if (item.itemType === 'button') {
      const wrap = document.createElement('div');
      wrap.style.gridColumn = `span ${item.colSpan || 1}`;
      wrap.className = 'apx-form-btn-wrap';
      const btn = document.createElement('button');
      btn.className = `apx-btn ${item.buttonType === 'danger' ? 'apx-btn-danger' : item.buttonType === 'ghost' ? 'apx-btn-ghost' : 'apx-btn-add'}`;
      btn.textContent = item.text || 'Button';
      if (item.onClick) btn.addEventListener('click', () => item.onClick({ component: this }));
      wrap.appendChild(btn);
      parent.appendChild(wrap);
      return;
    }

    // ── Regular field ──
    const field      = item.dataField || item.field || '';
    const editorType = item.editorType || 'TextBox';
    const label      = item.label?.text || item.label || this._fieldCaption(field);
    const isRequired = (item.validationRules || []).some(r => r.type === 'required');
    const colSpan    = item.colSpan || 1;

    const row = document.createElement('div');
    row.className = `apx-form-item apx-form-editor-${editorType.toLowerCase()}`;
    row.style.gridColumn = `span ${colSpan}`;

    // Label (not for checkbox/switch — they have built-in label)
    if (!['CheckBox','Switch','checkBox','checkbox','switch'].includes(editorType) && this.opts.labelMode !== 'floating') {
      const lbl = document.createElement('label');
      lbl.className = `apx-form-label apx-label-align-${this.opts.labelAlign}`;
      lbl.htmlFor   = `apxf_${field}`;
      lbl.textContent = label;
      if (isRequired && this.opts.showRequiredMark) {
        const mark = document.createElement('span');
        mark.className = 'apx-required-mark';
        mark.textContent = this.opts.requiredMark;
        lbl.appendChild(mark);
      }
      if (this.opts.labelMode === 'left') lbl.style.width = this.opts.labelWidth + 'px';
      row.appendChild(lbl);
    }

    const editorWrap = document.createElement('div');
    editorWrap.className = 'apx-form-editor-wrap';
    editorWrap.id = `apxf_${field}`;
    row.appendChild(editorWrap);

    if (item.hint) {
      const hint = document.createElement('div');
      hint.className = 'apx-form-hint';
      hint.textContent = item.hint;
      row.appendChild(hint);
    }

    parent.appendChild(row);

    // Build editor options
    const edOpts = {
      value:           field ? (this._formData[field] ?? null) : null,
      label:           '',
      placeholder:     item.placeholder || '',
      disabled:        this.opts.disabled  || item.disabled  || false,
      readOnly:        this.opts.readOnly  || item.readOnly  || false,
      validationRules: item.validationRules || [],
      ...(item.editorOptions || {}),
      onValueChanged: ({ value }) => {
        if (field) {
          this._formData[field] = value;
          this.opts.onFieldDataChanged?.({ field, value, component: this });
          // Cascade: notify dependents
          if (item.onValueChanged) item.onValueChanged({ value, formData: this._formData, component: this, getEditor: f => this._editors[f] });
        }
      },
    };

    // Instantiate editor
    let EditorClass = EDITOR_MAP[editorType] || TextBox;
    
    // Set type option for date editors (lowercase aliases)
    if (['date', 'datetime', 'time'].includes(editorType)) {
      edOpts.type = editorType;
    }
    
    const editor = new EditorClass(editorWrap, edOpts);
    if (field) {
      this._editors[field]    = editor;
      this._validators[field] = item.validationRules || [];
    }
  }

  _fieldCaption(f) {
    return (f || '').replace(/_/g,' ').replace(/([A-Z])/g,' $1').replace(/^./,s=>s.toUpperCase()).trim();
  }

  // ── Public API ─────────────────────────────────────────
  getData() { return { ...this._formData }; }

  setData(data) {
    this._formData = { ...data };
    Object.entries(this._editors).forEach(([field, editor]) => {
      if (field in data) editor.setValue(data[field], true);
    });
  }

  getEditor(field) { return this._editors[field] || null; }

  async validate() {
    const errors  = {};
    let   isValid = true;

    for (const [field, editor] of Object.entries(this._editors)) {
      const errs = editor.validate?.() || [];
      if (errs.length) { errors[field] = errs; isValid = false; }
    }

    if (this._$summary) {
      if (!isValid) {
        this._$summary.innerHTML = `
          <div class="apx-summary-title">⚠ Vui lòng kiểm tra các lỗi sau:</div>
          <ul>${Object.entries(errors).map(([f, errs]) =>
            `<li><strong>${esc(f)}</strong>: ${esc(errs[0])}</li>`
          ).join('')}</ul>`;
        this._$summary.style.display = 'block';
      } else {
        this._$summary.style.display = 'none';
      }
    }

    return { isValid, errors };
  }

  isValid() {
    return Object.values(this._editors).every(ed => ed.isValid?.() ?? true);
  }

  reset() {
    Object.values(this._editors).forEach(ed => ed.reset?.());
    if (this._$summary) this._$summary.style.display = 'none';
    this.container.querySelectorAll('.apx-editor-invalid, .apx-editor-valid')
      .forEach(el => el.classList.remove('apx-editor-invalid','apx-editor-valid'));
  }

  setDisabled(v) {
    this.opts.disabled = v;
    Object.values(this._editors).forEach(ed => ed.setDisabled?.(v));
  }

  setReadOnly(v) {
    this.opts.readOnly = v;
    Object.values(this._editors).forEach(ed => ed.setReadOnly?.(v));
  }

  /** Update a single field's datasource (useful for cascade) */
  async setFieldDataSource(field, ds) {
    const editor = this._editors[field];
    if (editor && typeof editor.setDataSource === 'function') {
      await editor.setDataSource(ds);
    }
  }

  /** Focus first invalid field */
  focusFirstInvalid() {
    for (const [, editor] of Object.entries(this._editors)) {
      if (!editor.isValid?.()) { editor.focus?.(); break; }
    }
  }

  destroy() {
    Object.values(this._editors).forEach(ed => ed.destroy?.());
    this._editors = {};
    this.container.innerHTML = '';
    this.container.classList.remove('apx-form');
  }
}

// ── ApexPopup.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ApexPopup.js
 */
/**
 * ApexGrid v2.0 — ApexPopup.js
 * Modal / non-modal popup dialog. Replaces DevExpress dxPopup.
 *
 * Usage:
 *   const popup = new ApexPopup('#popup_barcode', {
 *     width: 800,
 *     height: 650,
 *     title: 'AGV',
 *     showTitle: true,
 *     visible: false,
 *     dragEnabled: false,
 *     closeOnOutsideClick: true,
 *     showCloseButton: false,
 *     container: '.tabPanel',           // where the popup mounts (default: document.body)
 *     contentTemplate: (container) => { // container is a plain DOM element
 *       const div = document.createElement('div');
 *       div.textContent = 'hello';
 *       container.appendChild(div);
 *     },
 *     toolbarItems: [
 *       { toolbar: 'bottom', location: 'before', text: 'save', icon: 'floppy', onClick: () => {} },
 *       { toolbar: 'bottom', location: 'after',  text: 'Close', onClick: () => popup.hide() }
 *     ]
 *   });
 *   popup.show();
 *
 * DevExpress → Apex mapping:
 *   $(sel).dxPopup(opts).dxPopup("instance")   → new ApexPopup(sel, opts)
 *   popup.show() / popup.hide()                → same
 *   contentTemplate(container)                 → container is now a plain DOM
 *                                                 element, not a jQuery object.
 *                                                 Use container.appendChild(...)
 *                                                 instead of container.append(...).
 *   toolbarItems[].widget: 'dxButton'           → not needed, every toolbarItem
 *                                                 renders as a button already.
 *   toolbarItems[].options.text/icon/onClick    → moved up one level (see above).
 */

var ICONS = {
  floppy: '💾',
  plus: '+',
  refresh: '⟳',
  close: '✕',
};

function iconGlyph(icon) {
  if (!icon) return '';
  return ICONS[icon] || '';
}

// Base z-index cho ApexPopup. PHẢI lớn hơn z-index của .apx-edit-form-dialog
// (99999, xem css/theme.css) — nếu không, Lookup/DropDownBox mở picker dạng
// popup từ bên trong dialog sửa dòng (editType:'form') sẽ bị dialog đè lên
// trên, popup hiện ra nhưng không bấm chọn được (bug đã gặp 09-09-2026).
var _zCounter = 100000;

class ApexPopup {
  constructor(el, opts = {}) {
    this.el = typeof el === 'string' ? document.querySelector(el) : el;
    if (!this.el) {
      // DevExpress allows attaching dxPopup to a selector that doesn't exist
      // in the DOM yet (it creates its own root). Do the same: create a
      // detached host element so callers relying on the selector purely as
      // an identifier don't crash.
      this.el = document.createElement('div');
    }

    this.opts = {
      width: 400,
      height: 300,
      title: '',
      showTitle: true,
      visible: false,
      dragEnabled: true,
      closeOnOutsideClick: false,
      showCloseButton: true,
      container: null,          // selector or element; default document.body
      contentTemplate: null,    // (container: HTMLElement) => void
      toolbarItems: [],         // [{ toolbar:'top'|'bottom', location:'before'|'after', text, icon, onClick, disabled }]
      onShowing: null,
      onShown: null,
      onHiding: null,
      onHidden: null,
      ...opts,
    };

    this._visible = false;
    this._built = false;
    this._root = null;      // overlay backdrop
    this._frame = null;     // popup box
    this._contentEl = null;

    this._outsideHandler = (e) => {
      if (this.opts.closeOnOutsideClick && this._frame && !this._frame.contains(e.target)) {
        this.hide();
      }
    };
    this._keyHandler = (e) => {
      if (e.key === 'Escape' && this._visible) this.hide();
    };

    this._build();
    if (this.opts.visible) this.show();
  }

  // ── Build (lazy: only once) ─────────────────────────────
  // Gọi callback lifecycle tương ứng trong opts (onShowing/onShown/onHiding/
  // onHidden) nếu có khai báo. Bị thiếu ở bản trước — show()/hide() gọi
  // this._fire(...) ngay dòng đầu nhưng hàm chưa tồn tại, khiến lỗi ném ra
  // trước khi kịp hiện popup.
  _fire(eventName, ...args) {
    this.opts[eventName]?.({ component: this, element: this._root }, ...args);
  }

  _build() {
    if (this._built) return;
    this._built = true;

    const mountTarget = this.opts.container
      ? (typeof this.opts.container === 'string' ? document.querySelector(this.opts.container) : this.opts.container)
      : document.body;
    this._mount = mountTarget || document.body;

    this._root = document.createElement('div');
    this._root.className = 'apx-popup-overlay';
    this._root.style.display = 'none';
    this._root.style.zIndex = String(_zCounter++);

    this._frame = document.createElement('div');
    this._frame.className = 'apx-popup';
    this._frame.style.width = typeof this.opts.width === 'number' ? this.opts.width + 'px' : this.opts.width;
    this._frame.style.height = typeof this.opts.height === 'number' ? this.opts.height + 'px' : this.opts.height;

    if (this.opts.showTitle) {
      const titleBar = document.createElement('div');
      titleBar.className = 'apx-popup-title';
      const titleText = document.createElement('span');
      titleText.textContent = this.opts.title || '';
      titleBar.appendChild(titleText);

      if (this.opts.showCloseButton) {
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'apx-popup-close';
        closeBtn.textContent = iconGlyph('close');
        closeBtn.addEventListener('click', () => this.hide());
        titleBar.appendChild(closeBtn);
      }

      if (this.opts.dragEnabled) this._enableDrag(titleBar);
      this._frame.appendChild(titleBar);
      this._titleTextEl = titleText;
    }

    const topToolbar = this._buildToolbar('top');
    if (topToolbar) this._frame.appendChild(topToolbar);

    this._contentEl = document.createElement('div');
    this._contentEl.className = 'apx-popup-content';
    this._frame.appendChild(this._contentEl);
    this._renderContent();

    const bottomToolbar = this._buildToolbar('bottom');
    if (bottomToolbar) this._frame.appendChild(bottomToolbar);

    this._root.appendChild(this._frame);
    this._mount.appendChild(this._root);
  }

  _renderContent() {
    this._contentEl.innerHTML = '';
    if (typeof this.opts.contentTemplate === 'function') {
      this.opts.contentTemplate(this._contentEl);
    }
  }

  _buildToolbar(where) {
    const items = (this.opts.toolbarItems || []).filter(i => (i.toolbar || 'top') === where);
    if (!items.length) return null;

    const bar = document.createElement('div');
    bar.className = `apx-popup-toolbar apx-popup-toolbar-${where}`;

    const before = document.createElement('div');
    before.className = 'apx-popup-toolbar-before';
    const after = document.createElement('div');
    after.className = 'apx-popup-toolbar-after';

    items.forEach(item => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `apx-btn ${item.location === 'after' ? 'apx-btn-primary' : 'apx-btn-ghost'}`;
      if (item.disabled) btn.disabled = true;
      const glyph = iconGlyph(item.icon);
      btn.textContent = glyph ? `${glyph} ${item.text || ''}`.trim() : (item.text || '');
      if (typeof item.onClick === 'function') {
        btn.addEventListener('click', (e) => item.onClick({ event: e, component: this }));
      }
      (item.location === 'after' ? after : before).appendChild(btn);
    });

    bar.appendChild(before);
    bar.appendChild(after);
    return bar;
  }

  _enableDrag(handle) {
    let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false;
    handle.style.cursor = 'move';
    handle.addEventListener('mousedown', (e) => {
      dragging = true;
      sx = e.clientX; sy = e.clientY;
      const rect = this._frame.getBoundingClientRect();
      ox = rect.left; oy = rect.top;
      this._frame.style.position = 'fixed';
      this._frame.style.margin = '0';
      this._frame.style.left = ox + 'px';
      this._frame.style.top = oy + 'px';
      e.preventDefault();
    });
    const move = (e) => {
      if (!dragging) return;
      this._frame.style.left = (ox + e.clientX - sx) + 'px';
      this._frame.style.top = (oy + e.clientY - sy) + 'px';
    };
    const up = () => { dragging = false; };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
    this._dragCleanup = () => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
    };
  }

  // ── Public API ───────────────────────────────────────────
  show() {
    if (!this._built) this._build();
    this._fire('onShowing');
    this._root.style.display = 'flex';
    // re-render content each time it's shown, so contentTemplate can rebuild
    // fresh state (mirrors DevExpress re-invoking contentTemplate on show)
    this._renderContent();
    document.addEventListener('mousedown', this._outsideHandler, true);
    document.addEventListener('keydown', this._keyHandler);
    this._visible = true;
    this._fire('onShown');
    return this;
  }

  hide() {
    if (!this._built || !this._visible) return this;
    this._fire('onHiding');
    this._root.style.display = 'none';
    document.removeEventListener('mousedown', this._outsideHandler, true);
    document.removeEventListener('keydown', this._keyHandler);
    this._visible = false;
    this._fire('onHidden');
    return this;
  }

  toggle() {
    return this._visible ? this.hide() : this.show();
  }

  isVisible() {
    return this._visible;
  }

  // Partial DevExpress-style option() setter, covers the fields
  // migrated code actually touches (title, visible, contentTemplate).
  option(name, value) {
    if (arguments.length === 1) return this.opts[name];
    this.opts[name] = value;
    if (name === 'title' && this._titleTextEl) this._titleTextEl.textContent = value || '';
    if (name === 'contentTemplate' && this._contentEl) this._renderContent();
    if (name === 'visible') { value ? this.show() : this.hide(); }
    return this;
  }

  dispose() {
    this.hide();
    if (this._dragCleanup) this._dragCleanup();
    if (this._root && this._root.parentNode) this._root.parentNode.removeChild(this._root);
    this._built = false;
  }
}

// ── ApexTabPanel.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ApexTabPanel.js
 */
/**
 * ApexGrid v2.0 — ApexTabPanel.js
 * Tab container. Replaces DevExpress dxTabPanel.
 *
 * Lazy rendering: itemTemplate(data, index, element) is only invoked the
 * FIRST time a tab is activated, and the rendered element is cached — so
 * expensive content (e.g. an ApexGrid instance per tab, like in the AGV
 * settings screen) is built once, not rebuilt on every tab switch.
 *
 * Usage:
 *   new ApexTabPanel('#tabPanel', {
 *     height: 'auto',
 *     items: [{ title: 'LINE FRONT' }, { title: 'BARCODE' }],
 *     onSelectionChanged(e) { console.log(e.addedItems[0].title); },
 *     itemTemplate(data, index, element) {
 *       // element is a plain DOM node — build/append your grid here
 *     }
 *   });
 *
 * DevExpress → Apex mapping:
 *   $(sel).dxTabPanel(opts)                → new ApexTabPanel(sel, opts)
 *   items: [{ title }]                     → same
 *   itemTemplate(data, index, element)     → same signature, element is a
 *                                             plain DOM node (not jQuery)
 *   onSelectionChanged(e)                  → same shape: e.addedItems[0]
 *   swipeEnabled                           → basic touch-swipe supported
 *   animationEnabled                       → CSS fade only (no slide)
 */

class ApexTabPanel {
  constructor(el, opts = {}) {
    this.el = typeof el === 'string' ? document.querySelector(el) : el;
    if (!this.el) throw new Error(`ApexTabPanel: element not found for "${el}"`);

    this.opts = {
      height: 'auto',
      swipeEnabled: false,
      animationEnabled: true,
      selectedIndex: 0,
      items: [],
      itemTemplate: null,       // (data, index, element) => void
      onSelectionChanged: null, // ({ addedItems, removedItems }) => void
      ...opts,
    };

    this._selectedIndex = -1;
    this._panes = [];   // { el, rendered }
    this._tabs = [];    // header button elements

    this._build();
    this.selectTab(this.opts.selectedIndex || 0);
  }

  _build() {
    this.el.innerHTML = '';
    this.el.classList.add('apx-tabpanel');
    if (this.opts.height && this.opts.height !== 'auto') {
      this.el.style.height = typeof this.opts.height === 'number' ? this.opts.height + 'px' : this.opts.height;
    }

    this._header = document.createElement('div');
    this._header.className = 'apx-tabpanel-header';
    this._body = document.createElement('div');
    this._body.className = 'apx-tabpanel-body';

    this.opts.items.forEach((item, index) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'apx-tabpanel-tab';
      tab.textContent = item.title || `Tab ${index + 1}`;
      tab.addEventListener('click', () => this.selectTab(index));
      this._header.appendChild(tab);
      this._tabs.push(tab);

      const pane = document.createElement('div');
      pane.className = 'apx-tabpanel-pane';
      pane.style.display = 'none';
      this._body.appendChild(pane);
      this._panes.push({ el: pane, rendered: false });
    });

    this.el.appendChild(this._header);
    this.el.appendChild(this._body);

    if (this.opts.swipeEnabled) this._enableSwipe();
  }

  _enableSwipe() {
    let sx = null;
    this._body.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    this._body.addEventListener('touchend', (e) => {
      if (sx === null) return;
      const dx = e.changedTouches[0].clientX - sx;
      sx = null;
      if (Math.abs(dx) < 40) return;
      const next = dx < 0 ? this._selectedIndex + 1 : this._selectedIndex - 1;
      if (next >= 0 && next < this.opts.items.length) this.selectTab(next);
    }, { passive: true });
  }

  _renderPane(index) {
    const pane = this._panes[index];
    if (pane.rendered) return;
    pane.rendered = true;
    const data = this.opts.items[index];
    if (typeof this.opts.itemTemplate === 'function') {
      this.opts.itemTemplate(data, index, pane.el);
    } else if (data && data.text) {
      pane.el.textContent = data.text;
    }
  }

  // ── Public API ───────────────────────────────────────────
  selectTab(index) {
    if (index < 0 || index >= this.opts.items.length) return this;
    const prevIndex = this._selectedIndex;
    if (prevIndex === index) return this;

    this._tabs.forEach((t, i) => t.classList.toggle('apx-tabpanel-tab-active', i === index));
    this._panes.forEach((p, i) => {
      p.el.style.display = i === index ? '' : 'none';
      if (i === index && this.opts.animationEnabled) {
        p.el.classList.remove('apx-tabpanel-fade');
        // force reflow so the animation replays on repeated selection
        void p.el.offsetWidth;
        p.el.classList.add('apx-tabpanel-fade');
      }
    });

    this._renderPane(index);
    this._selectedIndex = index;

    if (typeof this.opts.onSelectionChanged === 'function') {
      this.opts.onSelectionChanged({
        addedItems: [this.opts.items[index]],
        removedItems: prevIndex >= 0 ? [this.opts.items[prevIndex]] : [],
        component: this,
      });
    }
    return this;
  }

  option(name, value) {
    if (arguments.length === 1) return this.opts[name];
    this.opts[name] = value;
    if (name === 'selectedIndex') this.selectTab(value);
    return this;
  }

  getSelectedIndex() {
    return this._selectedIndex;
  }

  refresh() {
    // force re-render of the currently active pane's content owner (e.g. an
    // ApexGrid inside it) — panes are responsible for their own refresh()
    const pane = this._panes[this._selectedIndex];
    if (pane) pane.rendered = false;
    this._renderPane(this._selectedIndex);
    return this;
  }

  dispose() {
    this.el.innerHTML = '';
  }
}

// ── Lookup.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — Lookup.js
 */
/**
 * ApexGrid v2.0 — Lookup.js
 * Picker dạng popup toàn màn hình nhỏ (không phải dropdown inline như
 * ComboBox) — bấm vào ô hiển thị sẽ mở 1 ApexPopup có ô tìm kiếm + danh
 * sách, chọn xong bấm "Xong". Phù hợp danh sách dài hoặc màn hình mobile
 * hẹp. Thay dxLookup.
 *
 * Usage:
 *   new Lookup('#lookup1', {
 *     dataSource: 'GetAgv',
 *     valueExpr: 'name', displayExpr: 'name',
 *     value: null,
 *     multiSelect: false,
 *     searchEnabled: true,
 *     title: 'Chọn AGV',
 *     placeholder: 'Chọn AGV...',
 *     onValueChanged: (e) => console.log(e.value),
 *   });
 *
 * DevExpress → Apex:
 *   $(sel).dxLookup(opts)   → new Lookup(sel, opts)
 *   opts.title              → title của popup (giữ nguyên tên)
 *   opts.pageLoadMode       → không cần, Lookup luôn tải hết dataSource 1 lần
 *                              (giống ComboBox) — dùng ComboBox nếu cần ảo hoá
 *                              danh sách cực lớn.
 */


var esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

class Lookup {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      dataSource: [],
      valueExpr: 'value',
      displayExpr: 'name',
      value: null,
      multiSelect: false,
      searchEnabled: true,
      title: 'Chọn',
      placeholder: 'Chọn...',
      searchPlaceholder: 'Tìm kiếm...',
      doneText: 'Xong',
      clearText: 'Xóa',
      showClearButton: true,
      disabled: false,
      onValueChanged: null,
      ...opts,
    };
    this._value = this.opts.multiSelect
      ? (Array.isArray(this.opts.value) ? [...this.opts.value] : [])
      : (this.opts.value ?? null);
    this._items = [];
    this._filtered = [];
    this._pendingValue = this._value; // giá trị đang chọn trong popup, chưa "Xong"
    this._build();
    this._loadItems();
  }

  async _loadItems(force = false) {
    this._items = await DataSource.resolveLookup({
      dataSource: this.opts.dataSource,
      valueExpr: this.opts.valueExpr,
      displayExpr: this.opts.displayExpr,
    }, { force });
    this._updateDisplay();
  }

  _build() {
    this.el.innerHTML = `
      <div class="apx-input-group apx-lookup-group">
        <input class="apx-input apx-lookup-input" type="text" readonly
          placeholder="${esc(this.opts.placeholder)}"
          ${this.opts.disabled ? 'disabled' : ''}>
        <div class="apx-input-icons">
          <button type="button" class="apx-icon-btn apx-clear-btn apx-lookup-clear" style="display:none" title="Xóa">✕</button>
          <button type="button" class="apx-icon-btn apx-picker-btn apx-lookup-toggle" title="Mở">▾</button>
        </div>
      </div>`;
    this._$input = this.el.querySelector('.apx-lookup-input');
    this._$group = this.el.querySelector('.apx-lookup-group');
    this._$clear = this.el.querySelector('.apx-lookup-clear');

    const openHandler = () => { if (!this.opts.disabled) this._openPicker(); };
    this._$input.addEventListener('click', openHandler);
    this.el.querySelector('.apx-lookup-toggle').addEventListener('click', openHandler);
    this._$clear.addEventListener('click', (e) => { e.stopPropagation(); this.setValue(this.opts.multiSelect ? [] : null); });
  }

  _displayFor(val) {
    const item = this._items.find(i => String(i[this.opts.valueExpr]) === String(val));
    return item ? item[this.opts.displayExpr] : val;
  }

  _updateDisplay() {
    if (!this._$input) return;
    let text = '';
    if (this.opts.multiSelect) {
      const vals = this._value || [];
      text = vals.length ? `Đã chọn ${vals.length}: ${vals.map(v => this._displayFor(v)).join(', ')}` : '';
    } else {
      text = this._value != null ? (this._displayFor(this._value) ?? '') : '';
    }
    this._$input.value = text;
    this._$clear.style.display = (this.opts.showClearButton && (this.opts.multiSelect ? (this._value || []).length : this._value != null)) ? '' : 'none';
  }

  _openPicker() {
    this._pendingValue = this.opts.multiSelect ? [...(this._value || [])] : this._value;
    this._filtered = [...this._items];

    // Reload dataSource mỗi lần mở picker nếu là nguồn động (URL/hàm) —
    // đảm bảo luôn lấy dữ liệu mới nhất, không dùng lại cache/kết quả cũ.
    // Mảng tĩnh (vd: option list cascade đã tính sẵn) thì bỏ qua.
    if (this.opts.reloadOnOpen !== false && this.opts.dataSource != null && !Array.isArray(this.opts.dataSource)) {
      this._loadItems(true).then(() => {
        this._filtered = [...this._items];
        if (this._activePopup) this._renderPicker(this._activePopup._contentEl, this._activePopup);
      });
    }

    // KHAI BÁO TRƯỚC bằng `let` (không gán ngay) — ApexPopup._build() gọi
    // contentTemplate/toolbarItems[].onClick ĐỒNG BỘ ngay trong constructor
    // (trước khi "new ApexPopup(...)" trả về), nên nếu dùng `const popup =
    // new ApexPopup(...)` thì các closure bên dưới tham chiếu `popup` sẽ rơi
    // vào TDZ → "Cannot access 'popup' before initialization". Đây là bug
    // đã gặp và fix trước đó — quay lại 1 lần nữa ở đây, giữ nguyên cách
    // fix cũ (let + gán sau) để tránh tái diễn.
    let popup;
    popup = new ApexPopup(document.createElement('div'), {
      width: 380,
      height: 480,
      title: this.opts.title,
      showTitle: true,
      dragEnabled: false,
      closeOnOutsideClick: true,
      contentTemplate: (container) => this._renderPicker(container, popup),
      toolbarItems: [
        { toolbar: 'bottom', location: 'before', text: this.opts.clearText, onClick: () => {
          this._pendingValue = this.opts.multiSelect ? [] : null;
          this._renderPicker(popup._contentEl, popup);
        }},
        { toolbar: 'bottom', location: 'after', text: this.opts.doneText, onClick: () => {
          this.setValue(this._pendingValue);
          popup.hide();
          popup.dispose();
        }},
      ],
      onHidden: () => { if (this._activePopup === popup) this._activePopup = null; },
    });
    this._activePopup = popup;
    popup.show();
  }

  _renderPicker(container, popup) {
    container.innerHTML = `
      ${this.opts.searchEnabled ? `<input type="text" class="apx-input apx-lookup-search" placeholder="${esc(this.opts.searchPlaceholder)}">` : ''}
      <div class="apx-lookup-list-wrap"><div class="apx-lookup-list"></div></div>`;
    const listEl = container.querySelector('.apx-lookup-list');
    const renderList = () => {
      listEl.innerHTML = this._filtered.map(item => {
        const val = item[this.opts.valueExpr];
        const text = item[this.opts.displayExpr];
        const selected = this.opts.multiSelect
          ? this._pendingValue.some(v => String(v) === String(val))
          : String(this._pendingValue) === String(val);
        return `<div class="apx-lookup-item${selected ? ' apx-lookup-selected' : ''}" data-value="${esc(String(val))}">
          ${this.opts.multiSelect ? `<span class="apx-lookup-cb">${selected ? '✓' : ''}</span>` : ''}
          <span>${esc(text)}</span>
        </div>`;
      }).join('') || `<div class="apx-lookup-empty">Không có dữ liệu</div>`;
    };
    renderList();

    listEl.addEventListener('click', (e) => {
      const row = e.target.closest('.apx-lookup-item');
      if (!row) return;
      const val = row.dataset.value;
      const item = this._items.find(i => String(i[this.opts.valueExpr]) === val);
      const realVal = item ? item[this.opts.valueExpr] : val;
      if (this.opts.multiSelect) {
        const idx = this._pendingValue.findIndex(v => String(v) === String(realVal));
        if (idx === -1) this._pendingValue.push(realVal); else this._pendingValue.splice(idx, 1);
        renderList();
      } else {
        this._pendingValue = realVal;
        this.setValue(this._pendingValue);
        popup.hide();
        popup.dispose();
      }
    });

    const searchInp = container.querySelector('.apx-lookup-search');
    searchInp?.addEventListener('input', () => {
      const q = searchInp.value.trim().toLowerCase();
      this._filtered = !q ? [...this._items] : this._items.filter(i =>
        String(i[this.opts.displayExpr]).toLowerCase().includes(q));
      renderList();
    });
  }

  // ── Public API ───────────────────────────────────────────
  getValue() { return this._value; }
  setValue(v, silent = false) {
    this._value = this.opts.multiSelect ? (Array.isArray(v) ? v : []) : v;
    this._updateDisplay();
    if (!silent) this.opts.onValueChanged?.({ value: this._value, component: this });
  }
  async setDataSource(ds) {
    this.opts.dataSource = ds;
    await this._loadItems(true);
  }
  setDisabled(v) { this.opts.disabled = v; if (this._$input) this._$input.disabled = v; }
  reset() { this.setValue(this.opts.multiSelect ? [] : (this.opts.value ?? null), true); }
  focus() { this._$input?.focus(); }
  destroy() { this.el.innerHTML = ''; }
}

// ── ValidationSummary.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ValidationSummary.js
 */
/**
 * ApexGrid v2.0 — ValidationSummary.js
 * Danh sách lỗi validate tổng hợp, DÙNG ĐỘC LẬP — không cần bọc trong
 * ApexForm (ApexForm đã có tóm tắt lỗi riêng khi `showValidationSummary:
 * true`; component này dành cho khi bạn tự dựng layout editor rời rạc,
 * không qua ApexForm — ví dụ 1 hàng đang edit trong ApexGrid, hoặc 1
 * nhóm field tự tay đặt trong popup). Thay dxValidationSummary.
 *
 * Cách dùng — cách 1: đăng ký editor, tự gọi validate():
 *   const summary = new ValidationSummary('#summary');
 *   summary.registerEditor('username', usernameEditor);
 *   summary.registerEditor('email', emailEditor);
 *   ...
 *   const isValid = summary.validateAll();   // gọi .validate() từng editor + hiển thị
 *
 * Cách dùng — cách 2: tự đẩy lỗi vào (không cần editor instance):
 *   summary.setErrors({ username: ['Bắt buộc'], email: ['Email không hợp lệ'] });
 *
 * DevExpress → Apex:
 *   $(sel).dxValidationSummary({ validationGroup: 'g1' })
 *     → new ValidationSummary(sel)  rồi summary.registerEditor(field, editorInstance)
 *       cho từng editor liên quan (không có khái niệm "validationGroup" toàn cục
 *       qua tên chuỗi — đăng ký tường minh thay vì ngầm định qua nhóm)
 */

var esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

class ValidationSummary {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      title: '⚠ Vui lòng kiểm tra các lỗi sau:',
      labels: {},          // field → nhãn hiển thị đẹp, mặc định dùng luôn tên field
      showWhenEmpty: false,
      onErrorClick: null,  // (field) => void — bấm vào 1 dòng lỗi, hữu ích để focus editor tương ứng
      ...opts,
    };
    this._editors = {};    // field → editor instance (phải có .validate()/.getErrors())
    this._errors  = {};    // field → [msg, ...] — nguồn "đẩy tay" qua setErrors()
    this._build();
  }

  _build() {
    this.el.innerHTML = `<div class="apx-form-summary" style="display:${this.opts.showWhenEmpty ? 'block' : 'none'}"></div>`;
    this._$box = this.el.querySelector('.apx-form-summary');
  }

  /** Gắn 1 editor (TextBox/ComboBox/DateBox/.../hoặc bất kỳ object có validate()+getErrors()) */
  registerEditor(field, editorInstance, label) {
    this._editors[field] = editorInstance;
    if (label) this.opts.labels[field] = label;
    return this;
  }

  unregisterEditor(field) {
    delete this._editors[field];
    delete this._errors[field];
    return this;
  }

  /** Chạy validate() trên toàn bộ editor đã đăng ký, hiển thị kết quả, trả về isValid */
  validateAll() {
    const errors = {};
    let isValid = true;
    for (const [field, editor] of Object.entries(this._editors)) {
      const errs = editor.validate?.() ?? editor.getErrors?.() ?? [];
      if (errs.length) { errors[field] = errs; isValid = false; }
    }
    this._errors = errors;
    this._render();
    return isValid;
  }

  /** Đẩy lỗi tay (không qua editor instance) — ví dụ lỗi trả về từ server sau khi submit */
  setErrors(errorsByField) {
    this._errors = { ...errorsByField };
    this._render();
    return Object.keys(this._errors).length === 0;
  }

  clear() {
    this._errors = {};
    this._render();
  }

  _render() {
    const entries = Object.entries(this._errors).filter(([, errs]) => errs && errs.length);
    if (!entries.length) {
      this._$box.style.display = this.opts.showWhenEmpty ? 'block' : 'none';
      this._$box.innerHTML = this.opts.showWhenEmpty ? `<div class="apx-summary-empty">Không có lỗi</div>` : '';
      return;
    }
    this._$box.style.display = 'block';
    this._$box.innerHTML = `
      <div class="apx-summary-title">${esc(this.opts.title)}</div>
      <ul>${entries.map(([field, errs]) => {
        const label = this.opts.labels[field] || field;
        return `<li data-field="${esc(field)}"><strong>${esc(label)}</strong>: ${esc(errs[0])}</li>`;
      }).join('')}</ul>`;

    if (this.opts.onErrorClick) {
      this._$box.querySelectorAll('li[data-field]').forEach(li => {
        li.style.cursor = 'pointer';
        li.addEventListener('click', () => this.opts.onErrorClick(li.dataset.field, this._editors[li.dataset.field]));
      });
    }
  }

  isValid() { return Object.values(this._errors).every(errs => !errs || !errs.length); }
  getErrors() { return { ...this._errors }; }
  destroy() { this.el.innerHTML = ''; }
}

// ── ScrollView.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ScrollView.js
 */
/**
 * ApexGrid v2.0 — ScrollView.js
 * Thay dxScrollView. Về bản chất chỉ là CSS `overflow:auto` (class
 * `.apx-scroll-view` trong theme.css) — component này chỉ là 1 wrapper
 * MỎNG cung cấp API `.scrollTo()`/`.refresh()`/`.content()` cho code cũ
 * đang gọi `.dxScrollView("instance")` rồi dùng các method đó, để không
 * phải viết lại toàn bộ logic scroll bằng tay.
 *
 * Đa số trường hợp KHÔNG cần dùng class này — chỉ cần thêm class
 * `apx-scroll-view` vào phần tử là đủ (xem mục "ScrollView Migration"
 * trong MIGRATION_GUIDE). Chỉ dùng `new ScrollView(...)` khi code cũ có
 * gọi `scrollTo()`/sự kiện `onScroll`/`onReachBottom` (infinite scroll).
 *
 * Usage:
 *   new ScrollView('#scrollContainer', {
 *     onReachBottom: () => loadMore(),
 *     onScroll: (e) => console.log(e.scrollTop),
 *   });
 *
 * DevExpress → Apex:
 *   $(sel).dxScrollView(opts).dxScrollView("instance")   → new ScrollView(sel, opts)
 *   scrollView.scrollTo(top)                              → giữ nguyên
 *   scrollView.content()                                  → giữ nguyên (trả về element chứa nội dung)
 *   reachBottomText / pullDownToRefresh                    → không hỗ trợ (native browser scroll,
 *                                                             không có UI kéo-để-làm-mới)
 */

class ScrollView {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      onScroll: null,
      onReachBottom: null,
      reachBottomOffset: 20, // px còn cách đáy bao nhiêu thì coi là "chạm đáy"
      ...opts,
    };
    this.el.classList.add('apx-scroll-view');
    this._reachedBottom = false;

    this._onScrollHandler = (e) => this._handleScroll(e);
    this.el.addEventListener('scroll', this._onScrollHandler);
  }

  _handleScroll(e) {
    const el = this.el;
    this.opts.onScroll?.({ scrollTop: el.scrollTop, scrollLeft: el.scrollLeft, component: this });

    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceToBottom <= this.opts.reachBottomOffset) {
      if (!this._reachedBottom) {
        this._reachedBottom = true;
        this.opts.onReachBottom?.({ component: this });
      }
    } else {
      this._reachedBottom = false;
    }
  }

  // ── Public API (khớp tên với dxScrollView) ──────────────
  scrollTo(top) { this.el.scrollTop = top; return this; }
  scrollToElement(child) { child?.scrollIntoView?.({ block: 'nearest' }); return this; }
  scrollHeight() { return this.el.scrollHeight; }
  content() { return this.el; }
  refresh() { this._handleScroll(); return this; }
  destroy() { this.el.removeEventListener('scroll', this._onScrollHandler); }
}

// ── ApexChart.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ApexChart.js
 */
/**
 * ApexGrid v2.0 — ApexChart.js
 * Thay dxChart. KHÔNG tự vẽ chart từ đầu — wrap Chart.js (biểu đồ line/bar/
 * area/spline/scatter, multi-axis, zoom/pan) vì tự viết lại toàn bộ hệ
 * thống trục/legend/tooltip/zoom từ số 0 sẽ rất tốn công và dễ sai mà
 * không mang lại lợi ích gì so với dùng thư viện đã được kiểm chứng rộng
 * rãi.
 *
 * BẮT BUỘC include Chart.js trước khi dùng class này (không tự động tải):
 *   <script src="https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.4/chart.umd.min.js"></script>
 *
 * Muốn zoom/pan (opts.zoomAndPan) thì include thêm plugin (tùy chọn —
 * không có plugin thì opts.zoomAndPan bị bỏ qua, không lỗi):
 *   <script src="https://cdnjs.cloudflare.com/ajax/libs/chartjs-plugin-zoom/2.0.1/chartjs-plugin-zoom.min.js"></script>
 *
 * Usage (API cố tình đặt gần giống dxChart để dễ migrate):
 *   new ApexChart('#chart1', {
 *     dataSource: [{ month: 'T1', revenue: 120, cost: 80 }, ...],
 *     commonSeriesSettings: { argumentField: 'month', type: 'line' },
 *     series: [
 *       { valueField: 'revenue', name: 'Doanh thu' },
 *       { valueField: 'cost', name: 'Chi phí', type: 'bar', axis: 'secondary' },
 *     ],
 *     valueAxis: [{ name: 'primary' }, { name: 'secondary', position: 'right' }],
 *     legend: { visible: true },
 *     zoomAndPan: { argumentAxis: 'both' },
 *   });
 *
 * DevExpress → Apex:
 *   $(sel).dxChart(opts)              → new ApexChart(sel, opts)
 *   opts.dataSource/series/commonSeriesSettings/argumentAxis/valueAxis/
 *   legend/tooltip                     → giữ gần như nguyên tên & shape
 *   opts.zoomAndPan                    → cần thêm plugin chartjs-plugin-zoom (xem trên)
 *   chart.option('dataSource', data)  → dùng để nạp dữ liệu mới, animate lại
 */


var CHART_TYPE_MAP = {
  line:            { type: 'line',  fill: false, tension: 0 },
  spline:          { type: 'line',  fill: false, tension: 0.35 },
  area:            { type: 'line',  fill: true,  tension: 0 },
  splinearea:      { type: 'line',  fill: true,  tension: 0.35 },
  bar:             { type: 'bar',   fill: false, tension: 0 },
  stackedbar:      { type: 'bar',   fill: false, tension: 0, stack: 'apx-stack' },
  fullstackedbar:  { type: 'bar',   fill: false, tension: 0, stack: 'apx-stack' },
  scatter:         { type: 'scatter', fill: false, tension: 0 },
};

var PALETTE = ['#2563eb','#7c3aed','#db2777','#dc2626','#d97706','#16a34a','#0891b2','#9333ea'];

class ApexChart {
  constructor(el, opts = {}) {
    this.el = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      dataSource: [],
      commonSeriesSettings: { argumentField: 'arg', type: 'line' },
      series: [],                 // [{ valueField, argumentField?, name, type?, color?, axis? }]
      argumentAxis: {},           // { title, label: { format } }
      valueAxis: {},              // objeto ou array (multi-axis): { name, position:'left'|'right', title }
      legend: { visible: true, position: 'outside' },
      tooltip: { enabled: true },
      zoomAndPan: null,           // { argumentAxis: 'none'|'pan'|'zoom'|'both', valueAxis: '...' }
      title: null,
      height: null,
      onPointClick: null,
      ...opts,
    };

    if (typeof window.Chart === 'undefined') {
      this.el.innerHTML = `<div class="apx-chart-error">⚠ Chart.js chưa được include. Thêm
        &lt;script src="https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.4/chart.umd.min.js"&gt;&lt;/script&gt;
        trước khi dùng ApexChart.</div>`;
      return;
    }

    this._build();
  }

  _resolveSeriesDef(s) {
    const common = this.opts.commonSeriesSettings || {};
    return {
      argumentField: s.argumentField || common.argumentField || 'arg',
      valueField:    s.valueField,
      name:          s.name || s.valueField,
      type:          s.type || common.type || 'line',
      color:         s.color || null,
      axis:          s.axis || null,   // tên value axis (khớp valueAxis[].name) cho trục phụ
    };
  }

  _valueAxes() {
    const va = this.opts.valueAxis;
    if (Array.isArray(va) && va.length) return va;
    if (va && typeof va === 'object') return [{ name: 'primary', ...va }];
    return [{ name: 'primary' }];
  }

  _build() {
    this.el.innerHTML = '';
    if (this.opts.title) {
      const t = document.createElement('div');
      t.className = 'apx-chart-title';
      t.textContent = typeof this.opts.title === 'string' ? this.opts.title : this.opts.title.text;
      this.el.appendChild(t);
    }
    this._canvas = document.createElement('canvas');
    if (this.opts.height) this._canvas.style.height = this.opts.height + 'px';
    this.el.appendChild(this._canvas);

    const seriesDefs = (this.opts.series.length ? this.opts.series : [{}]).map(s => this._resolveSeriesDef(s));
    const argField = seriesDefs[0].argumentField;
    const labels = this.opts.dataSource.map(row => row[argField]);
    this._labels = labels; // dùng bởi _buildArgumentScale() để format nhãn trục X
    const valueAxes = this._valueAxes();

    const datasets = seriesDefs.map((s, i) => {
      const cfg = CHART_TYPE_MAP[s.type] || CHART_TYPE_MAP.line;
      const color = s.color || PALETTE[i % PALETTE.length];
      const axisIdx = s.axis ? valueAxes.findIndex(a => a.name === s.axis) : 0;
      return {
        type: cfg.type,
        label: s.name,
        data: this.opts.dataSource.map(row => row[s.valueField]),
        borderColor: color,
        backgroundColor: cfg.fill ? color + '33' : color,
        fill: cfg.fill,
        tension: cfg.tension,
        stack: cfg.stack,
        yAxisID: `y${axisIdx >= 0 ? axisIdx : 0}`,
        pointRadius: cfg.type === 'scatter' ? 4 : 2,
      };
    });

    const scales = { x: this._buildArgumentScale() };
    valueAxes.forEach((ax, i) => {
      scales[`y${i}`] = this._buildValueScale(ax, i);
    });

    const pluginsCfg = {
      legend: { display: !!(this.opts.legend?.visible ?? true), position: this._legendPos() },
      tooltip: { enabled: this.opts.tooltip?.enabled !== false },
    };
    if (this.opts.zoomAndPan) {
      const zp = this.opts.zoomAndPan;
      const enabledOnArg = zp.argumentAxis && zp.argumentAxis !== 'none';
      const enabledOnVal = zp.valueAxis && zp.valueAxis !== 'none';
      pluginsCfg.zoom = {
        pan:  { enabled: enabledOnArg || enabledOnVal, mode: enabledOnArg && enabledOnVal ? 'xy' : enabledOnArg ? 'x' : 'y' },
        zoom: {
          wheel: { enabled: enabledOnArg || enabledOnVal },
          pinch: { enabled: enabledOnArg || enabledOnVal },
          mode: enabledOnArg && enabledOnVal ? 'xy' : enabledOnArg ? 'x' : 'y',
        },
      };
      // Nếu chartjs-plugin-zoom chưa được include, Chart.js im lặng bỏ qua
      // option 'zoom' không xác định — không throw lỗi, chỉ đơn giản
      // không có tính năng zoom (fail gracefully).
    }

    this._chart = new window.Chart(this._canvas, {
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales,
        plugins: pluginsCfg,
        onClick: this.opts.onPointClick ? (evt, elements) => {
          if (!elements.length) return;
          const el0 = elements[0];
          const row = this.opts.dataSource[el0.index];
          this.opts.onPointClick({ target: { argument: row?.[argField], value: row?.[seriesDefs[el0.datasetIndex]?.valueField] }, row, component: this });
        } : undefined,
      },
    });
  }

  _legendPos() {
    const p = this.opts.legend?.position;
    if (p === 'outside' || !p) return 'top';
    return p; // 'top' | 'bottom' | 'left' | 'right'
  }

  _buildArgumentScale() {
    const ax = this.opts.argumentAxis || {};
    const fmt = ax.label?.format;
    return {
      title: { display: !!ax.title, text: ax.title?.text || ax.title || '' },
      ticks: fmt ? {
        // Chart.js truyền index của tick — dùng index để tra lại nhãn gốc
        // đã lưu ở this._labels (KHÔNG dùng this.el._labelsCache — biến đó
        // không tồn tại, đây chính là bug cũ khiến format luôn ra undefined).
        callback: (value, index) => this._fmt(this._labels?.[index], fmt),
      } : undefined,
    };
  }

  _buildValueScale(ax, index) {
    return {
      position: ax.position || (index === 0 ? 'left' : 'right'),
      title: { display: !!ax.title, text: (typeof ax.title === 'string' ? ax.title : ax.title?.text) || ax.name || '' },
      grid: { drawOnChartArea: index === 0 },
    };
  }

  _fmt(rawLabel, format) {
    if (rawLabel === undefined || rawLabel === null) return rawLabel;
    const d = new Date(rawLabel);
    // Chỉ format như ngày nếu rawLabel thực sự parse được thành ngày hợp lệ
    // (argumentField có thể là category/string thường — không ép format
    // trong trường hợp đó, trả nguyên giá trị).
    return isNaN(d) ? rawLabel : TypeSystem.formatDate(d, format);
  }

  // ── Public API (đặt tên gần giống instance method của dxChart) ──
  option(name, value) {
    if (arguments.length === 1) return this.opts[name];
    this.opts[name] = value;
    if (name === 'dataSource') this._updateData(value);
    else if (name === 'series' || name === 'commonSeriesSettings' || name === 'valueAxis' || name === 'argumentAxis') {
      // Đổi cấu trúc (số lượng series, trục...) thì bắt buộc phải rebuild lại
      // toàn bộ — không có cách nào "update" nhẹ cho việc này.
      this._rebuild();
    }
    return this;
  }

  /**
   * Cập nhật dữ liệu tại chỗ (KHÔNG destroy canvas) để Chart.js tự animate
   * transition mượt, tránh nhấp nháy. Chỉ ghi đè labels + data của từng
   * dataset rồi gọi chart.update() — đây là cách Chart.js khuyến nghị để
   * cập nhật dữ liệu định kỳ (xem https://www.chartjs.org/docs/latest/developers/updates.html).
   *
   * Nếu chart chưa tồn tại (chưa build lần nào, hoặc Chart.js chưa include)
   * thì fallback về build đầy đủ.
   */
  _updateData(newDataSource) {
    if (!this._chart) { this._build(); return; }

    const seriesDefs = (this.opts.series.length ? this.opts.series : [{}]).map(s => this._resolveSeriesDef(s));
    const argField = seriesDefs[0].argumentField;
    const labels = newDataSource.map(row => row[argField]);
    this._labels = labels;

    // Nếu số lượng series thay đổi so với lúc build (ví dụ series được thêm/bớt
    // động qua dataSource khác cấu trúc) thì không thể update an toàn — rebuild.
    if (this._chart.data.datasets.length !== seriesDefs.length) {
      this._rebuild();
      return;
    }

    this._chart.data.labels = labels;
    seriesDefs.forEach((s, i) => {
      this._chart.data.datasets[i].data = newDataSource.map(row => row[s.valueField]);
    });

    this._chart.update();
  }

  _rebuild() {
    this._chart?.destroy();
    this._build();
  }

  /** Truy cập trực tiếp instance Chart.js gốc — dùng khi cần API nâng cao mà ApexChart chưa bọc */
  getChartInstance() { return this._chart; }

  render() { this._rebuild(); return this; }
  refresh() { this._rebuild(); return this; }
  resetZoom() { this._chart?.resetZoom?.(); return this; }
  exportTo() { console.warn('ApexChart.exportTo: dùng Chart.js API gốc — getChartInstance().toBase64Image()'); }
  destroy() { this._chart?.destroy(); this.el.innerHTML = ''; }
}

// ── ApexGauge.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ApexGauge.js
 */
/**
 * ApexGrid v2.0 — ApexGauge.js
 * CircularGauge, LinearGauge, BarGauge — thay dxCircularGauge/dxLinearGauge/
 * dxBarGauge.
 *
 * LƯU Ý VỀ QUYẾT ĐỊNH KỸ THUẬT: roadmap gốc đề xuất "wrap thư viện có sẵn
 * (ví dụ gauge.js) thay vì tự vẽ SVG". Môi trường viết code này KHÔNG có
 * mạng để cài/kiểm chứng API thực tế của 1 thư viện gauge cụ thể, và cũng
 * không có trình duyệt thật để test hình vẽ ra đúng hay không — wrap một
 * thư viện mà không kiểm chứng được có rủi ro cao hơn là tự vẽ SVG bằng
 * công thức hình học đơn giản (arc/needle chỉ là lượng giác cơ bản, có thể
 * suy luận và kiểm tra đúng-sai một cách tường minh). Vì vậy 3 gauge này
 * được viết thuần SVG, KHÔNG phụ thuộc thư viện ngoài — khác với ApexChart/
 * ApexMap (được wrap Chart.js/Leaflet vì đó là những API rất ổn định, phổ
 * biến, đã có nhiều năm kinh nghiệm huấn luyện, rủi ro sai lệch thấp hơn
 * nhiều). Nếu bạn vẫn muốn dùng gauge.js hoặc thư viện khác, có thể thay
 * thế nội dung `_render()` của từng class mà không đổi API public.
 *
 * DevExpress → Apex:
 *   $(sel).dxCircularGauge(opts)   → new CircularGauge(sel, opts)
 *   $(sel).dxLinearGauge(opts)     → new LinearGauge(sel, opts)
 *   $(sel).dxBarGauge(opts)        → new BarGauge(sel, opts)
 *   opts.scale.startValue/endValue → opts.min / opts.max
 *   opts.rangeContainer.ranges     → opts.ranges: [{ from, to, color }]
 *   opts.value                     → giữ nguyên
 */

var esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  return el;
}

function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

// ══════════════════════════════════════════════════════════════
// CIRCULAR GAUGE — cung 270°, bắt đầu ở góc dưới-trái (135°), quét
// theo chiều kim đồng hồ đến góc dưới-phải (405° = 45°).
// ══════════════════════════════════════════════════════════════
var CG_START_DEG = 135;
var CG_SWEEP_DEG = 270;

function cgPoint(cx, cy, r, deg) {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function cgArcPath(cx, cy, r, fromDeg, toDeg) {
  const p1 = cgPoint(cx, cy, r, fromDeg);
  const p2 = cgPoint(cx, cy, r, toDeg);
  const largeArc = (toDeg - fromDeg) % 360 > 180 ? 1 : 0;
  return `M ${p1.x} ${p1.y} A ${r} ${r} 0 ${largeArc} 1 ${p2.x} ${p2.y}`;
}

class CircularGauge {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      value: 0,
      min: 0,
      max: 100,
      size: 220,
      title: null,
      subtitle: null,
      unit: '',
      ranges: [],           // [{ from, to, color }]
      tickInterval: null,   // mặc định tự chia 4 khoảng
      trackColor: '#e2e8f0',
      needleColor: '#1e293b',
      valueColor: '#0f172a',
      decimals: 0,
      onValueChanged: null,
      ...opts,
    };
    this._value = clamp(this.opts.value, this.opts.min, this.opts.max);
    this._render();
  }

  _valueToDeg(v) {
    const f = (v - this.opts.min) / (this.opts.max - this.opts.min || 1);
    return CG_START_DEG + clamp(f, 0, 1) * CG_SWEEP_DEG;
  }

  _render() {
    const { size, min, max, ranges, title, subtitle, unit, decimals } = this.opts;
    const cx = size / 2, cy = size / 2 + size * 0.06;
    const r = size * 0.38;
    const trackW = size * 0.07;

    this.el.innerHTML = '';
    if (title) {
      const t = document.createElement('div');
      t.className = 'apx-gauge-title';
      t.textContent = title;
      this.el.appendChild(t);
    }

    const svg = svgEl('svg', { width: size, height: size * 0.86, viewBox: `0 0 ${size} ${size * 0.86}` });

    svg.appendChild(svgEl('path', {
      d: cgArcPath(cx, cy, r, CG_START_DEG, CG_START_DEG + CG_SWEEP_DEG),
      fill: 'none', stroke: this.opts.trackColor, 'stroke-width': trackW, 'stroke-linecap': 'round',
    }));

    ranges.forEach(rg => {
      const fromDeg = this._valueToDeg(rg.from);
      const toDeg   = this._valueToDeg(rg.to);
      svg.appendChild(svgEl('path', {
        d: cgArcPath(cx, cy, r, fromDeg, toDeg),
        fill: 'none', stroke: rg.color, 'stroke-width': trackW * 0.55, 'stroke-linecap': 'butt',
      }));
    });

    const tickInterval = this.opts.tickInterval || (max - min) / 4;
    for (let v = min; v <= max + 1e-9; v += tickInterval) {
      const deg = this._valueToDeg(v);
      const pOuter = cgPoint(cx, cy, r + trackW * 0.9, deg);
      const label = svgEl('text', {
        x: pOuter.x, y: pOuter.y, 'font-size': size * 0.045, fill: '#94a3b8',
        'text-anchor': 'middle', 'dominant-baseline': 'middle',
      });
      label.textContent = Math.round(v);
      svg.appendChild(label);
    }

    const valDeg = this._valueToDeg(this._value);
    const needleTip = cgPoint(cx, cy, r - trackW * 0.3, valDeg);
    this._needle = svgEl('line', {
      x1: cx, y1: cy, x2: needleTip.x, y2: needleTip.y,
      stroke: this.opts.needleColor, 'stroke-width': size * 0.014, 'stroke-linecap': 'round',
    });
    svg.appendChild(this._needle);
    svg.appendChild(svgEl('circle', { cx, cy, r: size * 0.03, fill: this.opts.needleColor }));

    this.el.appendChild(svg);

    const valBox = document.createElement('div');
    valBox.className = 'apx-gauge-value';
    valBox.style.color = this.opts.valueColor;
    valBox.textContent = `${this._value.toFixed(decimals)}${unit}`;
    this.el.appendChild(valBox);
    if (subtitle) {
      const sub = document.createElement('div');
      sub.className = 'apx-gauge-subtitle';
      sub.textContent = subtitle;
      this.el.appendChild(sub);
    }
  }

  getValue() { return this._value; }
  setValue(v, silent = false) {
    this._value = clamp(v, this.opts.min, this.opts.max);
    this._render();
    if (!silent) this.opts.onValueChanged?.({ value: this._value, component: this });
  }
  option(name, value) {
    if (arguments.length === 1) return this.opts[name];
    this.opts[name] = value;
    if (name === 'value') { this.setValue(value); return this; }
    this._render();
    return this;
  }
  destroy() { this.el.innerHTML = ''; }
}

// ══════════════════════════════════════════════════════════════
// LINEAR GAUGE — thanh ngang, dải màu theo range + con trỏ tại value
// ══════════════════════════════════════════════════════════════
class LinearGauge {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      value: 0,
      min: 0,
      max: 100,
      width: 320,
      height: 70,
      title: null,
      unit: '',
      ranges: [],
      trackColor: '#e2e8f0',
      pointerColor: '#1e293b',
      decimals: 0,
      showMinMaxLabels: true,
      onValueChanged: null,
      ...opts,
    };
    this._value = clamp(this.opts.value, this.opts.min, this.opts.max);
    this._render();
  }

  _pct(v) {
    const { min, max } = this.opts;
    return clamp((v - min) / (max - min || 1), 0, 1) * 100;
  }

  _render() {
    const { width, title, unit, decimals, min, max, showMinMaxLabels, ranges } = this.opts;
    this.el.innerHTML = '';
    this.el.style.width = width + 'px';

    if (title) {
      const t = document.createElement('div');
      t.className = 'apx-gauge-title';
      t.textContent = title;
      this.el.appendChild(t);
    }

    const valRow = document.createElement('div');
    valRow.className = 'apx-lg-value-row';
    valRow.innerHTML = `<span class="apx-lg-value">${this._value.toFixed(decimals)}${esc(unit)}</span>`;
    this.el.appendChild(valRow);

    const track = document.createElement('div');
    track.className = 'apx-lg-track';
    track.style.background = this.opts.trackColor;

    ranges.forEach(rg => {
      const band = document.createElement('div');
      band.className = 'apx-lg-band';
      band.style.left = this._pct(rg.from) + '%';
      band.style.width = (this._pct(rg.to) - this._pct(rg.from)) + '%';
      band.style.background = rg.color;
      track.appendChild(band);
    });

    const pointer = document.createElement('div');
    pointer.className = 'apx-lg-pointer';
    pointer.style.left = this._pct(this._value) + '%';
    pointer.style.background = this.opts.pointerColor;
    track.appendChild(pointer);
    this._pointer = pointer;

    this.el.appendChild(track);

    if (showMinMaxLabels) {
      const labels = document.createElement('div');
      labels.className = 'apx-lg-minmax';
      labels.innerHTML = `<span>${min}</span><span>${max}</span>`;
      this.el.appendChild(labels);
    }
  }

  getValue() { return this._value; }
  setValue(v, silent = false) {
    this._value = clamp(v, this.opts.min, this.opts.max);
    this._render();
    if (!silent) this.opts.onValueChanged?.({ value: this._value, component: this });
  }
  option(name, value) {
    if (arguments.length === 1) return this.opts[name];
    this.opts[name] = value;
    if (name === 'value') { this.setValue(value); return this; }
    this._render();
    return this;
  }
  destroy() { this.el.innerHTML = ''; }
}

// ══════════════════════════════════════════════════════════════
// BAR GAUGE — so sánh nhiều giá trị trên cùng 1 thang đo. DevExpress
// mặc định vẽ dxBarGauge dạng vòng cung đồng tâm; ở đây chọn dạng
// thanh ngang xếp chồng (đơn giản hơn, dễ suy luận đúng hình học,
// vẫn thể hiện đúng bản chất "so sánh nhiều giá trị / 1 thang đo").
// ══════════════════════════════════════════════════════════════
class BarGauge {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      values: [],       // number[]
      labels: [],       // string[] cùng độ dài values (tuỳ chọn)
      min: 0,
      max: 100,
      width: 320,
      barHeight: 14,
      gap: 8,
      colors: ['#2563eb','#7c3aed','#db2777','#16a34a','#d97706'],
      title: null,
      decimals: 0,
      ...opts,
    };
    this._values = [...this.opts.values];
    this._render();
  }

  _pct(v) {
    const { min, max } = this.opts;
    return clamp((v - min) / (max - min || 1), 0, 1) * 100;
  }

  _render() {
    const { width, title, colors, barHeight, gap, labels, decimals } = this.opts;
    this.el.innerHTML = '';
    this.el.style.width = width + 'px';

    if (title) {
      const t = document.createElement('div');
      t.className = 'apx-gauge-title';
      t.textContent = title;
      this.el.appendChild(t);
    }

    const wrap = document.createElement('div');
    wrap.className = 'apx-bg-wrap';
    wrap.style.gap = gap + 'px';

    this._values.forEach((v, i) => {
      const row = document.createElement('div');
      row.className = 'apx-bg-row';

      if (labels[i]) {
        const lbl = document.createElement('div');
        lbl.className = 'apx-bg-label';
        lbl.textContent = labels[i];
        row.appendChild(lbl);
      }

      const track = document.createElement('div');
      track.className = 'apx-bg-track';
      track.style.height = barHeight + 'px';
      const fill = document.createElement('div');
      fill.className = 'apx-bg-fill';
      fill.style.width = this._pct(v) + '%';
      fill.style.background = colors[i % colors.length];
      track.appendChild(fill);
      row.appendChild(track);

      const valLbl = document.createElement('div');
      valLbl.className = 'apx-bg-value';
      valLbl.textContent = v.toFixed(decimals);
      row.appendChild(valLbl);

      wrap.appendChild(row);
    });

    this.el.appendChild(wrap);
  }

  getValues() { return [...this._values]; }
  setValues(values) { this._values = [...values]; this._render(); }
  option(name, value) {
    if (arguments.length === 1) return this.opts[name];
    this.opts[name] = value;
    if (name === 'values') { this.setValues(value); return this; }
    this._render();
    return this;
  }
  destroy() { this.el.innerHTML = ''; }
}

// ── ApexMap.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ApexMap.js
 */
/**
 * ApexGrid v2.0 — ApexMap.js
 * Thay dxMap (bản đồ có marker). Wrap Leaflet — API ổn định, phổ biến
 * nhiều năm, phù hợp để wrap tin cậy hơn tự viết render bản đồ từ đầu.
 *
 * BẮT BUỘC include Leaflet trước khi dùng class này:
 *   <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css">
 *   <script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js"></script>
 *
 * 2 chế độ:
 *   mode: 'geo'       — bản đồ thế giới thật (mặc định, dùng OpenStreetMap tile)
 *   mode: 'floorplan' — bản đồ mặt bằng nhà máy (ảnh tĩnh + toạ độ pixel x/y),
 *                        dùng cho SCADA hiển thị vị trí AGV/máy trên sơ đồ
 *                        nhà xưởng — đây là use-case thực tế phổ biến hơn
 *                        bản đồ địa lý thật trong app công nghiệp.
 *
 * KHÔNG che phủ dxVectorMap dạng choropleth (tô màu vùng theo GeoJSON) —
 * cần bộ dữ liệu ranh giới vùng riêng, ngoài phạm vi Tier 3 này. Phần lớn
 * nhu cầu SCADA thực tế là "chấm marker lên sơ đồ", nên ưu tiên che phủ
 * đúng phần đó trước.
 *
 * Usage — bản đồ thật:
 *   new ApexMap('#map1', {
 *     center: [21.0285, 105.8542], zoom: 13,
 *     markers: [{ lat: 21.03, lng: 105.85, label: 'Kho A', color: 'green' }],
 *     onMarkerClick: (marker) => console.log(marker),
 *   });
 *
 * Usage — sơ đồ nhà máy (ảnh tĩnh):
 *   new ApexMap('#map2', {
 *     mode: 'floorplan',
 *     imageUrl: '/floorplan.png', imageWidth: 1200, imageHeight: 800,
 *     markers: [{ x: 300, y: 150, label: 'AGV01', color: '#16a34a' }],
 *   });
 *
 * DevExpress → Apex:
 *   $(sel).dxMap(opts)                    → new ApexMap(sel, opts)
 *   opts.center / opts.zoom / opts.markers → giữ gần như nguyên tên
 *   marker.location: [lat,lng]             → marker.lat/marker.lng (geo) hoặc marker.x/marker.y (floorplan)
 */

class ApexMap {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      mode: 'geo',                 // 'geo' | 'floorplan'
      center: [21.0285, 105.8542],
      zoom: 13,
      tileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      tileAttribution: '&copy; OpenStreetMap contributors',
      imageUrl: null,              // bắt buộc nếu mode:'floorplan'
      imageWidth: 1000,
      imageHeight: 1000,
      markers: [],                 // geo: [{lat,lng,label,color}]  floorplan: [{x,y,label,color}]
      height: 400,
      onMarkerClick: null,
      onMapClick: null,
      ...opts,
    };
    this._markerLayers = [];

    if (typeof window.L === 'undefined') {
      this.el.innerHTML = `<div class="apx-chart-error">⚠ Leaflet chưa được include. Thêm
        &lt;link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"&gt;
        và &lt;script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js"&gt;&lt;/script&gt;
        trước khi dùng ApexMap.</div>`;
      return;
    }

    this._build();
  }

  _build() {
    this.el.innerHTML = '';
    this.el.style.height = this.opts.height + 'px';

    if (this.opts.mode === 'floorplan') {
      this._buildFloorplan();
    } else {
      this._buildGeo();
    }

    if (this.opts.onMapClick) {
      this._map.on('click', (e) => this.opts.onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng, component: this }));
    }

    this._renderMarkers();
  }

  _buildGeo() {
    this._map = window.L.map(this.el).setView(this.opts.center, this.opts.zoom);
    window.L.tileLayer(this.opts.tileUrl, { attribution: this.opts.tileAttribution, maxZoom: 19 }).addTo(this._map);
  }

  _buildFloorplan() {
    // CRS.Simple: toạ độ phẳng theo pixel ảnh, không phải lat/lng địa lý —
    // đúng bản chất "sơ đồ mặt bằng" thay vì bản đồ thế giới thật.
    this._map = window.L.map(this.el, { crs: window.L.CRS.Simple, minZoom: -3 });
    const w = this.opts.imageWidth, h = this.opts.imageHeight;
    const bounds = [[0, 0], [h, w]];
    if (this.opts.imageUrl) window.L.imageOverlay(this.opts.imageUrl, bounds).addTo(this._map);
    this._map.fitBounds(bounds);
  }

  _floorplanLatLng(x, y) {
    // Leaflet CRS.Simple dùng hệ [lat=y_lật_ngược, lng=x] — quy đổi để x/y
    // người dùng truyền vào khớp trực quan với ảnh (gốc trên-trái).
    return [this.opts.imageHeight - y, x];
  }

  _renderMarkers() {
    this._markerLayers.forEach(m => this._map.removeLayer(m));
    this._markerLayers = [];

    (this.opts.markers || []).forEach(marker => {
      const latlng = this.opts.mode === 'floorplan'
        ? this._floorplanLatLng(marker.x, marker.y)
        : [marker.lat, marker.lng];

      const icon = window.L.divIcon({
        className: 'apx-map-marker',
        html: `<div class="apx-map-marker-dot" style="background:${marker.color || '#2563eb'}"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });

      const layer = window.L.marker(latlng, { icon }).addTo(this._map);
      if (marker.label) layer.bindTooltip(marker.label, { permanent: false, direction: 'top' });
      if (this.opts.onMarkerClick) {
        layer.on('click', () => this.opts.onMarkerClick({ marker, component: this }));
      }
      this._markerLayers.push(layer);
    });
  }

  // ── Public API ───────────────────────────────────────────
  option(name, value) {
    if (arguments.length === 1) return this.opts[name];
    this.opts[name] = value;
    if (name === 'markers') { this._renderMarkers(); return this; }
    this._rebuild();
    return this;
  }
  setMarkers(markers) { this.opts.markers = markers; this._renderMarkers(); return this; }
  setCenter(center, zoom) { this._map?.setView(center, zoom ?? this.opts.zoom); return this; }
  /** Truy cập trực tiếp instance Leaflet gốc — dùng khi cần API nâng cao mà ApexMap chưa bọc */
  getMapInstance() { return this._map; }

  _rebuild() { this._map?.remove(); this._build(); }
  refresh() { this._map?.invalidateSize(); return this; }
  destroy() { this._map?.remove(); this.el.innerHTML = ''; }
}

// ── _gridUtils.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — _gridUtils.js
 */
/**
 * ApexGrid v2.0 — _gridUtils.js
 * Helper nội bộ dùng chung giữa ApexGrid.js và các module
 * ApexGrid.*.js sau khi tách (rendering/events/editing/selection/importExport).
 * Không export ra Public API của bundle.
 */

/** Escape HTML để chống XSS khi build chuỗi HTML từ dữ liệu */
var esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');

/** Escape giá trị dùng trong CSS selector (fallback khi không có CSS.escape) */
var cssEsc = s => (typeof CSS !== 'undefined' && CSS.escape)
  ? CSS.escape(String(s))
  : String(s).replace(/["\\\]\[]/g, '\\$&');

/** Sinh id duy nhất, dùng cho DOM id tạm (vd input trong editor) */
var uid = (() => { let n = 0; return () => `apxg_${++n}`; })();

/** Debounce 1 hàm theo ms */
function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

/**
 * Copy toàn bộ method từ prototype của 1 "mixin class" sang prototype đích.
 * Dùng class (thay vì object literal) để viết method tự nhiên, không cần
 * dấu phẩy giữa các method — nhưng class methods là non-enumerable nên
 * Object.assign thông thường sẽ bỏ qua, do đó cần copy thủ công bằng
 * Object.getOwnPropertyNames.
 */
function mixin(targetProto, sourceProto) {
  for (const name of Object.getOwnPropertyNames(sourceProto)) {
    if (name === 'constructor') continue;
    targetProto[name] = sourceProto[name];
  }
}

// ── ApexGrid.rendering.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ApexGrid.rendering.js
 */
/**
 * ApexGrid v2.0 — ApexGrid.rendering.js
 * Mixin: render header/body/footer, frozen-column layout, filter chips.
 * Được gắn vào ApexGrid.prototype bởi ApexGrid.js (xem mixin() trong _gridUtils.js).
 */



class ApexGridRenderingMixin {
  _buildFrozenLeftMap(frozenCols) {
    let leftPos = 0;
    const frozenLeftMap = new Map();
    frozenCols.forEach(col => {
      let width = 40;
      if (col.type === 'selection') width = 40;
      else if (col.type === 'rowNumber') width = 48;
      else if (col.type === 'action') width = 140;
      else if (col.width) width = typeof col.width === 'number' ? col.width : parseInt(col.width, 10) || 100;
      frozenLeftMap.set(col.type === 'custom' ? col.field : col.type, leftPos);
      leftPos += width;
    });
    return { frozenLeftMap, lastFrozenIndex: frozenCols.length - 1 };
  }

  // ── Headers ────────────────────────────────────────────
  _renderHeaders() {
    const headerRow = this._$thead.querySelector('[data-role="header"]');
    const filterRow = this._$thead.querySelector('[data-role="filter"]');
    let hHtml = '', fHtml = '';

    // Get frozen and normal columns
    const { frozenCols, normalCols } = this._getFrozenColumns();

    // Calculate left positions for frozen columns (using shared helper)
    const { frozenLeftMap, lastFrozenIndex } = this._buildFrozenLeftMap(frozenCols);

    // Render frozen columns first (selection, row numbers, custom freeze)
    frozenCols.forEach((col, idx) => {
      const isLastFrozen = idx === lastFrozenIndex;
      const left = frozenLeftMap.get(col.type === 'custom' ? col.field : col.type);
      const lastFrozenClass = isLastFrozen ? ' apx-th-last-frozen' : '';
      
      if (col.type === 'selection') {
        const allChecked = this._state.displayData.length > 0
          && this._state.displayData.every(r =>
              this._state.selectedKeys.has(String(this._getField(r, this.opts.keyField)))
            );
        const someChecked = !allChecked
          && this._state.displayData.some(r =>
              this._state.selectedKeys.has(String(this._getField(r, this.opts.keyField)))
            );
        hHtml += `<th class="apx-th apx-th-sel apx-th-frozen${lastFrozenClass}" style="width:40px;text-align:center;left:${left}px">
          <input type="checkbox" class="apx-sel-all"
            ${allChecked ? 'checked' : ''}
            ${someChecked ? 'data-indeterminate="true"' : ''}>
        </th>`;
        fHtml += `<th class="apx-th-filter apx-th-frozen${lastFrozenClass}" style="left:${left}px"></th>`;
      } else if (col.type === 'rowNumber') {
        hHtml += `<th class="apx-th apx-th-rn apx-th-frozen${lastFrozenClass}" style="left:${left}px"><div class="apx-th-inner">#</div></th>`;
        fHtml += `<th class="apx-th-filter apx-th-frozen${lastFrozenClass}" style="left:${left}px"></th>`;
      } else if (col.type === 'action') {
        hHtml += `<th class="apx-th apx-th-actions apx-th-frozen${lastFrozenClass}" style="width:140px;left:${left}px"><div class="apx-th-inner">Thao tác</div></th>`;
        fHtml += `<th class="apx-th-filter apx-th-frozen${lastFrozenClass}" style="left:${left}px"></th>`;
      } else {
        // Custom frozen column
        const sortEntry = this._state.sort.find(s => s.field === col.field);
        const sortIdx   = this._state.sort.findIndex(s => s.field === col.field);
        const showBadge = this._state.sort.length > 1 && sortIdx !== -1;
        const sortIcon  = col.allowSort
          ? (sortEntry
            ? `<span class="apx-sort-active ${sortEntry.dir === 'asc' ? 'apx-sort-asc' : 'apx-sort-desc'}">${sortEntry.dir === 'asc' ? '▲' : '▼'}${showBadge ? `<sup class="apx-sort-order">${sortIdx + 1}</sup>` : ''}</span>`
            : '<span class="apx-sort-idle">⇅</span>')
          : '';
        const hasFilter = !!this._state.colCheckFilters[col.field];
        const filterBtn = col.allowFilterPopup
          ? `<button class="apx-filter-icon-btn${hasFilter ? ' apx-filter-active' : ''}"
               data-action="open-filter" data-field="${esc(col.field)}" title="Lọc: ${esc(col.caption)}">▾</button>`
          : '';
        const wStyle = col.width ? `width:${typeof col.width === 'number' ? col.width + 'px' : col.width}` : '';
        hHtml += `<th class="apx-th apx-th-frozen${lastFrozenClass}${col.allowSort ? ' apx-sortable' : ''}"
          data-field="${esc(col.field)}" style="${wStyle};left:${left}px"${col.allowSort ? ` title="Click để sắp xếp — giữ Shift để sắp xếp nhiều cột"` : ''}>
          <div class="apx-th-inner">
            <span class="apx-th-label">${esc(col.caption)}</span>
            ${sortIcon}${filterBtn}
          </div>
          ${this.opts.allowColumnResize ? `<div class="apx-col-resizer" data-field="${esc(col.field)}"></div>` : ''}
        </th>`;
        fHtml += col.allowFilter
          ? `<th class="apx-th-filter apx-th-frozen${lastFrozenClass}" style="left:${left}px">
              <input class="apx-col-filter" type="text" data-field="${esc(col.field)}"
                placeholder="${this.opts.lang.filterPlaceholder}"
                value="${esc(this._state.colFilters[col.field] || '')}">
            </th>`
          : `<th class="apx-th-filter apx-th-frozen${lastFrozenClass}" style="left:${left}px"></th>`;
      }
    });

    // Render normal columns
    normalCols.forEach(col => {
      const sortEntry = this._state.sort.find(s => s.field === col.field);
      const sortIdx   = this._state.sort.findIndex(s => s.field === col.field);
      const showBadge = this._state.sort.length > 1 && sortIdx !== -1;
      const sortIcon  = col.allowSort
        ? (sortEntry
          ? `<span class="apx-sort-active ${sortEntry.dir === 'asc' ? 'apx-sort-asc' : 'apx-sort-desc'}">${sortEntry.dir === 'asc' ? '▲' : '▼'}${showBadge ? `<sup class="apx-sort-order">${sortIdx + 1}</sup>` : ''}</span>`
          : '<span class="apx-sort-idle">⇅</span>')
        : '';

      const hasFilter = !!this._state.colCheckFilters[col.field];
      const filterBtn = col.allowFilterPopup
        ? `<button class="apx-filter-icon-btn${hasFilter ? ' apx-filter-active' : ''}"
             data-action="open-filter" data-field="${esc(col.field)}" title="Lọc: ${esc(col.caption)}">▾</button>`
        : '';

      const wStyle = col.width ? `width:${typeof col.width === 'number' ? col.width + 'px' : col.width}` : '';

      hHtml += `<th class="apx-th${col.allowSort ? ' apx-sortable' : ''}"
        data-field="${esc(col.field)}" style="${wStyle}"${col.allowSort ? ` title="Click để sắp xếp — giữ Shift để sắp xếp nhiều cột"` : ''}>
        <div class="apx-th-inner">
          <span class="apx-th-label">${esc(col.caption)}</span>
          ${sortIcon}${filterBtn}
        </div>
        ${this.opts.allowColumnResize ? `<div class="apx-col-resizer" data-field="${esc(col.field)}"></div>` : ''}
      </th>`;

      fHtml += col.allowFilter
        ? `<th class="apx-th-filter">
            <input class="apx-col-filter" type="text" data-field="${esc(col.field)}"
              placeholder="${this.opts.lang.filterPlaceholder}"
              value="${esc(this._state.colFilters[col.field] || '')}">
          </th>`
        : `<th class="apx-th-filter"></th>`;
    });

    // Render action column at the end if not frozen
    if (this.opts.allowEditing || this.opts.allowDeleting) {
      const actionIsFrozen = frozenCols.some(c => c.type === 'action');
      if (!actionIsFrozen) {
        hHtml += `<th class="apx-th apx-th-actions"><div class="apx-th-inner">Thao tác</div></th>`;
        fHtml += `<th class="apx-th-filter"></th>`;
      }
    }

    headerRow.innerHTML = hHtml;
    if (filterRow) filterRow.innerHTML = fHtml;

    // Column resize
    if (this.opts.allowColumnResize) this._bindColResize();

    // Sync frozen column positions from actual DOM after render
    this._syncFrozenPositions();
  }

  // ── Sync Frozen Positions from DOM ─────────────────────
  // Uses getBoundingClientRect() for sub-pixel accurate positions at any
  // zoom level. offsetLeft returns integer pixels (rounded), which creates
  // visible white gaps between sticky columns when zoom != 100%.
  // We compute each column's left relative to the scroll container so that
  // the CSS `left` value exactly matches where the browser places the cell.
  _syncFrozenPositions() {
    requestAnimationFrame(() => {
      const headerRow = this._$thead?.querySelector('.apx-header-row');
      if (!headerRow) return;

      const frozenThs = headerRow.querySelectorAll('.apx-th-frozen');
      if (!frozenThs.length) return;

      // Use the scroll container as our reference origin.
      // getBoundingClientRect gives viewport-relative coords; subtracting
      // the container's left gives scroll-container-relative coords — which
      // is exactly what `position:sticky; left:Xpx` needs.
      // Accumulate exact float widths left-to-right so each column's `left`
      // is the sum of all previous columns' rendered widths (no rounding).
      let accLeft = 0;
      const leftValues = [];

      frozenThs.forEach(th => {
        // Reset to auto so getBoundingClientRect reflects natural layout width
        th.style.left = accLeft + 'px';
        const rect = th.getBoundingClientRect();
        leftValues.push(accLeft);
        accLeft += rect.width; // float width — no rounding loss
      });

      // Apply precise left to header frozen cells
      frozenThs.forEach((th, i) => {
        th.style.left = leftValues[i] + 'px';
      });

      // Apply to filter row (same column order)
      const filterRow = this._$thead.querySelector('.apx-filter-row');
      if (filterRow) {
        filterRow.querySelectorAll('.apx-th-frozen').forEach((td, i) => {
          if (i < leftValues.length) td.style.left = leftValues[i] + 'px';
        });
      }

      // Apply to all body rows
      this._$tbody.querySelectorAll('.apx-row').forEach(row => {
        row.querySelectorAll('.apx-td-frozen').forEach((td, i) => {
          if (i < leftValues.length) td.style.left = leftValues[i] + 'px';
        });
      });
    });
  }

  // ── Get Frozen Columns ─────────────────────────────────
  _getFrozenColumns() {
    const frozenCols = [];
    const normalCols = [];

    // 1. Selection column (if enabled and freezeSelection is true) - FIRST
    if (this.opts.allowSelection && this.opts.freezeSelection !== false) {
      frozenCols.push({ type: 'selection' });
    }

    // 2. Row number column (if enabled and freezeRowNumbers is true) - SECOND
    if (this.opts.showRowNumbers && this.opts.freezeRowNumbers !== false) {
      frozenCols.push({ type: 'rowNumber' });
    }

    // 3. Action column (if enabled and freezeActions is true) - THIRD (right after row number)
    if ((this.opts.allowEditing || this.opts.allowDeleting) && this.opts.freezeActions !== false) {
      frozenCols.push({ type: 'action' });
    }

    // 4. Custom columns with freeze: true - AFTER action column
    this._cols.forEach(col => {
      if (col.freeze) {
        frozenCols.push({ ...col, type: 'custom' });
      } else {
        normalCols.push(col);
      }
    });

    return { frozenCols, normalCols };
  }

  // ── Filter Chips ───────────────────────────────────────
  _renderFilterChips() {
    this._$chips.innerHTML = '';
    Object.entries(this._state.colCheckFilters).forEach(([field, valueSet]) => {
      const col = this._cols.find(c => c.field === field);
      if (!col) return;
      const count   = valueSet.size;
      const preview = [...valueSet].slice(0, 2).map(k => {
        if (k === '__null__') return '(Trống)';
        if (col.lookup?._resolved) return DataSource.getLookupDisplay(k, col.lookup);
        return k;
      }).join(', ') + (count > 2 ? ` +${count - 2}` : '');

      const chip = document.createElement('div');
      chip.className = 'apx-chip';
      chip.innerHTML = `
        <span class="apx-chip-label"><strong>${esc(col.caption)}</strong>: ${esc(preview)}</span>
        <button class="apx-chip-remove" data-field="${esc(field)}">×</button>`;
      this._$chips.appendChild(chip);
    });

    this._$chips.querySelectorAll('.apx-chip-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        delete this._state.colCheckFilters[btn.dataset.field];
        this._state.page = 1;
        this._requery();
        this._renderHeaders();
        this._renderFilterChips();
      });
    });
  }

  // ── Body ───────────────────────────────────────────────
  _renderBody() {
    const s = this._state;
    const tbody = this._$tbody;

    if (this._isVirtual() && s.displayData.length) return this._renderBodyVirtual();

    if (!s.displayData.length && !s.newRowBuffer) {
      tbody.innerHTML = `<tr class="apx-empty-row">
        <td colspan="${this._cols.length + 3}" class="apx-empty-cell">
          <div class="apx-empty-state">📭 ${this.opts.lang.noData}</div>
        </td>
      </tr>`;
      return;
    }

    let html = '';
    if (s.newRowBuffer) html += this._rowEditing(s.newRowBuffer, null, true);

    s.displayData.forEach((row, idx) => {
      const key       = this._getField(row, this.opts.keyField);
      const isEditing = s.editingKey !== null && String(s.editingKey) === String(key);
      const alt       = this.opts.rowAlternate && idx % 2 !== 0 ? ' apx-row-alt' : '';
      html += isEditing
        ? this._rowEditing(s.editBuffer, key, false)
        : this._rowData(row, key, idx, alt);
    });

    tbody.innerHTML = html;

    // _rowData()/_rowEditing() tính `left` cho các cột đóng băng (checkbox,
    // số thứ tự, thao tác...) bằng width GIẢ ĐỊNH cứng trong
    // _buildFrozenLeftMap() (vd action=140px), không phải width thật đã
    // render. Ở lần render đầu tiên, _renderHeaders() chạy sau đó tự gọi
    // _syncFrozenPositions() để đo width thật và sửa lại — nhưng các lần
    // sau (refresh(), phân trang, sau khi save/xóa dòng...) chỉ có
    // _renderBody() chạy, không có bước sửa này, khiến body dùng lại width
    // giả định trong khi header vẫn giữ giá trị đã đo đúng từ trước —
    // lệch nhau, cột thao tác bị đẩy lệch phải và đè lên cột kế bên trên
    // màn hình hẹp (nơi width thật < width giả định). Gọi lại ở đây để mọi
    // lần render body đều đồng bộ theo width thật, không riêng lần đầu.
    this._syncFrozenPositions();
  }

  // Resolve opts.rowClassName(row, key, idx) into a leading-space class string, or ''
  _getRowClassName(row, key, idx) {
    if (typeof this.opts.rowClassName !== 'function') return '';
    try {
      const cls = this.opts.rowClassName(row, key, idx);
      return cls ? ' ' + esc(String(cls)) : '';
    } catch (err) {
      return '';
    }
  }

  // Resolve opts.rowStyle(row, key, idx) — accepts a CSS string or a style
  // object ({ backgroundColor: '#e6ffed' } -> "background-color:#e6ffed;").
  // Returns { attr, bg }: `attr` is a ready-to-use ` style="..."` string (or
  // ''), and `bg` is the extracted background color value (if any), used to
  // force the same color onto frozen cells that would otherwise stay white.
  _getRowStyleInfo(row, key, idx) {
    if (typeof this.opts.rowStyle !== 'function') return { attr: '', bg: null };
    let val;
    try {
      val = this.opts.rowStyle(row, key, idx);
    } catch (err) {
      return { attr: '', bg: null };
    }
    if (!val) return { attr: '', bg: null };

    let css = '';
    let bg = null;
    if (typeof val === 'string') {
      css = val;
      const m = /(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i.exec(val);
      if (m) bg = m[1].trim();
    } else if (typeof val === 'object') {
      css = Object.entries(val)
        .filter(([, v]) => v !== null && v !== undefined && v !== '')
        .map(([k, v]) => `${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}:${v}`)
        .join(';');
      bg = val.backgroundColor || val.background || null;
    }
    return { attr: css ? ` style="${esc(css)}"` : '', bg };
  }

  _rowData(row, key, idx, altClass) {
    let cells = '';

    // Get frozen and normal columns
    const { frozenCols, normalCols } = this._getFrozenColumns();

    // Calculate left positions for frozen columns (using shared helper)
    const { frozenLeftMap, lastFrozenIndex } = this._buildFrozenLeftMap(frozenCols);

    // Calculate actual row number (1-based index across all pages)
    const rowNumber = (this._state.page - 1) * this._state.pageSize + idx + 1;

    // Conditional row formatting: rowClassName + rowStyle (both optional).
    // rowStyle accepts a CSS string OR a style object; either is escaped and
    // safe against a throwing callback (falls back to no styling on error).
    const extraRowClass = this._getRowClassName(row, key, idx);
    const { attr: rowStyleAttr, bg: rowBg } = this._getRowStyleInfo(row, key, idx);

    // Frozen columns (selection/row-number/action/custom-frozen) paint their
    // own opaque background with `!important` in theme.css so their sticky
    // positioning stays readable while scrolling. That background sits on
    // top of the <tr>'s background, so a plain rowStyle color would only be
    // visible on the non-frozen columns. When rowStyle resolves a background
    // color, we re-apply it to each frozen <td> as `!important` inline style
    // (the only thing that can outrank an `!important` stylesheet rule) so
    // the conditional color shows across the whole row, not just part of it.
    const frozenBgAttr = rowBg ? `background:${rowBg} !important;` : '';

    // Render frozen cells first
    frozenCols.forEach((col, frozenIdx) => {
      const isLastFrozen = frozenIdx === lastFrozenIndex;
      const left = frozenLeftMap.get(col.type === 'custom' ? col.field : col.type);
      const lastFrozenClass = isLastFrozen ? ' apx-td-last-frozen' : '';
      
      if (col.type === 'selection') {
        const isSelected = this._state.selectedKeys.has(String(key));
        cells += `<td class="apx-td apx-td-sel apx-td-frozen${lastFrozenClass}" style="text-align:center;width:40px;left:${left}px;${frozenBgAttr}">
          <input type="checkbox" class="apx-sel-row" data-key="${esc(String(key))}"
            ${isSelected ? 'checked' : ''}>
        </td>`;
      } else if (col.type === 'rowNumber') {
        cells += `<td class="apx-td apx-td-rn apx-td-frozen${lastFrozenClass}" style="left:${left}px;${frozenBgAttr}">${rowNumber}</td>`;
      } else if (col.type === 'action') {
        cells += `<td class="apx-td apx-td-actions apx-td-frozen${lastFrozenClass}" style="width:140px;left:${left}px;${frozenBgAttr}">
          ${this.opts.allowEditing  ? `<button class="apx-act-btn apx-act-edit"   data-action="edit"   data-key="${esc(String(key))}">✏ ${this.opts.lang.edit}</button>` : ''}
          ${this.opts.allowDeleting ? `<button class="apx-act-btn apx-act-delete" data-action="delete" data-key="${esc(String(key))}">🗑 ${this.opts.lang.delete}</button>` : ''}
        </td>`;
      } else {
        // Custom frozen column
        const raw = this._getField(row, col.field);
        let display;
        if (col.cellTemplate) {
          display = col.cellTemplate(raw, row);
        } else if (col.editorType === 'checkbox' || col.dataType === 'checkbox') {
          const checked = raw === true || raw === 'true' || raw === 1;
          display = `<input type="checkbox" class="apx-cell-checkbox" data-field="${esc(col.field)}" ${checked ? 'checked' : ''} disabled>`;
        } else if (col.lookup?._resolved) {
          display = esc(String(DataSource.getLookupDisplay(raw, col.lookup) ?? ''));
        } else {
          display = TypeSystem.formatValue(raw, col.dataType, { currency: col.currency, format: col.format });
        }
        cells += `<td class="apx-td apx-td-${col.dataType} ${col.cssClass} apx-td-frozen${lastFrozenClass}"
          style="text-align:${col.align};left:${left}px;${frozenBgAttr}" data-field="${esc(col.field)}">${display}</td>`;
      }
    });

    // Render normal cells
    normalCols.forEach(col => {
      const raw = this._getField(row, col.field);
      let display;

      if (col.cellTemplate) {
        display = col.cellTemplate(raw, row);
      } else if (col.editorType === 'checkbox' || col.dataType === 'checkbox') {
        const checked = raw === true || raw === 'true' || raw === 1;
        display = `<input type="checkbox" class="apx-cell-checkbox" data-field="${esc(col.field)}" ${checked ? 'checked' : ''} disabled>`;
      } else if (col.lookup?._resolved) {
        display = esc(String(DataSource.getLookupDisplay(raw, col.lookup) ?? ''));
      } else {
        display = TypeSystem.formatValue(raw, col.dataType, { currency: col.currency, format: col.format });
      }

      cells += `<td class="apx-td apx-td-${col.dataType} ${col.cssClass}"
        style="text-align:${col.align}" data-field="${esc(col.field)}">${display}</td>`;
    });

    return `<tr class="apx-row${altClass}${extraRowClass}${this._rowExtraClass(key)}"${rowStyleAttr}${this._rowExtraAttrs(key)} data-key="${esc(String(key))}">${cells}</tr>`;
  }

  _rowEditing(buffer, key, isNew) {
    let cells = '';

    // Get frozen and normal columns (same as _rowData)
    const { frozenCols, normalCols } = this._getFrozenColumns();

    // Calculate cumulative left positions for frozen cells (using shared helper)
    const { frozenLeftMap, lastFrozenIndex } = this._buildFrozenLeftMap(frozenCols);

    // Render frozen cells first
    frozenCols.forEach((col, idx) => {
      const isLastFrozen = idx === lastFrozenIndex;
      const left = frozenLeftMap.get(col.type === 'custom' ? col.field : col.type);
      const lastFrozenClass = isLastFrozen ? ' apx-td-last-frozen' : '';
      
      if (col.type === 'selection') {
        cells += `<td class="apx-td apx-td-sel apx-td-frozen${lastFrozenClass}" style="text-align:center;width:40px;left:${left}px"></td>`;
      } else if (col.type === 'rowNumber') {
        cells += `<td class="apx-td apx-td-rn apx-td-frozen${lastFrozenClass}" style="left:${left}px">${isNew ? '★' : ''}</td>`;
      } else if (col.type === 'action') {
        const kAttr = key !== null ? `data-key="${esc(String(key))}"` : 'data-key=""';
        const saveAct  = isNew ? 'save-new' : 'save-edit';
        const cancelAct= isNew ? 'cancel-new' : 'cancel-edit';
        cells += `<td class="apx-td apx-td-actions apx-td-frozen${lastFrozenClass}" style="left:${left}px">
          <button class="apx-act-btn apx-act-save" data-action="${saveAct}" ${kAttr}>✓ ${this.opts.lang.save}</button>
          <button class="apx-act-btn apx-act-cancel" data-action="${cancelAct}">✕ ${this.opts.lang.cancel}</button>
        </td>`;
      } else {
        // Custom frozen column editor
        const val = this._getField(buffer, col.field) ?? '';
        let editor;
        if (!this._isColEditable(col, isNew)) {
          editor = `<span class="apx-cell-ro">${TypeSystem.formatValue(val, col.dataType, { format: col.format })}</span>`;
        } else if (col.editorType === 'checkbox') {
          editor = `<input type="checkbox" class="apx-editor apx-ed-check" data-field="${esc(col.field)}" ${val ? 'checked' : ''}>`;
        } else if (col.lookup?.multiSelect && col.lookup?._resolved) {
          // PHẢI đứng trước nhánh lookup?._resolved bên dưới — nếu không nó
          // sẽ luôn khớp trước và render <select> đơn (cùng bug đã gặp ở
          // ApexGrid.editing.js). Dùng lại cơ chế .apx-multi-combo sẵn có,
          // được mount thành ComboBox multiSelect thật trong _mountMultiEditors.
          const containerId = `apx-ms-${col.field}-${isNew ? 'new' : key}`;
          const initialVal = Array.isArray(val) ? val : (val ? [val] : []);
          editor = `<div id="${containerId}" class="apx-multi-combo" data-field="${esc(col.field)}" data-initial="${esc(JSON.stringify(initialVal))}" style="min-width:120px"></div>`;
        } else if (col.lookup?._resolved) {
          const vExpr = col.lookup._vExpr || 'id';
          const dExpr = col.lookup._dExpr || 'name';
          let displayField = dExpr;
          if (!col.lookup._resolved[0]?.[dExpr]) {
            const possibleFields = ['name', 'Name', 'value', 'Value', 'description', 'Description', 'text', 'Text'];
            for (const field of possibleFields) {
              if (col.lookup._resolved[0]?.[field] !== undefined) { displayField = field; break; }
            }
          }
          let valueField = vExpr;
          if (!col.lookup._resolved[0]?.[vExpr]) {
            const possibleFields = ['id', 'Id', 'ID', 'value', 'Value', 'key', 'Key'];
            for (const field of possibleFields) {
              if (col.lookup._resolved[0]?.[field] !== undefined) { valueField = field; break; }
            }
          }
          let opts = `<option value="">${esc(col.lookup.placeholder || '—')}</option>`;
          opts += col.lookup._resolved.map(item =>
            `<option value="${esc(String(item[valueField]))}"${String(val)===String(item[valueField])?' selected':''}>${esc(String(item[displayField]))}</option>`
          ).join('');
          editor = `<select class="apx-editor apx-ed-sel" data-field="${esc(col.field)}">${opts}</select>`;
        } else {
          const t = (col.editorType === 'number' || col.dataType === 'number' || col.dataType === 'currency') ? 'number' : col.editorType === 'date' ? 'date' : 'text';
          const raw = (t === 'date' && val) ? new Date(val).toISOString().split('T')[0] : val;
          editor = `<input type="${t}" class="apx-editor apx-ed-input" data-field="${esc(col.field)}" value="${esc(String(raw ?? ''))}">`;
        }
        cells += `<td class="apx-td apx-td-editing apx-td-frozen${lastFrozenClass}" style="left:${left}px">${editor}</td>`;
      }
    });

    // Render normal cells
    normalCols.forEach(col => {
      const val  = this._getField(buffer, col.field) ?? '';
      let editor;

      if (!this._isColEditable(col, isNew)) {
        editor = `<span class="apx-cell-ro">${TypeSystem.formatValue(val, col.dataType, { format: col.format })}</span>`;
      } else if (col.editTemplate) {
        editor = col.editTemplate(val, buffer);
      } else if (col.lookup?.multiSelect && col.lookup?._resolved) {
        // Cùng lý do như nhánh cột frozen ở trên: phải đứng trước
        // col.lookup?._resolved để không bị nhánh single-select nuốt mất.
        const containerId = `apx-ms-${col.field}-${isNew ? 'new' : key}`;
        const initialVal = Array.isArray(val) ? val : (val ? [val] : []);
        editor = `<div id="${containerId}" class="apx-multi-combo" data-field="${esc(col.field)}" data-initial="${esc(JSON.stringify(initialVal))}" style="min-width:120px"></div>`;
      } else if (col.lookup?._resolved) {
        const vExpr = col.lookup._vExpr || 'id';
        const dExpr = col.lookup._dExpr || 'name';
        const allowClear = col.lookup.allowClear !== false;
        const placeholder = col.lookup.placeholder || '— Select —';
        
        let displayField = dExpr;
        if (!col.lookup._resolved[0]?.[dExpr]) {
          const possibleFields = ['name', 'Name', 'value', 'Value', 'description', 'Description', 'text', 'Text'];
          for (const field of possibleFields) {
            if (col.lookup._resolved[0]?.[field] !== undefined) { displayField = field; break; }
          }
        }
        
        let valueField = vExpr;
        if (!col.lookup._resolved[0]?.[vExpr]) {
          const possibleFields = ['id', 'Id', 'ID', 'value', 'Value', 'key', 'Key'];
          for (const field of possibleFields) {
            if (col.lookup._resolved[0]?.[field] !== undefined) { valueField = field; break; }
          }
        }
        
        let opts = `<option value="">${esc(placeholder)}</option>`;
        opts += col.lookup._resolved.map(item =>
          `<option value="${esc(String(item[valueField]))}"${String(val)===String(item[valueField])?' selected':''}>${esc(String(item[displayField]))}</option>`
        ).join('');
        
        const hasValue = val !== null && val !== undefined && val !== '';
        const clearBtn = allowClear && hasValue ? `<button type="button" class="apx-clear-btn" data-field="${esc(col.field)}" title="Clear">✕</button>` : '';
        editor = `<div class="apx-editor-wrapper" style="display:flex;align-items:center;gap:4px;">
          <select class="apx-editor apx-ed-sel" data-field="${esc(col.field)}">${opts}</select>
          ${clearBtn}
        </div>`;
      } else if (col.editorType === 'checkbox') {
        editor = `<input type="checkbox" class="apx-editor apx-ed-check" data-field="${esc(col.field)}" ${val ? 'checked' : ''}>`;
      } else if (col.editorType === 'multiselect') {
        const containerId = `apx-ms-${col.field}-${isNew ? 'new' : key}`;
        const initialVal = Array.isArray(val) ? val : (val ? [val] : []);
        editor = `<div id="${containerId}" 
                     class="apx-multi-combo" 
                     data-field="${esc(col.field)}"
                     data-initial="${esc(JSON.stringify(initialVal))}"
                     style="min-width:120px"></div>`;
      } else if (col.editorType === 'tagbox') {
        // Placeholder — được mount thành TagBox thật sau khi hàng đã có trong DOM
        // (xem _mountRichEditors trong ApexGrid.editing.js). Thay editCellTemplate
        // + dxTagBox của DevExpress.
        const containerId = `apx-tb-${col.field}-${isNew ? 'new' : key}`;
        const initialVal = Array.isArray(val) ? val : (val ? [val] : []);
        editor = `<div id="${containerId}"
                     class="apx-rich-editor"
                     data-editor-type="tagbox"
                     data-field="${esc(col.field)}"
                     data-initial="${esc(JSON.stringify(initialVal))}"
                     style="min-width:140px"></div>`;
      } else if (col.editorType === 'autocomplete') {
        // Placeholder — mount thành AutoComplete thật. Thay editCellTemplate
        // + dxAutocomplete của DevExpress.
        const containerId = `apx-ac-${col.field}-${isNew ? 'new' : key}`;
        editor = `<div id="${containerId}"
                     class="apx-rich-editor"
                     data-editor-type="autocomplete"
                     data-field="${esc(col.field)}"
                     data-initial="${esc(JSON.stringify(val ?? null))}"
                     style="min-width:140px"></div>`;
      } else {
        const t   = (col.editorType === 'number' || col.dataType === 'number' || col.dataType === 'currency') ? 'number' : col.editorType === 'date' ? 'date' : col.editorType === 'datetime-local' ? 'datetime-local' : 'text';
        const raw = (t === 'date' && val) ? new Date(val).toISOString().split('T')[0]
                  : (t === 'datetime-local' && val) ? new Date(val).toISOString().slice(0,16) : val;
        editor = `<input type="${t}" class="apx-editor apx-ed-input" data-field="${esc(col.field)}" value="${esc(String(raw))}">`;
      }

      cells += `<td class="apx-td apx-td-editing">${editor}</td>`;
    });

    const kAttr    = key !== null ? `data-key="${esc(String(key))}"` : 'data-key=""';
    const rowCls   = isNew ? 'apx-row apx-row-new' : 'apx-row apx-row-editing';

    return `<tr class="${rowCls}" ${kAttr}>${cells}</tr>`;
  }

  // ── Footer ─────────────────────────────────────────────
  _renderFooter() {
    const s      = this._state;
    const total  = s.totalRows;
    const pages  = Math.max(1, Math.ceil(total / s.pageSize));
    const start  = Math.min((s.page - 1) * s.pageSize + 1, total);
    const end    = Math.min(s.page * s.pageSize, total);
    const L      = this.opts.lang;
    const virtual = this._isVirtual();
    const sizeWrap = this.container.querySelector('.apx-pagesize-wrap');
    if (sizeWrap) sizeWrap.style.display = virtual ? 'none' : '';

    if (virtual) {
      this._$rowInfo.innerHTML = total > 0 ? `<strong>${total}</strong> ${L.rows}` : `0 ${L.rows}`;
      if (this.opts.allowSelection && s.selectedKeys.size > 0) {
        this._$rowInfo.innerHTML += ` &nbsp;·&nbsp; <strong style="color:var(--apx-primary)">✓ ${s.selectedKeys.size} đã chọn</strong>`;
      }
      this._$pager.innerHTML = '';
      return;
    }

    this._$rowInfo.innerHTML = total > 0
      ? `${L.showing} <strong>${start}</strong> ${L.to} <strong>${end}</strong> ${L.of} <strong>${total}</strong> ${L.rows}`
      : `0 ${L.rows}`;

    // Hiển thị count đã chọn
    if (this.opts.allowSelection && this._state.selectedKeys.size > 0) {
      const selCount = this._state.selectedKeys.size;
      this._$rowInfo.innerHTML += ` &nbsp;·&nbsp; <strong style="color:var(--apx-primary)">✓ ${selCount} đã chọn</strong>`;
    }

    if (!this.opts.showPager || pages <= 1) { this._$pager.innerHTML = ''; return; }

    const maxBtns = 7;
    let html = '';

    html += `<button class="apx-page-btn" data-page="1" ${s.page===1?'disabled':''} title="Trang đầu">${L.first}</button>`;
    html += `<button class="apx-page-btn" data-page="${s.page-1}" ${s.page===1?'disabled':''} title="Trước">${L.prev}</button>`;

    let lo = Math.max(1, s.page - Math.floor(maxBtns/2));
    let hi = Math.min(pages, lo + maxBtns - 1);
    if (hi - lo < maxBtns - 1) lo = Math.max(1, hi - maxBtns + 1);

    if (lo > 1) html += `<span class="apx-page-gap">…</span>`;
    for (let p = lo; p <= hi; p++) {
      html += `<button class="apx-page-btn${p===s.page?' apx-page-active':''}" data-page="${p}">${p}</button>`;
    }
    if (hi < pages) html += `<span class="apx-page-gap">…</span>`;

    html += `<button class="apx-page-btn" data-page="${s.page+1}" ${s.page>=pages?'disabled':''} title="Tiếp">${L.next}</button>`;
    html += `<button class="apx-page-btn" data-page="${pages}" ${s.page>=pages?'disabled':''} title="Cuối">${L.last}</button>`;

    this._$pager.innerHTML = html;
  }

  // ── Filter & Paginate ─────────────────────────────────
}

// ── ApexGrid.events.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ApexGrid.events.js
 */
/**
 * ApexGrid v2.0 — ApexGrid.events.js
 * Mixin: bind sự kiện DOM (click/dblclick/change/sort), column resize, drag-pan.
 * Được gắn vào ApexGrid.prototype bởi ApexGrid.js (xem mixin() trong _gridUtils.js).
 */

class ApexGridEventsMixin {
  _bindEvents() {
    // Re-sync frozen column positions when container is resized or browser
    // zoom changes (zoom fires a resize on the container via ResizeObserver).
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => {
        this._syncFrozenPositions();
      });
      this._resizeObserver.observe(this._$tableWrap);
    }

    // Virtual scroll / cell & batch editing / row drag (ApexGrid.modes.js)
    this._bindModeEvents();

    // Drag-to-Pan: bind once here (not on every header re-render) to avoid
    // stacking duplicate pointerdown/pointermove listeners on the persistent
    // table-wrap element, which was causing accidental click-swallowing
    // (e.g. sort-header clicks silently doing nothing after a few interactions).
    this._initDragPan();

    // Toolbar
    this._$toolbar.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'add')           this._startAdd();
      if (btn.dataset.action === 'refresh')       this.refresh();
      if (btn.dataset.action === 'export')        this.exportCSV();
      if (btn.dataset.action === 'delete-selected') this._startDeleteSelected();
      if (btn.dataset.action === 'column-chooser') this._openColumnChooser();
      if (btn.dataset.action === 'import-clipboard') this._openImportClipboard();
    });

    // Header: sort + filter popup
    this._$thead.addEventListener('click', e => {
      const filterBtn = e.target.closest('.apx-filter-icon-btn[data-action="open-filter"]');
      if (filterBtn) {
        e.stopPropagation();
        const col = this._cols.find(c => c.field === filterBtn.dataset.field);
        if (col) this._filterMgr.open(filterBtn, col);
        return;
      }
      const th = e.target.closest('.apx-sortable');
      if (th && !e.target.closest('.apx-filter-icon-btn')) this._onSort(th.dataset.field, e.shiftKey || e.ctrlKey || e.metaKey);
    });

    // Column text filter (debounced)
    this._$thead.addEventListener('input', debounce(e => {
      const inp = e.target.closest('.apx-col-filter');
      if (!inp) return;
      this._state.colFilters[inp.dataset.field] = inp.value.trim();
      this._state.page = 1;
      this._requery();
    }, 300));

    // Body actions
    this._$tbody.addEventListener('click', e => this._onBodyClick(e));
    this._$tbody.addEventListener('dblclick', e => this._onBodyDblClick(e));
    this._$tbody.addEventListener('change', e => this._onEditorChange(e));
    this._$tbody.addEventListener('input',  e => this._onEditorChange(e));
    
    // Clear button for lookup columns with allowClear
    this._$tbody.addEventListener('click', e => {
      const clearBtn = e.target.closest('.apx-clear-btn');
      if (clearBtn) {
        const field = clearBtn.dataset.field;
        const select = clearBtn.parentElement.querySelector('.apx-ed-sel');
        if (select) {
          select.value = '';
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    });

    // Global search
    this._$searchInput?.addEventListener('input', debounce(e => {
      this._state.globalSearch = e.target.value.trim();
      this._state.page = 1;
      this._requery();
    }, 300));

    // Pager
    this._$pager.addEventListener('click', e => {
      const btn = e.target.closest('.apx-page-btn');
      if (btn && !btn.disabled) {
        this._state.page = parseInt(btn.dataset.page);
        this._requery();
      }
    });

    // Page size
    this._$pagesizeSel?.addEventListener('change', e => {
      this._state.pageSize = parseInt(e.target.value);
      this._state.page     = 1;
      this._stateMgr?.savePageSize(this._state.pageSize);
      this._requery();
    });

    // Dialog
    this._$backdrop.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'confirm-delete') {
        // Check if we're deleting selected rows or single row
        if (this._state.pendingDeleteSelectedRows) {
          this._executeDeleteSelected();
        } else {
          this._executeDelete();
        }
      }
      if (btn.dataset.action === 'cancel-delete')  this._closeDialog();
    });

    // Checkbox select all
    this._$thead.addEventListener('change', e => {
      const cb = e.target.closest('.apx-sel-all');
      if (!cb) return;
      if (cb.checked) {
        this._state.displayData.forEach(r =>
          this._state.selectedKeys.add(String(this._getField(r, this.opts.keyField)))
        );
      } else {
        this._state.displayData.forEach(r =>
          this._state.selectedKeys.delete(String(this._getField(r, this.opts.keyField)))
        );
      }
      this._renderBody();
      this._renderFooter();
      this._renderHeaders();
      this._updateHeaderCheckbox();
      this._updateDeleteSelectedButton();
      this.opts.onSelectionChanged?.(this.getSelectedRows());
    });

    // Checkbox từng row
    this._$tbody.addEventListener('change', e => {
      const cb = e.target.closest('.apx-sel-row');
      if (!cb) return;
      const key = cb.dataset.key;
      if (cb.checked) this._state.selectedKeys.add(key);
      else            this._state.selectedKeys.delete(key);
      this._renderHeaders();
      this._renderFooter();
      this._updateDeleteSelectedButton();
      this.opts.onSelectionChanged?.(this.getSelectedRows());
    });
  }

  // ── Row Click Event Handler (with dblclick suppression) ───────────
  _onBodyClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) {
      const row = e.target.closest('.apx-row[data-key]');
      if (!row) return;

      // Click thứ 1: lưu lại, chờ xem có click thứ 2 không (trong 250ms)
      if (this._clickTimer) {
        // Click thứ 2 đến trước timeout → sẽ là dblclick, bỏ qua single click
        clearTimeout(this._clickTimer);
        this._clickTimer = null;
        this._pendingClickEvent = null;
        return;
      }

      // Lưu pending event, chờ 250ms
      this._pendingClickEvent = e;
      this._clickTimer = setTimeout(() => {
        this._clickTimer = null;
        const savedEvent = this._pendingClickEvent;
        this._pendingClickEvent = null;
        // Chỉ fire onRowClick khi chắc chắn là single click
        if (savedEvent && this.opts.onRowClick) {
          const keyRow = savedEvent.target.closest('.apx-row[data-key]');
          if (keyRow) {
            this.opts.onRowClick(this._findRow(keyRow.dataset.key), savedEvent);
          }
        }
      }, 250);
      return;
    }

    const { action, key } = btn.dataset;

    // Guard against the same action+key firing twice in rapid succession
    // (fast double-tap on touch devices, or an accidental duplicate event) —
    // this was the root cause of edit/delete/filter dialogs appearing to
    // "flash open twice".
    const fireId = `${action}:${key}`;
    if (this._lastActionFireId === fireId && (performance.now() - (this._lastActionFireAt || 0)) < 400) {
      return;
    }
    this._lastActionFireId = fireId;
    this._lastActionFireAt = performance.now();

    // Nút ✏ luôn sửa cả dòng (kể cả khi editMode='cell'/'batch')
    if (action === 'edit')        { this._state.editingField = null; this._startEdit(key); }
    if (action === 'delete')      this._startDelete(key);
    if (action === 'save-edit')   this._saveEdit(key);
    if (action === 'cancel-edit') this._cancelEdit();
    if (action === 'save-new')    this._saveNew();
    if (action === 'cancel-new')  this._cancelNew();
  }

  _onBodyDblClick(e) {
    const row = e.target.closest('.apx-row[data-key]');
    if (!row) return;

    const key = row.dataset.key;

    // Clear pending single click timer (nếu có)
    if (this._clickTimer) {
      clearTimeout(this._clickTimer);
      this._clickTimer = null;
      this._pendingClickEvent = null;
    }

    // Toggle selection: nếu đang select thì unselect và ngược lại
    if (this.opts.allowSelection) {
      if (this._state.selectedKeys.has(String(key))) {
        // Đang selected → unselect
        this._state.selectedKeys.delete(String(key));
      } else {
        // Chưa selected → select
        this._state.selectedKeys.add(String(key));
      }
      this._renderBody();
      this._renderHeaders();
      this._renderFooter();
      this._updateDeleteSelectedButton();
      this.opts.onSelectionChanged?.(this.getSelectedRows());
    }

    // Fire double click event
    if (this.opts.onRowDblClick) {
      this.opts.onRowDblClick(this._findRow(key), e);
    }
  }

  _onEditorChange(e) {
    const ed = e.target.closest('[data-field]');
    if (!ed) return;
    const field = ed.dataset.field;
    const isNew = !!this._state.newRowBuffer && !!e.target.closest('.apx-row-new');
    const buf   = isNew ? this._state.newRowBuffer : this._state.editBuffer;
    if (!buf) return;

    let val;
    if (ed.type === 'checkbox') val = ed.checked;
    else if (ed.type === 'number') {
      if (ed.value === '') {
        // Giữ 0 cho cột number/currency, null cho các loại khác
        const col = this._cols.find(c => c.field === field);
        val = (col && ['number','currency'].includes(col.dataType)) ? 0 : null;
      } else {
        val = Number(ed.value);
      }
    }
    else val = ed.value;

    this._setField(buf, field, val);
    this._refreshCascadedFields(field);
    this.opts.onEditingFieldChanged?.(field, val, buf, false);
  }

  // additive = true → keep existing sort entries and add/toggle this field
  // (triggered by Shift/Ctrl+click, or always when opts.allowMultiSort is on)
  _onSort(field, additive = false) {
    const s       = this._state;
    const isMulti = additive || this.opts.allowMultiSort;
    const idx     = s.sort.findIndex(e => e.field === field);

    if (!isMulti) {
      // Single-sort mode: clicking any column resets sort to just this one
      if (idx === -1)                       s.sort = [{ field, dir: 'asc' }];
      else if (s.sort[idx].dir === 'asc')   s.sort = [{ field, dir: 'desc' }];
      else                                  s.sort = [];
    } else {
      // Multi-sort mode: toggle this field's direction, keep the others
      if (idx === -1)                       s.sort.push({ field, dir: 'asc' });
      else if (s.sort[idx].dir === 'asc')   s.sort[idx].dir = 'desc';
      else                                  s.sort.splice(idx, 1);
    }
    s.page = 1;
    this._stateMgr?.saveSort(s.sort);
    this._requery();
    this._renderHeaders();
  }

  // ── Data Load ──────────────────────────────────────────
  async refresh() {
    if (Array.isArray(this.opts.dataSource)) {
      this._ingestData(this.opts.dataSource, this.opts.dataSource.length, true);
      return;
    }
    // Mỗi lần refresh có 1 seq riêng; response về muộn của lần trước bị bỏ
    // qua để không đè kết quả mới (vd gõ tìm kiếm / bấm trang liên tục).
    const seq = this._refreshSeq = (this._refreshSeq || 0) + 1;
    this._setLoading(true);
    try {
      const remoteOps = this._isRemoteOps();
      const params = {
        skip:   (this._state.page - 1) * this._state.pageSize,
        take:   this._state.pageSize,
        search: this._state.globalSearch,
        filter: this._buildRemoteFilter(remoteOps),
        sort:   this._state.sort,
        requireTotalCount: true,
      };
      const { data, totalCount } = await this._ds.load(params);
      if (seq !== this._refreshSeq || this._destroyed) return;   // response cũ
      this._ingestData(data, totalCount, false);
    } catch (err) {
      if (seq === this._refreshSeq) this.opts.onError && this.opts.onError(err);
    } finally {
      if (seq === this._refreshSeq && !this._destroyed) this._setLoading(false);
    }
  }

  /**
   * Filter gửi lên server. Ô lọc text → 'contains'; khi remoteOperations
   * bật, bộ lọc checkbox (popup) cũng được gửi dưới dạng 'anyof' (trước
   * đây bị bỏ qua, chỉ lọc trên trang hiện tại ở client).
   */
  _buildRemoteFilter(includeCheckFilters) {
    const colType = f => this._cols.find(c => c.field === f)?.dataType;
    const rules = Object.entries(this._state.colFilters)
      .filter(([, v]) => v)
      .map(([field, v]) => ({ field, op: 'contains', value: v }));
    if (includeCheckFilters) {
      Object.entries(this._state.colCheckFilters).forEach(([field, set]) => {
        if (!set) return;
        const values = [...set].map(k => (k === '__null__' ? null : k));
        rules.push({ field, op: 'anyof', value: values, dataType: colType(field) });
      });
    }
    return rules;
  }

  _bindColResize() {
    this.container.querySelectorAll('.apx-col-resizer').forEach(handle => {
      let startX, startW, th;
      const onMouseMove = e => {
        const newW = Math.max(60, startW + e.clientX - startX);
        th.style.width = newW + 'px';
      };
      const onMouseUp = () => {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        const widths = {};
        this.container.querySelectorAll('.apx-th[data-field]').forEach(t => {
          widths[t.dataset.field] = t.offsetWidth;
        });
        this._stateMgr?.saveColumnWidths(widths);
      };
      handle.addEventListener('mousedown', e => {
        e.stopPropagation();
        th     = handle.closest('th');
        startX = e.clientX;
        startW = th.offsetWidth;
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
      });
    });
  }

  _initDragPan() {
    const wrap = this._$tableWrap;
    let isPanning   = false;
    let startX      = 0;
    let startY      = 0;
    let scrollLeft0 = 0;
    let scrollTop0  = 0;
    let pointerId   = null;
    let moved       = false;       // track if actual movement happened
    let THRESHOLD   = 4;           // px — ignore tiny wobbles
    let velX = 0, velY = 0;        // for momentum
    let lastX = 0, lastY = 0;
    let rafId = null;

    const startMomentum = () => {
      const friction = 0.88;
      const tick = () => {
        if (Math.abs(velX) < 0.5 && Math.abs(velY) < 0.5) return;
        wrap.scrollLeft += velX;
        wrap.scrollTop  += velY;
        velX *= friction;
        velY *= friction;
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    };

    wrap.addEventListener('pointerdown', e => {
      // Only primary button (left-click) or touch; skip on interactive elements
      if (e.button > 0) return;
      const tag = e.target.tagName;
      if (['INPUT','SELECT','BUTTON','TEXTAREA','A'].includes(tag)) return;
      if (e.target.closest('[data-action],[data-role="resizer"],.apx-col-resizer,.apx-filter-icon-btn,.apx-sel-cb,.apx-sel-all')) return;
      // Dòng kéo-thả được (allowRowDrag) → để HTML5 drag & drop xử lý
      if (e.target.closest('tr[draggable="true"]')) return;

      cancelAnimationFrame(rafId);
      isPanning   = true;
      moved       = false;
      pointerId   = e.pointerId;
      startX      = e.clientX;
      startY      = e.clientY;
      lastX       = e.clientX;
      lastY       = e.clientY;
      scrollLeft0 = wrap.scrollLeft;
      scrollTop0  = wrap.scrollTop;
      velX = velY = 0;
      // KHÔNG setPointerCapture ở đây: capture ngay từ pointerdown khiến
      // sự kiện click sau đó có target là .apx-table-wrap thay vì ô được
      // bấm → onRowClick / dblclick chọn dòng / sửa ô không bao giờ chạy
      // khi bấm chuột thật. Chỉ capture khi đã thực sự kéo (pointermove).
    }, { passive: false });

    wrap.addEventListener('pointermove', e => {
      if (!isPanning || e.pointerId !== pointerId) return;

      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!moved && Math.abs(dx) < THRESHOLD && Math.abs(dy) < THRESHOLD) return;
      if (!moved) {
        // Bắt đầu kéo thật → giờ mới capture pointer và tắt cuộn native
        try { wrap.setPointerCapture(e.pointerId); } catch (_) { /* pointer đã nhả */ }
        wrap.style.touchAction = 'none';
        wrap.classList.add('apx-panning');
      }
      moved = true;

      wrap.scrollLeft = scrollLeft0 - dx;
      wrap.scrollTop  = scrollTop0  - dy;

      // track velocity for momentum
      velX = lastX - e.clientX;
      velY = lastY - e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;

      e.preventDefault();
    }, { passive: false });

    const endPan = e => {
      if (!isPanning || e.pointerId !== pointerId) return;
      isPanning = false;
      // Restore native scroll so mouse wheel vertical still works after pan
      wrap.style.touchAction = '';
      wrap.classList.remove('apx-panning');

      if (moved) {
        startMomentum();
        // Swallow the subsequent click so sort/row-click don't fire
        wrap.addEventListener('click', stopClick, { capture: true, once: true });
      }
    };

    const stopClick = e => { e.stopPropagation(); };

    wrap.addEventListener('pointerup',     endPan);
    wrap.addEventListener('pointercancel', endPan);
  }

  // ── Export CSV ─────────────────────────────────────────
}

// ── ApexGrid.editing.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ApexGrid.editing.js
 */
/**
 * ApexGrid v2.0 — ApexGrid.editing.js
 * Mixin: CRUD inline (edit/add/delete row, edit-form dialog), multi-editors.
 * Được gắn vào ApexGrid.prototype bởi ApexGrid.js (xem mixin() trong _gridUtils.js).
 */



// ── Cascade lookup helpers ──────────────────────────────────────
// col.lookup.dataSource có thể là:
//   - mảng tĩnh (hành vi cũ, giữ nguyên)
//   - hàm (rowData) => mảng  → được gọi lại MỖI LẦN mở form và MỖI LẦN
//     field mà nó cascadeFrom thay đổi giá trị, để trả về option list
//     đúng theo state hiện tại của row đang sửa.
function resolveDynamicDataSource(lookup, rowData) {
  const src = lookup?.dataSource;
  return typeof src === 'function' ? (src(rowData) || []) : (src || []);
}

class ApexGridEditingMixin {
  _startEdit(key) {
    const row = this._findRow(key);
    if (!row) return;
    
    // If editType is 'form', show dialog form
    if (this.opts.editType === 'form') {
      this._showEditForm(key, row);
      return;
    }
    
    // Inline edit (default behavior)
    this._state.editingKey = key;
    this._state.editBuffer = JSON.parse(JSON.stringify(row));
    this._state.newRowBuffer = null;
    this._renderBody();
    this._mountMultiEditors(key, false);
    setTimeout(() => {
      this._$tbody.querySelector('.apx-row-editing .apx-ed-input, .apx-row-editing .apx-ed-sel')?.focus();
    }, 30);

    // Đồng bộ ban đầu (xem giải thích ở _showEditForm) — áp dụng tương tự
    // cho inline/batch edit.
    if (this.opts.onEditingFieldChanged) {
      this._cols.forEach(col => {
        this.opts.onEditingFieldChanged(col.field, this._getField(this._state.editBuffer, col.field), this._state.editBuffer, true);
      });
    }
  }

  _cancelEdit() {
    this._cleanupMultiEditors(this._state.editingKey, false);
    this._state.editingKey = null;
    this._state.editBuffer = null;
    this._state.editingField = null;
    this._closeEditForm();
    this._renderBody();
  }

  // ── Form Edit Dialog ───────────────────────────────────
  _showEditForm(key, row) {
    // Defensive guard: if a rapid double click/tap re-triggers this before
    // the previous dialog finished mounting, tear it down first instead of
    // stacking a second dialog on top (which looked like "opens twice").
    if (this._$editFormDialog) this._closeEditForm();

    const L = this.opts.lang;
    const buffer = JSON.parse(JSON.stringify(row));
    this._state.editBuffer = buffer;
    this._state.editingKey = key;
    
    // Build form HTML
    let formHtml = '';
    const visibleCols = this._cols.filter(c => c.visible !== false && c.allowEdit !== false);
    
    formHtml = `<div class="apx-edit-form-dialog" data-role="edit-form" style="display:none">
      <div class="apx-dialog apx-edit-dialog">
        <div class="apx-dialog-header">
          <h3 class="apx-dialog-title">${L.edit || 'Sửa'} ${esc(String(this._getField(row, this.opts.keyField)))}</h3>
          <button class="apx-dialog-close" data-action="close-form">×</button>
        </div>
        <div class="apx-dialog-body">
          <div class="apx-edit-form-grid">
            ${visibleCols.map(col => {
              const val = this._getField(buffer, col.field) ?? '';
              const editor = this._renderFormEditor(col, val, buffer);
              return `<div class="apx-edit-form-field">
                <label class="apx-edit-form-label">${esc(col.caption)}</label>
                ${editor}
              </div>`;
            }).join('')}
          </div>
        </div>
        <div class="apx-dialog-footer">
          <button class="apx-btn apx-btn-ghost" data-action="cancel-edit">${L.cancel || 'Hủy'}</button>
          <button class="apx-btn apx-btn-primary" data-action="save-edit-form">${L.save || 'Lưu'}</button>
        </div>
      </div>
    </div>`;
    
    // Append dialog to body
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = formHtml;
    const dialog = tempDiv.firstElementChild;
    document.body.appendChild(dialog);
    this._$editFormDialog = dialog;
    
    // Show dialog
    dialog.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    
    // Bind form events
    this._bindEditFormEvents();

    // Mount các Lookup multi-select (không phải input/select nên không
    // được xử lý bởi listener 'change' chung trong _bindEditFormEvents)
    this._formLookups = {}; // field -> Lookup instance đang sống trong dialog hiện tại
    dialog.querySelectorAll('.apx-ed-multilookup').forEach(el => {
      const col = visibleCols.find(c => c.field === el.dataset.field);
      if (!col) return;
      const instance = new Lookup(el, {
        dataSource: resolveDynamicDataSource(col.lookup, buffer),
        valueExpr: col.lookup._vExpr,
        displayExpr: col.lookup._dExpr,
        multiSelect: true,
        value: this._getField(buffer, col.field) || [],
        title: col.caption,
        onValueChanged: (e) => this._applyMultiLookupValue(col, e.value, instance),
      });
      this._formLookups[col.field] = instance;
    });

    // Focus first input
    setTimeout(() => {
      dialog.querySelector('.apx-editor input, .apx-editor select')?.focus();
    }, 50);

    // Đồng bộ ban đầu: bắn onEditingFieldChanged(..., isInitial=true) cho
    // từng field với giá trị HIỆN TẠI của dòng. Nếu không có bước này, 1
    // cột chỉ set dataSource của cột khác lúc "đổi" giá trị (vd cascade
    // qua setEditorDataSource) sẽ luôn rỗng cho tới khi người dùng chủ
    // động đổi field nguồn — kể cả khi dòng đang sửa đã có sẵn giá trị.
    if (this.opts.onEditingFieldChanged) {
      visibleCols.forEach(col => {
        this.opts.onEditingFieldChanged(col.field, this._getField(buffer, col.field), buffer, true);
      });
    }
  }

  // Ghi giá trị multi-select Lookup vào editBuffer, cho phép col.lookup
  // định nghĩa onSelectionChange(values, rowData) để tự sửa lựa chọn NGAY
  // khi người dùng tick (không đợi submit) — dùng cho case sensor_type=all,
  // mỗi loại cảm biến chỉ giữ lại lựa chọn đầu tiên.
  _applyMultiLookupValue(col, rawValue, instance) {
    let value = Array.isArray(rawValue) ? rawValue.filter(v => v !== '' && v != null) : rawValue;
    if (typeof col.lookup?.onSelectionChange === 'function') {
      const result = col.lookup.onSelectionChange(value, this._state.editBuffer) || {};
      if (Array.isArray(result.value)) {
        value = result.value;
        // Cập nhật lại hiển thị trên Lookup nếu giá trị bị tự động sửa,
        // silent=true để không lặp lại onValueChanged → tránh vòng lặp vô hạn.
        instance?.setValue(value, true);
      }
      if (result.message) Toast.warning(result.message);
    }
    this._setField(this._state.editBuffer, col.field, value);
  }

  // Khi 1 field cascade nguồn (vd sensor_type) đổi giá trị: mọi cột khai
  // báo lookup.cascadeFrom === field phải được tính lại dataSource và
  // reset lựa chọn cũ (vì tập giá trị hợp lệ đã đổi hoàn toàn).
  // Hoạt động cho cả 2 chế độ sửa: form dialog (Lookup tự setDataSource)
  // và inline/batch (không có instance cố định để patch tại chỗ — render
  // lại hàng rồi mount lại multi-editor là cách chắc chắn nhất).
  _refreshCascadedFields(changedField) {
    const isNew = !!this._state.newRowBuffer;
    const key   = isNew ? null : this._state.editingKey;
    const buf   = isNew ? this._state.newRowBuffer : this._state.editBuffer;
    if (!buf) return;

    let needsRemount = false;
    this._cols.forEach(col => {
      if (col.lookup?.cascadeFrom !== changedField) return;
      this._setField(buf, col.field, col.lookup.multiSelect ? [] : null);

      const lookupInstance = this._formLookups?.[col.field];
      if (lookupInstance) {
        // Dialog form: Lookup component tự quản lý danh sách qua setDataSource
        lookupInstance.setDataSource(resolveDynamicDataSource(col.lookup, buf));
        lookupInstance.setValue(col.lookup.multiSelect ? [] : null, true);
      } else {
        // Inline/batch edit: dataSource nằm trong ComboBox (.apx-multi-combo)
        // hoặc <select> tĩnh — render lại hàng rồi mount lại toàn bộ
        // multi-editor của hàng đó để lấy dataSource mới theo buffer mới.
        needsRemount = true;
      }
    });

    if (needsRemount) {
      this._cleanupMultiEditors(key, isNew);
      this._renderBody();
      this._mountMultiEditors(key, isNew);
    }
  }

  // Public API: set dataSource cho 1 cột lookup NGAY LÚC ĐANG SỬA (form
  // dialog hoặc inline/batch), dùng khi cột đó không khai báo sẵn
  // lookup.dataSource/cascadeFrom mà muốn tự tính toán trong callback
  // onEditingFieldChanged của 1 field khác. Ví dụ:
  //   onEditingFieldChanged: (field, value) => {
  //     if (field === 'sensor_type') {
  //       grid.setEditorDataSource('sensor_direction',
  //         value === 'all' ? DIRECTION_OPTIONS_ALL : DIRECTION_OPTIONS_SINGLE);
  //     }
  //   }
  // resetValue=true (mặc định) sẽ xoá lựa chọn hiện tại của field đó, vì
  // tập giá trị hợp lệ vừa đổi hoàn toàn — truyền false nếu muốn tự quản.
  setEditorDataSource(field, dataSource, resetValue = true) {
    const col = this._cols.find(c => c.field === field);
    if (!col) return;
    const isNew = !!this._state.newRowBuffer;
    const buf   = isNew ? this._state.newRowBuffer : this._state.editBuffer;
    if (!buf) return;

    if (resetValue) this._setField(buf, field, col.lookup?.multiSelect ? [] : null);

    const lookupInstance = this._formLookups?.[field];
    if (lookupInstance) {
      lookupInstance.setDataSource(dataSource);
      if (resetValue) lookupInstance.setValue(col.lookup?.multiSelect ? [] : null, true);
      return;
    }

    const key = isNew ? null : this._state.editingKey;
    const instanceKey = `${field}:${isNew ? 'new' : key}`;
    const multiInstance = this._multiInstances?.[instanceKey];
    if (multiInstance) {
      multiInstance.setDataSource(dataSource);
      if (resetValue) multiInstance.setValue?.(col.lookup?.multiSelect ? [] : null, true);
      return;
    }

    // Chưa có instance nào đang mount cho field này (vd <select> tĩnh) —
    // render lại hàng + mount lại multi-editor để lấy dataSource mới.
    // Lưu tạm dataSource vào col.lookup để lần render kế tiếp dùng.
    col.lookup = col.lookup || {};
    col.lookup.dataSource = dataSource;
    this._cleanupMultiEditors(key, isNew);
    this._renderBody();
    this._mountMultiEditors(key, isNew);
  }

  _renderFormEditor(col, val, buffer) {
    let editor;

    // Multi-select lookup PHẢI kiểm tra TRƯỚC nhánh lookup single-select bên
    // dưới, vì cả 2 đều dùng chung điều kiện `col.lookup?._resolved` — nếu
    // để nhánh single-select đứng trước, nó sẽ luôn match trước và cột
    // multiSelect sẽ không bao giờ render đúng dạng.
    if (col.lookup?.multiSelect && col.lookup?._resolved) {
      editor = `<div class="apx-editor apx-ed-multilookup" data-field="${esc(col.field)}"></div>`;
    } else if (col.lookup?._resolved) {
      const vExpr = col.lookup._vExpr || 'id';
      const dExpr = col.lookup._dExpr || 'name';
      const allowClear = col.lookup.allowClear !== false;
      const placeholder = col.lookup.placeholder || '— Chọn —';
      
      let displayField = dExpr;
      if (!col.lookup._resolved[0]?.[dExpr]) {
        const possibleFields = ['name', 'Name', 'value', 'Value', 'description', 'Description', 'text', 'Text'];
        for (const field of possibleFields) {
          if (col.lookup._resolved[0]?.[field] !== undefined) {
            displayField = field;
            break;
          }
        }
      }
      
      let valueField = vExpr;
      if (!col.lookup._resolved[0]?.[vExpr]) {
        const possibleFields = ['id', 'Id', 'ID', 'value', 'Value', 'key', 'Key'];
        for (const field of possibleFields) {
          if (col.lookup._resolved[0]?.[field] !== undefined) {
            valueField = field;
            break;
          }
        }
      }
      
      let opts = `<option value="">${esc(placeholder)}</option>`;
      opts += col.lookup._resolved.map(item =>
        `<option value="${esc(String(item[valueField]))}"${String(val)===String(item[valueField])?' selected':''}>${esc(String(item[displayField]))}</option>`
      ).join('');
      
      editor = `<select class="apx-editor apx-ed-sel" data-field="${esc(col.field)}">${opts}</select>`;
    } else if (col.editorType === 'checkbox' || col.dataType === 'boolean') {
      editor = `<label class="apx-checkbox-label">
        <input type="checkbox" class="apx-editor apx-ed-check" data-field="${esc(col.field)}" ${val ? 'checked' : ''}>
        <span>${val ? 'Có' : 'Không'}</span>
      </label>`;
    } else if (col.editorType === 'date' || col.dataType === 'date') {
      const raw = val ? new Date(val).toISOString().split('T')[0] : '';
      editor = `<input type="date" class="apx-editor apx-ed-input" data-field="${esc(col.field)}" value="${esc(raw)}">`;
    } else if (col.editorType === 'datetime-local' || col.dataType === 'datetime') {
      const raw = val ? new Date(val).toISOString().slice(0, 16) : '';
      editor = `<input type="datetime-local" class="apx-editor apx-ed-input" data-field="${esc(col.field)}" value="${esc(raw)}">`;
    } else if (col.editorType === 'number' || col.dataType === 'number' || col.dataType === 'currency') {
      editor = `<input type="number" class="apx-editor apx-ed-input" data-field="${esc(col.field)}" value="${esc(val ?? '')}" step="${col.dataType === 'currency' ? '1000' : '1'}">`;
    } else {
      editor = `<input type="text" class="apx-editor apx-ed-input" data-field="${esc(col.field)}" value="${esc(val ?? '')}" placeholder="${esc(col.caption)}">`;
    }
    
    return editor;
  }

  _bindEditFormEvents() {
    const dialog = this._$editFormDialog;
    if (!dialog) return;
    
    // Close button
    dialog.querySelector('[data-action="close-form"]')?.addEventListener('click', () => {
      this._closeEditForm();
    });
    
    // Cancel button
    dialog.querySelector('[data-action="cancel-edit"]')?.addEventListener('click', () => {
      this._closeEditForm();
    });
    
    // Save button
    dialog.querySelector('[data-action="save-edit-form"]')?.addEventListener('click', () => {
      this._saveEditForm();
    });
    
    // Editor changes
    dialog.querySelectorAll('.apx-editor').forEach(ed => {
      ed.addEventListener('change', (e) => {
        const field = e.target.dataset.field;
        let val;
        if (e.target.type === 'checkbox') {
          val = e.target.checked;
          // Update label text for checkbox
          const label = e.target.closest('.apx-checkbox-label');
          if (label) {
            label.querySelector('span').textContent = val ? 'Có' : 'Không';
          }
        } else if (e.target.type === 'number') {
          val = e.target.value === '' ? null : Number(e.target.value);
        } else {
          val = e.target.value;
        }
        if (field && this._state.editBuffer) {
          this._setField(this._state.editBuffer, field, val);
          this._refreshCascadedFields(field);
          this.opts.onEditingFieldChanged?.(field, val, this._state.editBuffer, false);
        }
      });
    });
    
    // Close on backdrop click
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        this._closeEditForm();
      }
    });
    
    // Close on Escape
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        this._closeEditForm();
        document.removeEventListener('keydown', onEsc);
      }
    };
    document.addEventListener('keydown', onEsc);
  }

  // col.lookup.onSubmitNormalize(values, rowData) → { value, message } — chạy
  // 1 lần lúc bấm Lưu, dùng cho case cần cảnh báo (toast) trước khi tự sửa,
  // khác với onSelectionChange (chạy live, im lặng) ở trên.
  _normalizeBeforeSave(buf) {
    this._cols.forEach(col => {
      if (typeof col.lookup?.onSubmitNormalize !== 'function') return;
      const current = this._getField(buf, col.field);
      const result = col.lookup.onSubmitNormalize(current, buf) || {};
      if (result.value !== undefined) this._setField(buf, col.field, result.value);
      if (result.message) Toast.warning(result.message);
    });
  }

  _saveEditForm() {
    const key = this._state.editingKey;
    const buf = this._state.editBuffer;
    if (!buf) return;
    this._normalizeBeforeSave(buf);
    
    const editAjax = this.opts.editAjax;
    if (!editAjax?.updateUrl) {
      this._commitEdit(buf);  // onRowSaved already called in _commitEdit
      this._closeEditForm();
      return;
    }

    const url = typeof editAjax.updateUrl === 'function'
      ? editAjax.updateUrl(buf) : `${editAjax.updateUrl}/${key}`;

    this._setLoading(true);
    fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...editAjax.headers },
      body: JSON.stringify(buf),
    })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json().catch(() => buf); })
      .then(updated => {
        this._commitEdit(updated || buf);  // onRowSaved already called in _commitEdit
        this._closeEditForm();
        editAjax.onSuccess?.('update', updated);
      })
      .catch(err => { editAjax.onError?.('update', err); this.opts.onError?.(err); })
      .finally(() => this._setLoading(false));
  }

  _closeEditForm() {
    if (this._$editFormDialog) {
      this._$editFormDialog.remove();
      this._$editFormDialog = null;
    }
    document.body.style.overflow = '';
    this._state.editingKey = null;
    this._state.editBuffer = null;
  }

  _saveEdit(key) {
    const buf = this._state.editBuffer;
    if (!buf) return;
    this._normalizeBeforeSave(buf);
    // editMode 'batch': chỉ ghi tạm, gửi đi khi gọi saveChanges()
    if (this._isBatchMode()) return this._stageBatchEdit(key);
    const editAjax = this.opts.editAjax;
    
    // Build payload: send only changed fields if sendOnlyChangedFields is enabled
    // This applies to both AJAX and callback modes
    let payload = buf;
    if (this.opts.sendOnlyChangedFields && key !== null) {
      const original = this._state.allData.find(r => 
        String(this._getField(r, this.opts.keyField)) === String(key)
      );
      if (original) {
        payload = {};
        // Always include key field
        payload[this.opts.keyField] = key;
        // Only include changed fields
        this._cols.forEach(col => {
          const field = col.field;
          const newVal = this._getField(buf, field);
          const oldVal = this._getField(original, field);
          
          // Compare arrays by value, not reference
          let isChanged = false;
          if (Array.isArray(newVal) && Array.isArray(oldVal)) {
            // Compare arrays by value
            if (newVal.length !== oldVal.length || 
                newVal.some((v, i) => v !== oldVal[i])) {
              isChanged = true;
            }
          } else if (newVal !== oldVal) {
            isChanged = true;
          }
          
          if (isChanged) {
            payload[field] = newVal;
          }
        });
      }
    }
    
    if (!editAjax?.updateUrl) {
      // Non-AJAX mode: call onRowSaved callback
      // Loading will be handled by the callback's AJAX call
      this._commitEdit(payload);
      return;
    }

    const url = typeof editAjax.updateUrl === 'function'
      ? editAjax.updateUrl(payload) : `${editAjax.updateUrl}/${key}`;

    this._setLoading(true);
    fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...editAjax.headers },
      body: JSON.stringify(payload),
    })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json().catch(() => buf); })
      .then(updated => {
        this._commitEdit(updated || buf);  // onRowSaved already called in _commitEdit
        editAjax.onSuccess?.('update', updated);
      })
      .catch(err => { editAjax.onError?.('update', err); this.opts.onError?.(err); })
      .finally(() => this._setLoading(false));
  }

  _commitEdit(updated) {
    const key = this._getField(updated, this.opts.keyField);
    const idx = this._state.allData.findIndex(r =>
      String(this._getField(r, this.opts.keyField)) === String(key)
    );
    if (idx !== -1) this._state.allData[idx] = updated;
    this._cleanupMultiEditors(this._state.editingKey, false);
    this._state.editingKey = null;
    this._state.editBuffer = null;
    this._state.editingField = null;
    
    // Show loading BEFORE re-rendering
    this._setLoading(true, this.opts.lang.saving || null);
    this._applyAndRender();

    // Priority: CustomStore (dataSource.store.update) > manual onRowSaved callback.
    // Either way, loading auto-closes once the returned promise settles —
    // success or error — and onRowSaved still fires afterward as a
    // notification hook (e.g. to show a toast) when a store is used.
    if (this._ds?.hasStore?.()) {
      this._runUserCallback(
        () => this._ds.updateRemote(key, updated),
        (resolved) => {
          const saved = (resolved && typeof resolved === 'object') ? resolved : updated;
          this.opts.onRowSaved?.(saved, 'update');
        }
      );
    } else {
      this._runUserCallback(() => this.opts.onRowSaved?.(updated, 'update'));
    }
  }

  // Invoke a user callback / store CRUD call (fn) and guarantee the loading
  // overlay closes when it settles — whether it throws synchronously,
  // returns a plain value, or returns a Promise that resolves or rejects
  // (fetch/axios/$.post/CustomStore/async function all covered).
  // onSuccess(resolvedValue), if given, runs only when fn's promise resolves
  // (used to notify onRowSaved/onRowDeleted after a store.insert/update/remove
  // call succeeds, and/or to auto-commit a newly created row).
  _runUserCallback(fn, onSuccess) {
    let result;
    try {
      result = fn();
    } catch (err) {
      this.opts.onError?.(err);
      this._setLoading(false);
      return;
    }
    Promise.resolve(result)
      .then(resolved => { onSuccess?.(resolved); })
      .catch(err => { this.opts.onError?.(err); })
      .finally(() => this._setLoading(false));
  }

  _startAdd() {
    this._state.editingKey  = null;
    this._state.editBuffer  = null;
    const empty = {};
    this._cols.forEach(col => {
      // 1. Explicit defaultValue wins
      if (col.editorOptions?.defaultValue !== undefined) {
        this._setField(empty, col.field, col.editorOptions.defaultValue);
        return;
      }
      // 2. Default theo dataType/editorType
      if (['number', 'currency'].includes(col.dataType)) {
        // Number/currency columns must default to 0 (not null) to avoid JSON serialization errors
        this._setField(empty, col.field, 0);
      } else if (col.dataType === 'boolean' || col.editorType === 'checkbox') {
        // Checkbox columns must default to false (not null) to avoid JSON serialization errors
        this._setField(empty, col.field, false);
      } else if (col.dataType === 'date' || col.dataType === 'datetime') {
        this._setField(empty, col.field, null);
      } else if (col.lookup && col.dataType === 'number') {
        // Number columns with lookup (like dropdown for number IDs) should default to 0
        this._setField(empty, col.field, 0);
      } else {
        this._setField(empty, col.field, '');
      }
    });
    this._state.newRowBuffer = empty;
    this._renderBody();
    this._mountMultiEditors(null, true);
    setTimeout(() => {
      this._$tbody.querySelector('.apx-row-new .apx-ed-input, .apx-row-new .apx-ed-sel')?.focus();
    }, 30);
  }

  _cancelNew() {
    this._cleanupMultiEditors(null, true);
    this._state.newRowBuffer = null;
    this._renderBody();
  }

  _saveNew() {
    const buf = this._state.newRowBuffer;
    if (!buf) return;
    const editAjax = this.opts.editAjax;
    
    // If using editAjax (built-in AJAX), use fetch
    if (editAjax?.createUrl) {
      this._setLoading(true);
      const url = typeof editAjax.createUrl === 'function' ? editAjax.createUrl(buf) : editAjax.createUrl;
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...editAjax.headers },
        body: JSON.stringify(buf),
      })
        .then(r => {
          if (!r.ok) {
            // HTTP error: do NOT commit, keep editing
            throw new Error(`HTTP ${r.status}`);
          }
          return r.json().catch(() => null);
        })
        .then(created => {
          if (created && created.id) {
            // Success: commit the new row (without calling onRowSaved again)
            this._commitNew(created, false);
            editAjax.onSuccess?.('create', created);
          } else {
            // Server returned no/invalid data - keep editing
            throw new Error('Server returned invalid response');
          }
        })
        .catch(err => {
          // On error: do NOT commit, do NOT clear newRowBuffer
          // Keep the row in edit mode so user can fix and retry
          editAjax.onError?.('create', err);
          this.opts.onError?.(err);
        })
        .finally(() => this._setLoading(false));
    } else {
      // Priority: CustomStore (dataSource.store.insert) > manual onRowSaved callback.
      // Keep newRowBuffer during the call so the row stays in edit mode while
      // saving. Once the call's promise resolves successfully, auto-commit
      // the row (insert into data + exit edit mode) using the resolved
      // object (real server ID, if returned) — unless the callback already
      // did it manually via grid.commitNewRow()/grid.clearNewRowBuffer()
      // (checked via the newRowBuffer reference still being this exact buffer).
      this._pendingNewRow = buf;
      this._setLoading(true, this.opts.lang.saving || null);
      const hasStore = this._ds?.hasStore?.();
      this._runUserCallback(
        () => hasStore ? this._ds.insertRemote(buf) : this.opts.onRowSaved?.(buf, 'create'),
        (resolved) => {
          if (this._state.newRowBuffer !== buf) return;
          const created = (resolved && typeof resolved === 'object') ? resolved : buf;
          this._commitNew(created, false);
          if (hasStore) this.opts.onRowSaved?.(created, 'create');
        }
      );
    }
  }

  // Clear new row buffer (called by callback on success)
  _clearNewRowBuffer() {
    this._state.newRowBuffer = null;
    this._pendingNewRow = null;
  }

  _commitNew(created, callOnRowSaved = true) {
    if (!this._getField(created, this.opts.keyField)) {
      const maxId = this._state.allData.reduce((m, r) =>
        Math.max(m, Number(this._getField(r, this.opts.keyField)) || 0), 0);
      this._setField(created, this.opts.keyField, maxId + 1);
    }
    this._state.allData.unshift(created);
    this._state.newRowBuffer = null;
    this._applyAndRender();
    if (callOnRowSaved) {
      this.opts.onRowSaved?.(created, 'create');
    }
  }

  _startDelete(key) {
    this._state.pendingDeleteKey = key;
    this._$backdrop.style.display = 'flex';
  }

  _executeDelete() {
    const key = this._state.pendingDeleteKey;
    const row = this._findRow(key);
    this._closeDialog();

    const editAjax = this.opts.editAjax;
    if (!editAjax?.deleteUrl) {
      this._commitDelete(key);
      const hasStore = this._ds?.hasStore?.();
      if (hasStore) {
        this._setLoading(true, this.opts.lang.deleting || null);
        this._runUserCallback(
          () => this._ds.removeRemote(key),
          () => { this.opts.onRowDeleted?.(row); }
        );
      } else if (this.opts.onRowDeleted) {
        this._setLoading(true, this.opts.lang.deleting || null);
        this._runUserCallback(() => this.opts.onRowDeleted(row));
      }
      return;
    }

    const url = typeof editAjax.deleteUrl === 'function'
      ? editAjax.deleteUrl(row) : `${editAjax.deleteUrl}/${key}`;

    this._setLoading(true);
    fetch(url, { method: 'DELETE', headers: editAjax.headers || {} })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); this._commitDelete(key); editAjax.onSuccess?.('delete', row); this.opts.onRowDeleted?.(row); })
      .catch(err => { editAjax.onError?.('delete', err); this.opts.onError?.(err); })
      .finally(() => this._setLoading(false));
  }

  _commitDelete(key) {
    this._state.allData = this._state.allData.filter(r =>
      String(this._getField(r, this.opts.keyField)) !== String(key)
    );
    this._applyAndRender();
  }

  _closeDialog() {
    this._$backdrop.style.display = 'none';
    this._state.pendingDeleteKey = null;
    this._state.pendingDeleteSelectedRows = null;
    
    // Reset dialog messages
    const L = this.opts.lang;
    const dialogTitle = this._$backdrop.querySelector('.apx-dialog-title');
    const dialogMsg = this._$backdrop.querySelector('.apx-dialog-msg');
    dialogTitle.textContent = L.confirmDeleteTitle;
    dialogMsg.textContent = L.confirmDeleteMsg;
  }

  // ── Update Delete Selected Button Visibility ───────────
  _startDeleteSelected() {
    const selectedRows = this.getSelectedRows();
    if (!selectedRows.length) return;
    
    // Store selected rows for deletion
    this._state.pendingDeleteSelectedRows = selectedRows;
    
    // Update dialog message with count
    const L = this.opts.lang;
    const dialogTitle = this._$backdrop.querySelector('.apx-dialog-title');
    const dialogMsg = this._$backdrop.querySelector('.apx-dialog-msg');
    dialogTitle.textContent = L.confirmDeleteSelectedTitle || 'Xác nhận xóa các dòng đã chọn';
    dialogMsg.textContent = (L.confirmDeleteSelectedMsg || 'Bạn có chắc muốn xóa {0} dòng đã chọn?').replace('{0}', selectedRows.length);
    
    // Show dialog
    this._$backdrop.style.display = 'flex';
  }

  _executeDeleteSelected() {
    const rows = this._state.pendingDeleteSelectedRows;
    if (!rows || !rows.length) {
      this._closeDialog();
      return;
    }
    
    this._closeDialog();
    
    // Priority: CustomStore (dataSource.store.remove, called per row) >
    // onRowSelectedDeleted > onRowDeleted fallback per row. Loading stays on
    // until every returned promise settles (success or error), then closes
    // automatically.
    const hasStore = this._ds?.hasStore?.();
    if (hasStore) {
      this._setLoading(true, this.opts.lang.deleting || null);
      this._runUserCallback(
        () => Promise.all(rows.map(row => this._ds.removeRemote(this._getField(row, this.opts.keyField)))),
        () => {
          if (this.opts.onRowSelectedDeleted) this.opts.onRowSelectedDeleted(rows);
          else rows.forEach(row => this.opts.onRowDeleted?.(row));
        }
      );
    } else if (this.opts.onRowSelectedDeleted) {
      this._setLoading(true, this.opts.lang.deleting || null);
      this._runUserCallback(() => this.opts.onRowSelectedDeleted(rows));
    } else if (this.opts.onRowDeleted) {
      // Fallback to onRowDeleted for each row — wait for all to settle
      this._setLoading(true, this.opts.lang.deleting || null);
      this._runUserCallback(() => Promise.all(rows.map(row => this.opts.onRowDeleted(row))));
    }
    
    // Remove rows from data
    const selectedKeys = new Set(rows.map(r => String(this._getField(r, this.opts.keyField))));
    this._state.allData = this._state.allData.filter(r => 
      !selectedKeys.has(String(this._getField(r, this.opts.keyField)))
    );
    
    // Clear selection
    this._state.selectedKeys.clear();
    
    // Re-render
    this._applyAndRender();
    this._renderHeaders();
    
    // Reset dialog messages
    const L = this.opts.lang;
    const dialogTitle = this._$backdrop.querySelector('.apx-dialog-title');
    const dialogMsg = this._$backdrop.querySelector('.apx-dialog-msg');
    dialogTitle.textContent = L.confirmDeleteTitle;
    dialogMsg.textContent = L.confirmDeleteMsg;
  }

  // ── Column Resize ──────────────────────────────────────
  addRow(data = {}) {
    // Ensure keyField is set
    if (!this._getField(data, this.opts.keyField)) {
      // Generate a UUID if no id provided
      const uuid = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        const r = Math.random() * 16;
        const d = new Date().getTime();
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
      });
      this._setField(data, this.opts.keyField, uuid);
    }
    this._state.allData.unshift(data);
    this._applyAndRender();
    this.opts.onRowSaved?.(data, 'create');
  }

  // Update existing row
  updateRow(key, data) {
    const idx = this._state.allData.findIndex(r =>
      String(this._getField(r, this.opts.keyField)) === String(key)
    );
    if (idx !== -1) {
      this._state.allData[idx] = { ...this._state.allData[idx], ...data };
      this._applyAndRender();
      this.opts.onRowSaved?.(this._state.allData[idx], 'update');
    }
  }

  // Delete row by key
  deleteRow(key) {
    const row = this._findRow(key);
    this._state.allData = this._state.allData.filter(r =>
      String(this._getField(r, this.opts.keyField)) !== String(key)
    );
    this._applyAndRender();
    this.opts.onRowDeleted?.(row);
  }

  // Select row by key
  // Mount các editor "sống" trong ô đang edit — ComboBox multi-select,
  // TagBox, AutoComplete — sau khi hàng đã thực sự nằm trong DOM (không thể
  // mount lúc build chuỗi HTML vì widget cần gắn event listener thật).
  // Đây là điểm tương đương gần nhất với "container" của dxDataGrid
  // editCellTemplate bên DevExpress: container ở đó luôn đã live trong DOM,
  // còn editTemplate ở đây chỉ trả về chuỗi HTML nên phải mount muộn hơn.
  // Quét this._state.allData lấy các giá trị DUY NHẤT của 1 field, trả về
  // dạng [{value, name}] để dùng làm dataSource cho AutoComplete/ComboBox —
  // dùng cho editorOptions.deriveFromColumn/deriveFromField (xem
  // _mountMultiEditors). Không phân biệt hoa/thường khi so trùng nhưng vẫn
  // giữ nguyên chữ hoa/thường của giá trị xuất hiện ĐẦU TIÊN trong dữ liệu.
  _deriveColumnValues(field) {
    const seen = new Map(); // key (lowercase) -> giá trị gốc
    for (const row of this._state.allData) {
      const v = this._getField(row, field);
      if (v === null || v === undefined || v === '') continue;
      const key = String(v).toLowerCase();
      if (!seen.has(key)) seen.set(key, v);
    }
    return [...seen.values()]
      .sort((a, b) => String(a).localeCompare(String(b), 'vi'))
      .map(v => ({ value: v, name: v }));
  }

  _mountMultiEditors(key, isNew) {
    const rowSel = isNew ? '.apx-row-new' : '.apx-row-editing';
    const row = this._$tbody.querySelector(rowSel);
    if (!row) return;

    row.querySelectorAll('.apx-multi-combo[data-field], .apx-rich-editor[data-field]').forEach(div => {
      const field = div.dataset.field;
      const col = this._cols.find(c => c.field === field);
      if (!col) return;

      const editorType = div.dataset.editorType || 'multiselect'; // .apx-multi-combo cũ = multiselect
      const instanceKey = `${field}:${isNew ? 'new' : key}`;
      if (this._multiInstances[instanceKey]) {
        try { this._multiInstances[instanceKey].destroy(); } catch(e) {}
        delete this._multiInstances[instanceKey];
      }

      const eOpts = col.editorOptions || {};
      // Với editorType 'autocomplete' + editorOptions.deriveFromColumn (hoặc
      // deriveFromField chỉ định field khác), dataSource KHÔNG khai tĩnh mà
      // được tự tính từ chính dữ liệu grid đang có: quét this._state.allData,
      // lấy các giá trị duy nhất của field đó. Không cần bảng lookup/DB —
      // gõ "zone1" nếu đã tồn tại trong list hiện tại thì gợi ý chọn lại,
      // chưa có thì cho thêm mới (dùng cơ chế allowCustomValue có sẵn của
      // AutoComplete). Danh sách được tính lại MỖI LẦN mở ô edit nên luôn
      // phản ánh đúng dữ liệu hiện tại của bảng (kể cả giá trị vừa lưu).
      const derivedField = eOpts.deriveFromField || (eOpts.deriveFromColumn ? field : null);
      const rowBuffer = isNew ? this._state.newRowBuffer : this._state.editBuffer;
      const dataSource = derivedField
        ? this._deriveColumnValues(derivedField)
        : resolveDynamicDataSource({ dataSource: eOpts.dataSource ?? col.lookup?.dataSource }, rowBuffer);
      const valueExpr = eOpts.valueExpr ?? col.lookup?._vExpr ?? col.lookup?.valueExpr ?? 'value';
      const displayExpr = eOpts.displayExpr ?? col.lookup?._dExpr ?? col.lookup?.displayExpr ?? 'name';

      const writeBack = (val) => {
        const buf = isNew ? this._state.newRowBuffer : this._state.editBuffer;
        if (buf) this._setField(buf, field, val);
      };

      let instance;

      if (editorType === 'tagbox') {
        const initialVal = JSON.parse(div.dataset.initial || '[]');
        instance = new ApexGridV2.TagBox(div, {
          dataSource, valueExpr, displayExpr,
          value: initialVal,
          placeholder: eOpts.placeholder || 'Chọn...',
          searchEnabled: eOpts.searchEnabled !== false,
          onValueChanged: (e) => writeBack(e.value),
        });
        instance._currentValue = [...initialVal];

      } else if (editorType === 'autocomplete') {
        const initialVal = JSON.parse(div.dataset.initial || 'null');
        instance = new ApexGridV2.AutoComplete(div, {
          dataSource, valueExpr, displayExpr,
          value: initialVal,
          placeholder: eOpts.placeholder || 'Gõ để tìm...',
          allowCustomValue: eOpts.allowCustomValue !== false,
          showClearButton: eOpts.showClearButton !== false,
          onValueChanged: (e) => writeBack(e.value),
        });
        instance._currentValue = initialVal;

      } else {
        // multiselect (hành vi cũ, giữ nguyên) — ComboBox multi + nút Áp dụng
        const initialVal = JSON.parse(div.dataset.initial || '[]');
        instance = new ApexGridV2.ComboBox(div, {
          dataSource, valueExpr, displayExpr,
          value: initialVal,
          multiSelect: true,
          multiSelectOptions: {
            showCheckboxes: true,
            showConfirm: true,
            confirmText: eOpts.confirmText || 'Áp dụng',
            cancelText: eOpts.cancelText || 'Hủy',
            placeholder: eOpts.placeholder || 'Chọn...',
          },
          onConfirm: (e) => {
            let vals = (e.values || []).filter(v => v && v !== '');
            if (typeof col.lookup?.onSelectionChange === 'function') {
              const result = col.lookup.onSelectionChange(vals, rowBuffer) || {};
              if (Array.isArray(result.value)) {
                vals = result.value;
                instance.setValue?.(vals, true);
              }
              if (result.message) Toast.warning(result.message);
            }
            instance._currentValue = vals;
            writeBack(vals);
          },
        });
        instance._currentValue = [...initialVal];
      }

      this._multiInstances[instanceKey] = instance;
    });
  }

  _cleanupMultiEditors(key, isNew) {
    const prefix = isNew ? 'new' : String(key);
    Object.keys(this._multiInstances).forEach(k => {
      if (k.endsWith(':' + prefix)) {
        try { this._multiInstances[k].destroy(); } catch(e) {}
        delete this._multiInstances[k];
      }
    });
  }

  // ═══════════════════════════════════════════════════════════
  // IMPORT CLIPBOARD SUPPORT
  // ═══════════════════════════════════════════════════════════

}

// ── ApexGrid.selection.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ApexGrid.selection.js
 */
/**
 * ApexGrid v2.0 — ApexGrid.selection.js
 * Mixin: chọn nhiều dòng bằng checkbox (select/deselect/clear, header tri-state).
 * Được gắn vào ApexGrid.prototype bởi ApexGrid.js (xem mixin() trong _gridUtils.js).
 */

class ApexGridSelectionMixin {
  _updateDeleteSelectedButton() {
    if (!this.opts.allowSelectedDeleting) return;
    
    const deleteSelectedBtn = this._$toolbar.querySelector('[data-action="delete-selected"]');
    if (!deleteSelectedBtn) return;
    
    // Show button only when rows are selected
    const hasSelection = this._state.selectedKeys.size > 0;
    deleteSelectedBtn.style.display = hasSelection ? 'inline-flex' : 'none';
    
    // Update button text with selected count
    if (hasSelection) {
      deleteSelectedBtn.innerHTML = `🗑 Xóa ${this._state.selectedKeys.size} dòng đã chọn`;
    }
  }

  // ── Delete Selected Rows ───────────────────────────────
  _updateHeaderCheckbox() {
    if (!this.opts.allowSelection) return;
    const allCb = this._$thead.querySelector('.apx-sel-all');
    if (allCb) {
      const someChecked = this._state.displayData.some(r =>
        this._state.selectedKeys.has(String(this._getField(r, this.opts.keyField)))
      );
      const allChecked = this._state.displayData.length > 0
        && this._state.displayData.every(r =>
            this._state.selectedKeys.has(String(this._getField(r, this.opts.keyField)))
          );
      allCb.indeterminate = someChecked && !allChecked;
    }
  }

  // ── Helpers ────────────────────────────────────────────
  getSelectedRows() {
    return this._state.allData.filter(r =>
      this._state.selectedKeys.has(String(this._getField(r, this.opts.keyField)))
    );
  }

  // Add a new row with provided data
  selectRow(key) {
    if (key === undefined || key === null) {
      // Select all
      this._state.allData.forEach(r => {
        this._state.selectedKeys.add(String(this._getField(r, this.opts.keyField)));
      });
    } else {
      this._state.selectedKeys.add(String(key));
    }
    this._renderBody();
    this.opts.onSelectionChanged?.(this._state.selectedKeys.size);
  }

  // Deselect row by key
  deselectRow(key) {
    if (key === undefined || key === null) {
      // Deselect all
      this._state.selectedKeys.clear();
    } else {
      this._state.selectedKeys.delete(String(key));
    }
    this._renderBody();
    this.opts.onSelectionChanged?.(this._state.selectedKeys.size);
  }

  // Clear all selection and refresh UI (footer + body)
  clearSelection() {
    this._state.selectedKeys.clear();
    this._renderBody();
    this._renderFooter();
    this.opts.onSelectionChanged?.(this.getSelectedRows());
  }

  // Get row by key
}

// ── ApexGrid.importExport.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ApexGrid.importExport.js
 */
/**
 * ApexGrid v2.0 — ApexGrid.importExport.js
 * Mixin: exportCSV, ColumnChooser, import dữ liệu từ clipboard (paste Excel).
 * Được gắn vào ApexGrid.prototype bởi ApexGrid.js (xem mixin() trong _gridUtils.js).
 */


class ApexGridImportExportMixin {
  exportCSV(filename) {
    const fname = filename || `export_${new Date().toISOString().split('T')[0]}.csv`;
    const BOM   = '\uFEFF';
    const hdr   = this._cols.map(c => `"${c.caption}"`).join(',');
    const rows  = this._state.allData.map(row =>
      this._cols.map(col => {
        let val = this._getField(row, col.field);
        if (col.lookup?._resolved) val = DataSource.getLookupDisplay(val, col.lookup);
        return `"${String(val ?? '').replace(/"/g,'""')}"`;
      }).join(',')
    );
    const csv   = BOM + [hdr, ...rows].join('\r\n');
    const blob  = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link  = document.createElement('a');
    link.href   = URL.createObjectURL(blob);
    link.download = fname;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  // ── Header Checkbox Update ─────────────────────────────
  _openColumnChooser() {
    // ColumnChooser is already in the bundle, use directly
    if (typeof ColumnChooser !== 'undefined') {
      const chooser = new ColumnChooser(this, { title: 'Chọn cột hiển thị' });
      chooser.open();
    } else {
      console.error('ColumnChooser not found in bundle');
    }
  }

  // ═══════════════════════════════════════════════════════════
  // MULTiselect EDITOR SUPPORT
  // ═══════════════════════════════════════════════════════════
  
  _openImportClipboard() {
    const L = this.opts.lang;
    const editableCols = this._cols.filter(c => c.allowEdit !== false);
    
    // Build dialog HTML
    const dialogHtml = `
      <div class="apx-import-dialog-overlay" data-role="import-overlay" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center;">
        <div class="apx-import-dialog" style="background:#fff;border-radius:8px;max-width:900px;width:90%;max-height:85vh;display:flex;flex-direction:column;box-shadow:0 4px 20px rgba(0,0,0,0.3);">
          <div style="padding:16px 20px;border-bottom:1px solid #e0e0e0;display:flex;align-items:center;justify-content:between;">
            <h3 style="margin:0;font-size:18px;font-weight:600;color:#333;">${L.importClipboardTitle}</h3>
            <button data-action="import-close" style="margin-left:auto;background:none;border:none;font-size:24px;cursor:pointer;color:#666;padding:0 8px;">×</button>
          </div>
          <div style="padding:20px;overflow-y:auto;flex:1;">
            <p style="margin:0 0 12px 0;color:#666;font-size:14px;">${L.importClipboardHint}</p>
            <textarea data-role="import-textarea" style="width:100%;min-height:120px;border:1px solid #ccc;border-radius:4px;padding:12px;font-family:monospace;font-size:13px;resize:vertical;box-sizing:border-box;" placeholder="Paste Excel data here (Ctrl+V)..."></textarea>
            <div data-role="import-preview" style="margin-top:16px;border:1px solid #e0e0e0;border-radius:4px;overflow:hidden;">
              <div style="padding:12px;text-align:center;color:#999;">${L.importClipboardEmpty}</div>
            </div>
          </div>
          <div style="padding:16px 20px;border-top:1px solid #e0e0e0;display:flex;gap:12px;justify-content:flex-end;">
            <button data-action="import-cancel" class="apx-btn apx-btn-ghost" style="padding:8px 16px;border:1px solid #ccc;background:#fff;border-radius:4px;cursor:pointer;">${L.importClipboardCancel}</button>
            <button data-action="import-submit" class="apx-btn apx-btn-primary" disabled style="padding:8px 16px;border:none;background:#1976d2;color:#fff;border-radius:4px;cursor:not-allowed;">${L.importClipboardSubmit.replace('{n}', '0')}</button>
          </div>
        </div>
      </div>`;

    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = dialogHtml;
    const overlay = tempDiv.firstElementChild;
    document.body.appendChild(overlay);
    this._$importOverlay = overlay;

    const textarea = overlay.querySelector('[data-role="import-textarea"]');
    const preview = overlay.querySelector('[data-role="import-preview"]');
    const submitBtn = overlay.querySelector('[data-action="import-submit"]');
    
    let parsedRows = [];
    let currentPage = 1;
    const rowsPerPage = 10;

    const parseClipboard = () => {
      const text = textarea.value.trim();
      parsedRows = [];
      
      if (!text) {
        preview.innerHTML = `<div style="padding:12px;text-align:center;color:#999;">${L.importClipboardEmpty}</div>`;
        submitBtn.disabled = true;
        submitBtn.style.cursor = 'not-allowed';
        submitBtn.textContent = L.importClipboardSubmit.replace('{n}', '0');
        return;
      }

      const lines = text.split(/\r?\n/).filter(line => line.trim());
      
      lines.forEach((line, lineIdx) => {
        const cells = line.split('\t');
        const row = {};
        let hasError = false;

        editableCols.forEach((col, colIdx) => {
          const rawVal = cells[colIdx] !== undefined ? cells[colIdx].trim() : '';
          
          if (colIdx >= cells.length && cells.length < editableCols.length) {
            hasError = true;
          }

          // Type conversion - handle empty values properly
          if (col.dataType === 'number' || col.dataType === 'currency') {
            row[col.field] = rawVal === '' ? 0 : (isNaN(Number(rawVal)) ? 0 : Number(rawVal));
          } else if (col.dataType === 'boolean') {
            row[col.field] = rawVal === '' ? false : (rawVal === 'true' || rawVal === '1' || rawVal === 'TRUE');
          } else if (col.dataType === 'date' || col.dataType === 'datetime') {
            row[col.field] = rawVal === '' ? null : rawVal;
          } else {
            // String fields: empty string → null (to avoid JSON deserialization issues with List properties)
            row[col.field] = rawVal === '' ? null : rawVal;
          }
        });

        parsedRows.push({ data: row, hasError, lineIdx });
      });

      renderPreview();
    };

    const renderPreview = () => {
      if (parsedRows.length === 0) {
        preview.innerHTML = `<div style="padding:12px;text-align:center;color:#999;">${L.importClipboardEmpty}</div>`;
        submitBtn.disabled = true;
        submitBtn.style.cursor = 'not-allowed';
        submitBtn.textContent = L.importClipboardSubmit.replace('{n}', '0');
        return;
      }

      const totalPages = Math.max(1, Math.ceil(parsedRows.length / rowsPerPage));
      currentPage = Math.min(currentPage, totalPages);
      const start = (currentPage - 1) * rowsPerPage;
      const pageRows = parsedRows.slice(start, start + rowsPerPage);

      let html = '<div style="overflow-x:auto;">';
      html += '<table style="width:100%;border-collapse:collapse;font-size:13px;">';
      html += '<thead style="background:#f5f5f5;">';
      html += '<tr>';
      editableCols.forEach(col => {
        html += `<th style="border:1px solid #e0e0e0;padding:8px;text-align:left;font-weight:600;color:#333;">${esc(col.caption)}</th>`;
      });
      html += '</tr></thead><tbody>';

      pageRows.forEach((rowObj, idx) => {
        const bg = rowObj.hasError ? 'background:#fff9c4;' : '';
        const title = rowObj.hasError ? 'title="Thiếu dữ liệu"' : '';
        html += `<tr style="${bg}" ${title}>`;
        editableCols.forEach(col => {
          const val = rowObj.data[col.field];
          html += `<td style="border:1px solid #e0e0e0;padding:8px;">${esc(val ?? '')}</td>`;
        });
        html += '</tr>';
      });

      html += '</tbody></table></div>';

      if (totalPages > 1) {
        html += `<div style="display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;border-top:1px solid #e0e0e0;background:#fafafa;">`;
        html += `<button data-page="prev" ${currentPage===1?'disabled style="opacity:0.5;cursor:not-allowed"':''} style="padding:4px 12px;border:1px solid #ccc;background:#fff;border-radius:4px;cursor:pointer;">${L.prev}</button>`;
        html += `<span style="font-size:13px;color:#666;">Trang ${currentPage}/${totalPages}</span>`;
        html += `<button data-page="next" ${currentPage===totalPages?'disabled style="opacity:0.5;cursor:not-allowed"':''} style="padding:4px 12px;border:1px solid #ccc;background:#fff;border-radius:4px;cursor:pointer;">${L.next}</button>`;
        html += '</div>';
      }

      const validCount = parsedRows.filter(r => !r.hasError).length;
      preview.innerHTML = html;
      
      // Bind pager
      preview.querySelectorAll('[data-page]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (btn.dataset.page === 'prev') currentPage--;
          else currentPage++;
          renderPreview();
        });
      });

      const hasValidRows = validCount > 0;
      submitBtn.disabled = !hasValidRows;
      submitBtn.style.cursor = hasValidRows ? 'pointer' : 'not-allowed';
      submitBtn.textContent = L.importClipboardSubmit.replace('{n}', String(validCount));
    };

    // Debounced input handler
    const debouncedParse = debounce(parseClipboard, 300);
    textarea.addEventListener('input', debouncedParse);

    // Submit handler
    const handleSubmit = () => {
      const validRows = parsedRows.filter(r => !r.hasError).map(r => r.data);
      if (validRows.length === 0) return;
      
      this.opts.onRowsSaved?.(validRows, 'create');
      closeDialog();
    };

    // Close handler
    const closeDialog = () => {
      overlay.remove();
      this._$importOverlay = null;
      document.removeEventListener('keydown', onEsc);
    };

    // Escape key handler
    const onEsc = (e) => {
      if (e.key === 'Escape') closeDialog();
    };
    document.addEventListener('keydown', onEsc);

    // Bind button clicks
    overlay.querySelector('[data-action="import-close"]').addEventListener('click', closeDialog);
    overlay.querySelector('[data-action="import-cancel"]').addEventListener('click', closeDialog);
    overlay.querySelector('[data-action="import-submit"]').addEventListener('click', handleSubmit);
    
    // Click overlay to close
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeDialog();
    });

    // Show dialog and focus textarea
    overlay.style.display = 'flex';
    setTimeout(() => textarea.focus(), 50);
  }

}

// ── ApexGrid.modes.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ApexGrid.modes.js
 */
/**
 * ApexGrid v2.0 — ApexGrid.modes.js
 * Các chế độ hoạt động tuỳ chọn của grid:
 *
 *   - virtualScrolling: true   → chỉ render các dòng nằm trong vùng nhìn
 *                                thấy (dữ liệu local, cần opts.height)
 *   - editMode: 'cell'         → bấm vào ô để sửa đúng ô đó; Enter / bấm ra
 *                                ngoài → lưu ngay, Esc → huỷ
 *   - editMode: 'batch'        → sửa từng ô như 'cell' nhưng thay đổi được
 *                                gom lại; bấm "Lưu thay đổi" để gửi 1 lần
 *   - allowRowDrag: true       → kéo-thả dòng để sắp xếp lại thứ tự
 *                                (dữ liệu local, khi không sort)
 *
 * Mixin này được copy vào ApexGrid.prototype (xem cuối ApexGrid.js).
 */

// Popup của editor được gắn vào <body> — bấm vào đó KHÔNG coi là "bấm ra ngoài"
var FLOATING_EDITOR_SEL = '.apx-ddb-popup, .apx-datepicker-popup, #apx-toast-root, .apx-filter-popup';

class ApexGridModesMixin {
  // ══════════════════════════════════════════════════════════
  // Chung
  // ══════════════════════════════════════════════════════════
  _bindModeEvents() {
    // ── Virtual scroll: render lại cửa sổ dòng khi cuộn ──
    this._$tableWrap.addEventListener('scroll', () => {
      if (!this._isVirtual()) return;
      if (this._vsRaf) return;
      this._vsRaf = requestAnimationFrame(() => {
        this._vsRaf = null;
        // Đang sửa dòng → giữ nguyên DOM (tránh mất editor / dữ liệu đang gõ)
        if (this._state.editingKey !== null || this._state.newRowBuffer) return;
        const { start, end } = this._vsRange();
        if (start !== this._vsStart || end !== this._vsEnd) this._renderBody();
      });
    }, { passive: true });

    // ── onCellClick + cell / batch editing ──
    this._$tbody.addEventListener('click', e => {
      this._fireCellClick(e);
      this._onCellModeClick(e);
    });
    this._$tbody.addEventListener('keydown', e => {
      if (!this._isCellEditMode() || this._state.editingKey === null) return;
      if (!e.target.closest('.apx-row-editing')) return;
      if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
        e.preventDefault();
        this._commitCellEdit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this._cancelEdit();
      }
    });
    this._cellOutsideHandler = e => {
      if (!this._isCellEditMode() || this._state.editingKey === null) return;
      if (e.target.closest?.('.apx-row-editing')) return;
      if (e.target.closest?.(FLOATING_EDITOR_SEL)) return;
      // Bấm vào 1 ô dữ liệu khác của grid → _onCellModeClick tự commit rồi
      // mở ô mới; ở đây chỉ xử lý bấm ra ngoài vùng dữ liệu.
      if (this._$tbody.contains(e.target) && e.target.closest('td[data-field]')) return;
      this._commitCellEdit();
    };
    document.addEventListener('mousedown', this._cellOutsideHandler, true);

    // ── Batch toolbar ──
    this._$toolbar.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'batch-save')   this.saveChanges();
      if (btn.dataset.action === 'batch-cancel') this.cancelChanges();
    });

    // ── Row drag ──
    this._bindRowDrag();
  }

  _unbindModeEvents() {
    if (this._cellOutsideHandler) {
      document.removeEventListener('mousedown', this._cellOutsideHandler, true);
      this._cellOutsideHandler = null;
    }
    if (this._vsRaf) { cancelAnimationFrame(this._vsRaf); this._vsRaf = null; }
  }

  // ══════════════════════════════════════════════════════════
  // Virtual scrolling
  // ══════════════════════════════════════════════════════════
  /** true khi đang render ảo (local data + opts.height) */
  _isVirtual() {
    if (!this.opts.virtualScrolling) return false;
    if (this._isRemoteOps()) {
      this._warnOnce('vs-remote', '[ApexGrid] virtualScrolling không áp dụng khi remoteOperations=true → dùng phân trang.');
      return false;
    }
    if (!this.opts.height) {
      this._warnOnce('vs-height', '[ApexGrid] virtualScrolling cần opts.height (vd "500px") → dùng phân trang.');
      return false;
    }
    return true;
  }

  _warnOnce(id, msg) {
    this._warned ??= new Set();
    if (this._warned.has(id)) return;
    this._warned.add(id);
    console.warn(msg);
  }

  _vsRowHeight() { return this._vsMeasuredH || this.opts.rowHeight || 38; }

  _vsRange() {
    const total  = this._state.displayData.length;
    const rowH   = this._vsRowHeight();
    const wrap   = this._$tableWrap;
    const thead  = this._$thead?.offsetHeight || 0;
    const buffer = this.opts.virtualBuffer ?? 10;
    const top    = Math.max(0, wrap.scrollTop - thead);
    const viewH  = wrap.clientHeight || 600;
    const start  = Math.max(0, Math.floor(top / rowH) - buffer);
    const end    = Math.min(total, Math.ceil((top + viewH) / rowH) + buffer);
    return { start, end };
  }

  _spacerRow(height) {
    if (height <= 0) return '';
    const span = this._$thead?.querySelector('tr')?.children.length || this._cols.length + 3;
    return `<tr class="apx-vs-spacer" aria-hidden="true"><td colspan="${span}" style="height:${height}px;padding:0;border:0"></td></tr>`;
  }

  _renderBodyVirtual() {
    const s     = this._state;
    const rowH  = this._vsRowHeight();
    const { start, end } = this._vsRange();
    this._vsStart = start;
    this._vsEnd   = end;

    let html = '';
    if (s.newRowBuffer) html += this._rowEditing(s.newRowBuffer, null, true);
    html += this._spacerRow(start * rowH);
    for (let idx = start; idx < end; idx++) {
      const row = s.displayData[idx];
      const key = this._getField(row, this.opts.keyField);
      const isEditing = s.editingKey !== null && String(s.editingKey) === String(key);
      const alt = this.opts.rowAlternate && idx % 2 !== 0 ? ' apx-row-alt' : '';
      html += isEditing ? this._rowEditing(s.editBuffer, key, false) : this._rowData(row, key, idx, alt);
    }
    html += this._spacerRow((s.displayData.length - end) * rowH);
    this._$tbody.innerHTML = html;

    // Đo chiều cao thật của 1 dòng (density/CSS có thể khác opts.rowHeight)
    // → hiệu chỉnh 1 lần để thanh cuộn và vị trí spacer khớp.
    if (!this._vsMeasuredH) {
      const first = this._$tbody.querySelector('tr.apx-row:not(.apx-row-new)');
      const h = first?.getBoundingClientRect().height;
      if (h && Math.abs(h - rowH) > 1) {
        this._vsMeasuredH = h;
        return this._renderBodyVirtual();
      }
    }
    this._syncFrozenPositions();
  }

  /** Cuộn tới dòng theo key (virtual) — tiện cho API ngoài */
  scrollToRow(key) {
    const idx = this._state.displayData.findIndex(r => String(this._getField(r, this.opts.keyField)) === String(key));
    if (idx < 0) return false;
    if (this._isVirtual()) {
      this._$tableWrap.scrollTop = idx * this._vsRowHeight();
      this._renderBody();
    } else {
      this._$tbody.querySelector(`.apx-row[data-key="${cssEsc(key)}"]`)?.scrollIntoView?.({ block: 'nearest' });
    }
    return true;
  }

  // ══════════════════════════════════════════════════════════
  // Cell / batch editing
  // ══════════════════════════════════════════════════════════
  _isCellEditMode() {
    return (this.opts.editMode === 'cell' || this.opts.editMode === 'batch')
      && this.opts.allowEditing && this.opts.editType !== 'form';
  }
  _isBatchMode() { return this.opts.editMode === 'batch' && this.opts.editType !== 'form'; }

  /** Cột có được render editor không (cell mode: chỉ ô đang sửa) */
  _isColEditable(col, isNew) {
    if (!col.allowEdit) return false;
    if (isNew) return true;
    const f = this._state.editingField;
    return !f || f === col.field;
  }

  /** opts.onCellClick({ row, key, field, value, column, event }) */
  _fireCellClick(e) {
    if (typeof this.opts.onCellClick !== 'function') return;
    if (e.target.closest('[data-action], .apx-row-editing, .apx-row-new')) return;
    const td = e.target.closest('td[data-field]');
    const tr = e.target.closest('.apx-row[data-key]');
    if (!td || !tr) return;
    const row = this._findRow(tr.dataset.key);
    if (!row) return;
    const field = td.dataset.field;
    this.opts.onCellClick({
      row, key: tr.dataset.key, field,
      value: this._getField(row, field),
      column: this._cols.find(c => c.field === field) || null,
      event: e,
    });
  }

  _onCellModeClick(e) {
    if (!this._isCellEditMode()) return;
    if (e.target.closest('[data-action], .apx-sel-row, .apx-row-editing, .apx-row-new')) return;
    const td = e.target.closest('td[data-field]');
    const tr = e.target.closest('.apx-row[data-key]');
    if (!td || !tr) return;
    const col = this._cols.find(c => c.field === td.dataset.field);
    if (!col || !col.allowEdit) return;
    const key = tr.dataset.key;

    if (this._state.editingKey !== null) {
      const pendingAjax = !this._isBatchMode() && this.opts.editAjax?.updateUrl;
      this._commitCellEdit();
      // Lưu qua AJAX là bất đồng bộ — đợi xong mới cho mở ô khác
      if (pendingAjax) return;
    }
    this._startCellEdit(key, col.field);
  }

  _startCellEdit(key, field) {
    const row = this._findRow(key);
    if (!row) return;
    this._state.editingField = field;
    this._startEdit(key);                       // dùng lại luồng inline edit
    setTimeout(() => {
      let ed = this._$tbody.querySelector(`.apx-row-editing [data-field="${cssEsc(field)}"]`);
      if (ed && !/^(INPUT|SELECT|TEXTAREA)$/.test(ed.tagName)) ed = ed.querySelector('input, select, textarea');
      ed?.focus();
      ed?.select?.();
    }, 40);
  }

  /** Kết thúc ô đang sửa: batch → ghi tạm; cell → lưu như nút ✓ */
  _commitCellEdit() {
    const key = this._state.editingKey;
    if (key === null) return;
    const original = this._findRow(key);
    const buf      = this._state.editBuffer;
    // Không đổi gì → chỉ đóng editor, không gọi lưu
    if (original && buf && JSON.stringify(original) === JSON.stringify(buf)) {
      this._cancelEdit();
      return;
    }
    this._saveEdit(key);
  }

  // ── Batch ──────────────────────────────────────────────
  /** Gọi từ _saveEdit khi editMode='batch': cập nhật local, chưa gửi đi */
  _stageBatchEdit(key) {
    const buf = this._state.editBuffer;
    const idx = this._state.allData.findIndex(r => String(this._getField(r, this.opts.keyField)) === String(key));
    this._cleanupMultiEditors(key, false);
    if (idx !== -1) {
      this._batchChanges ??= new Map();
      const k = String(key);
      if (!this._batchChanges.has(k)) {
        this._batchChanges.set(k, { original: JSON.parse(JSON.stringify(this._state.allData[idx])) });
      }
      this._state.allData[idx] = buf;
      // Sửa xong mà trùng bản gốc → không còn là thay đổi
      if (JSON.stringify(this._batchChanges.get(k).original) === JSON.stringify(buf)) {
        this._batchChanges.delete(k);
      }
    }
    this._state.editingKey   = null;
    this._state.editBuffer   = null;
    this._state.editingField = null;
    this._applyAndRender();
    this._updateBatchToolbar();
  }

  hasChanges() { return !!this._batchChanges?.size; }

  /** Danh sách dòng đã sửa (batch) */
  getChanges() {
    if (!this._batchChanges) return [];
    return [...this._batchChanges.keys()].map(k => ({ key: k, data: this._findRow(k) })).filter(c => c.data);
  }

  /**
   * Gửi toàn bộ thay đổi (batch). Thứ tự ưu tiên:
   *   1. dataSource.store.update(key, row) cho từng dòng (CustomStore)
   *   2. editAjax.updateUrl — PUT từng dòng
   *   3. opts.onRowsSaved(rows, 'update') — 1 lần cho cả lô
   *   4. opts.onRowSaved(row, 'update') — từng dòng
   * Thành công → xoá danh sách thay đổi. Lỗi → giữ lại để thử lưu lại.
   */
  saveChanges() {
    if (this._state.editingKey !== null) this._commitCellEdit();
    const changes = this.getChanges();
    if (!changes.length) return Promise.resolve([]);
    const rows = changes.map(c => c.data);
    const editAjax = this.opts.editAjax;

    let run;
    if (this._ds?.hasStore?.()) {
      run = () => Promise.all(changes.map(c => this._ds.updateRemote(c.key, c.data)));
    } else if (editAjax?.updateUrl) {
      run = () => Promise.all(changes.map(c => {
        const url = typeof editAjax.updateUrl === 'function' ? editAjax.updateUrl(c.data) : `${editAjax.updateUrl}/${c.key}`;
        return fetch(url, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', ...editAjax.headers },
          body: JSON.stringify(c.data),
        }).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json().catch(() => c.data); });
      }));
    } else if (typeof this.opts.onRowsSaved === 'function') {
      run = () => this.opts.onRowsSaved(rows, 'update');
    } else {
      run = () => Promise.all(rows.map(r => this.opts.onRowSaved?.(r, 'update')));
    }

    this._setLoading(true, this.opts.lang.saving || null);
    let result;
    try { result = run(); } catch (err) { result = Promise.reject(err); }
    return Promise.resolve(result)
      .then(res => {
        this._batchChanges.clear();
        this._applyAndRender();
        this._updateBatchToolbar();
        if (this._ds?.hasStore?.()) rows.forEach(r => this.opts.onRowSaved?.(r, 'update'));
        editAjax?.updateUrl && editAjax.onSuccess?.('update', rows);
        return res;
      })
      .catch(err => {
        if (editAjax?.updateUrl) editAjax.onError?.('update', err);
        this.opts.onError?.(err);
        throw err;
      })
      .finally(() => this._setLoading(false));
  }

  /** Huỷ mọi thay đổi chưa lưu (batch) — khôi phục dữ liệu gốc */
  cancelChanges() {
    if (this._state.editingKey !== null) this._cancelEdit();
    if (!this._batchChanges?.size) return;
    this._batchChanges.forEach(({ original }, k) => {
      const idx = this._state.allData.findIndex(r => String(this._getField(r, this.opts.keyField)) === k);
      if (idx !== -1) this._state.allData[idx] = original;
    });
    this._batchChanges.clear();
    this._applyAndRender();
    this._updateBatchToolbar();
  }

  _updateBatchToolbar() {
    const n = this._batchChanges?.size || 0;
    const saveBtn   = this._$toolbar.querySelector('[data-action="batch-save"]');
    const cancelBtn = this._$toolbar.querySelector('[data-action="batch-cancel"]');
    if (saveBtn) {
      saveBtn.style.display = n ? '' : 'none';
      saveBtn.textContent = `💾 ${this.opts.lang.saveChanges || 'Lưu thay đổi'} (${n})`;
    }
    if (cancelBtn) cancelBtn.style.display = n ? '' : 'none';
  }

  _isRowModified(key) { return !!this._batchChanges?.has(String(key)); }

  // ══════════════════════════════════════════════════════════
  // Row drag & drop
  // ══════════════════════════════════════════════════════════
  _canRowDrag() {
    return !!this.opts.allowRowDrag
      && !this._isRemoteOps()
      && !this._state.sort.length
      && this._state.editingKey === null
      && !this._state.newRowBuffer;
  }

  /** Thuộc tính thêm cho <tr> dữ liệu (draggable + class đã sửa) */
  _rowExtraAttrs(key) {
    return this._canRowDrag() ? ' draggable="true"' : '';
  }
  _rowExtraClass(key) {
    let cls = '';
    if (this._isRowModified(key)) cls += ' apx-row-modified';
    if (this._canRowDrag()) cls += ' apx-row-draggable';
    return cls;
  }

  _bindRowDrag() {
    const tbody = this._$tbody;
    let dragKey = null;
    const clearMarks = () => tbody.querySelectorAll('.apx-drop-before, .apx-drop-after')
      .forEach(el => el.classList.remove('apx-drop-before', 'apx-drop-after'));

    tbody.addEventListener('dragstart', e => {
      if (!this._canRowDrag()) return;
      const tr = e.target.closest?.('.apx-row[data-key]');
      if (!tr) return;
      dragKey = tr.dataset.key;
      tr.classList.add('apx-row-dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', dragKey); } catch (_) { /* IE */ }
    });
    tbody.addEventListener('dragover', e => {
      if (dragKey === null) return;
      const tr = e.target.closest('.apx-row[data-key]');
      if (!tr || tr.dataset.key === dragKey) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const r = tr.getBoundingClientRect();
      const after = e.clientY > r.top + r.height / 2;
      clearMarks();
      tr.classList.add(after ? 'apx-drop-after' : 'apx-drop-before');
    });
    tbody.addEventListener('dragleave', e => {
      if (!tbody.contains(e.relatedTarget)) clearMarks();
    });
    tbody.addEventListener('drop', e => {
      if (dragKey === null) return;
      const tr = e.target.closest('.apx-row[data-key]');
      e.preventDefault();
      if (tr && tr.dataset.key !== dragKey) {
        const after = tr.classList.contains('apx-drop-after');
        this.moveRow(dragKey, tr.dataset.key, after ? 'after' : 'before');
      }
      clearMarks();
    });
    tbody.addEventListener('dragend', () => {
      tbody.querySelector('.apx-row-dragging')?.classList.remove('apx-row-dragging');
      clearMarks();
      dragKey = null;
    });
  }

  /**
   * Di chuyển dòng `fromKey` tới trước/sau dòng `toKey` (local data).
   * Gọi opts.onRowReordered({ row, fromIndex, toIndex, data }).
   */
  moveRow(fromKey, toKey, position = 'before') {
    const data = this._state.allData;
    const keyOf = r => String(this._getField(r, this.opts.keyField));
    const from = data.findIndex(r => keyOf(r) === String(fromKey));
    if (from === -1) return false;
    const [row] = data.splice(from, 1);
    let to = data.findIndex(r => keyOf(r) === String(toKey));
    if (to === -1) { data.splice(from, 0, row); return false; }
    if (position === 'after') to += 1;
    data.splice(to, 0, row);
    // Giữ mảng dataSource gốc cùng thứ tự (refresh() đọc lại từ đây)
    if (Array.isArray(this.opts.dataSource) && this.opts.dataSource !== data) {
      this.opts.dataSource.splice(0, this.opts.dataSource.length, ...data);
    }
    this._applyAndRender();
    this.opts.onRowReordered?.({ row, fromIndex: from, toIndex: to, data: [...data] });
    return true;
  }
}

// ── ApexGrid.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ApexGrid.js
 */
/**
 * ApexGrid v2.0 — ApexGrid.js
 * Orchestrator chính: constructor, lifecycle (render/refresh/destroy),
 * data ingestion, filter popup manager, public API cốt lõi.
 *
 * Các nhóm logic khác đã được tách sang:
 *   - ApexGrid.rendering.js     (render header/body/footer, frozen columns)
 *   - ApexGrid.events.js        (bind DOM events, sort, column resize, drag-pan)
 *   - ApexGrid.editing.js       (CRUD: edit/add/delete row, edit form, multi-editors)
 *   - ApexGrid.selection.js     (checkbox selection: select/deselect/clear)
 *   - ApexGrid.importExport.js (export CSV, column chooser, import từ clipboard)
 *
 * Mỗi module export 1 "mixin class"; method của nó được copy sang
 * ApexGrid.prototype bằng helper mixin() ở cuối file này.
 */











/** Bỏ tag HTML + giải mã các entity mà esc() sinh ra → text thuần */
function _htmlToText(html) {
  return String(html ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

// ══════════════════════════════════════════════════════════════
// FILTER POPUP MANAGER (DevExpress-style checkbox popup)
// ══════════════════════════════════════════════════════════════
class FilterPopupManager {
  constructor(grid) {
    this.grid = grid;
    this._popup = null;
    this._currentField = null;
    this._pending = new Set();
    this._outsideHandler = e => {
      if (this._popup && !this._popup.contains(e.target) && !e.target.closest('.apx-filter-icon-btn'))
        this.close();
    };
  }

  async open(btn, col) {
    this.close();
    this._currentField = col.field;
    const token = this._openToken = (this._openToken || 0) + 1;

    let items = await this._customItems(col);
    if (token !== this._openToken) return;       // đã mở popup khác trong lúc chờ
    if (!items) items = this._itemsFromData(col);
    this._showPopup(btn, col, items);
  }

  /**
   * Danh sách giá trị khai báo sẵn cho cột (không lấy từ dữ liệu đang có):
   *   col.filterValues: [v1, v2] | [{ value, text }] | fn({ field, column }) → mảng/Promise
   * Khi remoteOperations=true và không khai báo, cột lookup dùng toàn bộ
   * danh sách lookup — vì grid chỉ giữ dữ liệu của trang hiện tại.
   */
  async _customItems(col) {
    let src = col.filterValues;
    if (typeof src === 'function') {
      try { src = await src({ field: col.field, column: col }); }
      catch (err) { console.warn('[ApexGrid] filterValues lỗi:', err); src = null; }
    }
    if (!Array.isArray(src) && this.grid._isRemoteOps() && col.lookup?._resolved) {
      src = col.lookup._resolved.map(d => ({ value: d[col.lookup._vExpr], text: d[col.lookup._dExpr] }));
    }
    if (!Array.isArray(src)) return null;
    return src.map(v => {
      const o   = (v !== null && typeof v === 'object') ? v : { value: v };
      const raw = o.value;
      const key = (raw === null || raw === undefined) ? '__null__' : String(raw);
      const label = String(o.text ?? o.label ?? (raw === null || raw === undefined || raw === '' ? '(Trống)' : raw));
      return { key, raw, label, count: null };
    });
  }

  _itemsFromData(col) {
    const allData  = this.grid._allData;
    const valueMap = new Map();

    allData.forEach(row => {
      const raw = this._getField(row, col.field);
      const key = (raw === null || raw === undefined) ? '__null__' : String(raw);
      let label;
      if (col.lookup?._resolved) {
        label = String(DataSource.getLookupDisplay(raw, col.lookup) ?? raw ?? '(Trống)');
      } else {
        // formatValue trả HTML đã escape → bỏ tag và giải mã entity về text
        // thuần, vì _renderList sẽ esc() lại 1 lần (trước đây "A & B" hiện
        // thành "A &amp; B" do bị escape 2 lần).
        label = raw === null || raw === undefined || raw === '' ? '(Trống)' : _htmlToText(TypeSystem.formatValue(raw, col.dataType || 'string'));
      }
      if (!valueMap.has(key)) valueMap.set(key, { raw, label, count: 0 });
      valueMap.get(key).count++;
    });

    return [...valueMap.entries()]
      .map(([key, v]) => ({ key, ...v }))
      .sort((a, b) => a.label.localeCompare(b.label, 'vi'));
  }

  _showPopup(btn, col, items) {
    const activeSet = this.grid._state.colCheckFilters[col.field];
    this._pending  = activeSet ? new Set(activeSet) : new Set(items.map(i => i.key));
    this._items    = items;

    const popup = document.createElement('div');
    popup.className = 'apx-filter-popup';
    popup.innerHTML = this._html(col);
    document.body.appendChild(popup);
    this._popup = popup;

    this._position(btn);
    this._bindPopup(popup, col, items);
    this._renderList(popup, items, '');

    setTimeout(() => document.addEventListener('mousedown', this._outsideHandler), 30);
    popup.querySelector('.apx-fp-search')?.focus();
  }

  _html(col) {
    return `
      <div class="apx-fp-head">
        <div class="apx-fp-title">${esc(col.caption)}</div>
        <div class="apx-fp-search-wrap">
          <span class="apx-fp-search-icon">🔍</span>
          <input class="apx-fp-search" type="text" placeholder="Tìm trong danh sách..." autocomplete="off">
        </div>
      </div>
      <div class="apx-fp-select-all">
        <label><input type="checkbox" class="apx-fp-all-cb"> <span>(Chọn tất cả)</span></label>
      </div>
      <div class="apx-fp-list"></div>
      <div class="apx-fp-footer">
        <button class="apx-fp-cancel">Hủy</button>
        <button class="apx-fp-ok">OK</button>
      </div>`;
  }

  _position(btn) {
    const rect  = btn.getBoundingClientRect();
    const pw = 240, ph = 340;
    let top  = rect.bottom + 4;
    let left = rect.left;
    if (left + pw > window.innerWidth  - 8) left = Math.max(8, window.innerWidth  - pw - 8);
    if (top  + ph > window.innerHeight - 8) top  = Math.max(8, rect.top - ph - 4);
    this._popup.style.cssText += `top:${top}px;left:${left}px;`;
  }

  _renderList(popup, items, search) {
    const list  = popup.querySelector('.apx-fp-list');
    const allCb = popup.querySelector('.apx-fp-all-cb');
    const vis   = search ? items.filter(i => i.label.toLowerCase().includes(search.toLowerCase())) : items;

    if (!vis.length) {
      list.innerHTML = `<div class="apx-fp-empty">Không tìm thấy</div>`;
      allCb.checked = allCb.indeterminate = false;
      return;
    }

    list.innerHTML = vis.map(item => `
      <label class="apx-fp-item" data-key="${esc(item.key)}">
        <input type="checkbox" class="apx-fp-cb" data-key="${esc(item.key)}" ${this._pending.has(item.key) ? 'checked' : ''}>
        <span class="apx-fp-item-label" title="${esc(item.label)}">${esc(item.label)}</span>
        <span class="apx-fp-item-count">${item.count ?? ''}</span>
      </label>`).join('');

    const checkedCount = vis.filter(i => this._pending.has(i.key)).length;
    allCb.checked = checkedCount === vis.length;
    allCb.indeterminate = checkedCount > 0 && checkedCount < vis.length;
  }

  _bindPopup(popup, col, items) {
    const searchInput = popup.querySelector('.apx-fp-search');
    const allCb = popup.querySelector('.apx-fp-all-cb');

    searchInput.addEventListener('input', () => this._renderList(popup, items, searchInput.value));

    allCb.addEventListener('change', () => {
      const vis = searchInput.value
        ? items.filter(i => i.label.toLowerCase().includes(searchInput.value.toLowerCase()))
        : items;
      if (allCb.checked) vis.forEach(i => this._pending.add(i.key));
      else               vis.forEach(i => this._pending.delete(i.key));
      this._renderList(popup, items, searchInput.value);
    });

    popup.querySelector('.apx-fp-list').addEventListener('change', e => {
      const cb = e.target.closest('.apx-fp-cb');
      if (!cb) return;
      if (cb.checked) this._pending.add(cb.dataset.key);
      else            this._pending.delete(cb.dataset.key);
      const vis = searchInput.value ? items.filter(i => i.label.toLowerCase().includes(searchInput.value.toLowerCase())) : items;
      const cnt = vis.filter(i => this._pending.has(i.key)).length;
      allCb.checked = cnt === vis.length;
      allCb.indeterminate = cnt > 0 && cnt < vis.length;
    });

    popup.querySelector('.apx-fp-ok').addEventListener('click', () => {
      const allKeys = new Set(items.map(i => i.key));
      const allSel  = allKeys.size === this._pending.size && [...allKeys].every(k => this._pending.has(k));
      if (allSel || !this._pending.size) {
        delete this.grid._state.colCheckFilters[col.field];
      } else {
        this.grid._state.colCheckFilters[col.field] = new Set(this._pending);
      }
      this.grid._state.page = 1;
      this.grid._requery();
      this.grid._renderHeaders();
      this.grid._renderFilterChips();
      this.close();
    });

    popup.querySelector('.apx-fp-cancel').addEventListener('click', () => this.close());
    popup.addEventListener('keydown', e => {
      if (e.key === 'Escape') this.close();
      if (e.key === 'Enter' && document.activeElement !== searchInput) popup.querySelector('.apx-fp-ok').click();
    });
  }

  close() {
    this._openToken = (this._openToken || 0) + 1;   // huỷ popup đang chờ dữ liệu
    this._popup?.remove();
    this._popup = null;
    document.removeEventListener('mousedown', this._outsideHandler);
  }

  _getField(row, field) {
    return field.split('.').reduce((o, k) => o?.[k], row);
  }
}

// ══════════════════════════════════════════════════════════════
// APEX GRID — Main Class
// ══════════════════════════════════════════════════════════════
class ApexGrid {
  constructor(container, options = {}) {
    this.container = typeof container === 'string'
      ? document.querySelector(container) : container;
    if (!this.container) throw new Error(`[ApexGrid] Container not found: "${container}"`);

    this.opts = {
      // Data
      dataSource:       null,
      keyField:         'id',
      columns:          null,
      autoColumns:      false,
      excludeFields:    [],

      // Feature keys
      allowEditing:        true,
      allowAdding:         true,
      allowDeleting:       true,
      allowSorting:        true,
      allowMultiSort:      false,  // when true, plain click adds to sort; Shift/Ctrl+click always multi-sorts regardless
      allowSelection:      false,   // bật/tắt cột checkbox select
      allowSelectedDeleting: false, // enable delete selected rows button
      allowFiltering:      true,
      allowFilterPopup:    true,
      allowSearch:         true,
      allowExport:         true,
      allowRefresh:        true,
      allowColumnResize:   true,
      allowColumnChooser:  false,
      importClipboard:     false,
      allowRowDrag:        false,  // kéo-thả dòng (local data, khi không sort) → onRowReordered
      virtualScrolling:    false,  // chỉ render dòng trong viewport (local data, cần height) — tắt phân trang
      virtualBuffer:       10,     // số dòng đệm trên/dưới viewport khi virtualScrolling

      // Editing
      // 'row'   — bấm ✏ để sửa cả dòng, ✓ để lưu (mặc định)
      // 'cell'  — bấm vào ô để sửa ô đó; Enter/bấm ra ngoài lưu ngay, Esc huỷ
      // 'batch' — như 'cell' nhưng gom thay đổi, bấm "Lưu thay đổi" (saveChanges())
      editMode:         'row',     // 'row' | 'cell' | 'batch'
      editType:         'inline',  // 'inline' | 'form' - form shows edit dialog

      // Layout
      height:           null,
      rowHeight:        38,
      rowAlternate:     true,
      showRowNumbers:   false,
      stickyHeader:     true,
      density:          'normal',  // 'compact' | 'normal' | 'comfortable'
      
      // Conditional row formatting
      // rowClassName(row, key, idx) -> string of extra CSS class(es) for the <tr>
      // rowStyle(row, key, idx)     -> CSS string OR style object, e.g. { backgroundColor: '#xxx' }
      rowClassName:     null,
      rowStyle:         null,
      
      // Frozen columns
      freezeSelection:   true,   // Freeze selection column (if allowSelection)
      freezeRowNumbers:  true,   // Freeze row number column (if showRowNumbers)
      freezeActions:     true,   // Freeze action column (if allowEditing/allowDeleting)

      // Pagination
      pageSize:         20,
      pageSizeOptions:  [10, 20, 50, 100],
      showPager:        true,

      // Remote
      // true → paging/sort/filter/search do SERVER xử lý (giống DevExtreme
      // remoteOperations): mỗi lần đổi trang/sort/lọc grid gọi lại load()
      // với skip/take/sort/filter, dùng totalCount server trả về cho pager
      // và KHÔNG lọc/cắt trang lại ở client. Chỉ có tác dụng khi dataSource
      // là URL / {url} / {store}. false (mặc định) → coi dữ liệu server trả
      // về là toàn bộ tập dữ liệu, mọi thao tác làm ở client như trước.
      remoteOperations: false,

      // Persistence
      stateStoreKey:    null,

      // i18n - default lang keys
      _defaultLang: {
        add: '+ Thêm mới', edit: 'Sửa', save: 'Lưu', cancel: 'Hủy', delete: 'Xóa',
        refresh: 'Làm mới', export: 'Xuất CSV', deleteSelected: 'Xóa các dòng đã chọn',
        search: 'Tìm kiếm...', filterPlaceholder: 'Lọc...',
        noData: 'Không có dữ liệu', loading: 'Đang tải...',
        saving: 'Đang lưu...', deleting: 'Đang xóa...',
        saveChanges: 'Lưu thay đổi', cancelChanges: 'Hủy thay đổi',
        confirmDeleteTitle: 'Xác nhận xóa',
        confirmDeleteMsg: 'Bạn có chắc muốn xóa bản ghi này?',
        confirmDeleteSelectedTitle: 'Xác nhận xóa các dòng đã chọn',
        confirmDeleteSelectedMsg: 'Bạn có chắc muốn xóa {0} dòng đã chọn?',
        yes: 'Xóa', no: 'Hủy',
        rowsPerPage: 'Dòng/trang',
        showing: 'Hiển thị', to: '–', of: 'trong', rows: 'dòng',
        prev: '‹', next: '›', first: '«', last: '»',
        newRow: 'Bản ghi mới',
        // Import Clipboard
        importClipboard: '📋 Import',
        importClipboardTitle: 'Import dữ liệu từ Clipboard',
        importClipboardHint: 'Copy từ Excel rồi Ctrl+V vào ô bên dưới',
        importClipboardSubmit: 'Import {n} dòng',
        importClipboardCancel: 'Hủy',
        importClipboardEmpty: 'Chưa có dữ liệu. Paste dữ liệu Excel vào ô trên.',
        importClipboardError: 'Không thể parse dữ liệu. Kiểm tra định dạng Excel.',
      },

      // Callbacks
      onRowClick:         null,
      onRowDblClick:      null,
      onRowSaved:         null,
      onRowsSaved:        null,  // bulk import callback: fn(rows, action)
      onRowDeleted:       null,
      onRowSelectedDeleted: null,  // callback for deleting selected rows
      // fn(field, value, rowBuffer) — fires khi 1 field đổi giá trị lúc đang
      // sửa dòng (cả inline lẫn form dialog). Dùng để tự set dataSource cho
      // 1 cột khác qua grid.setEditorDataSource(field, ds) — vd cột B chưa
      // khai báo lookup.dataSource ban đầu, đợi cột A đổi giá trị rồi mới
      // set động, thay vì dùng lookup.cascadeFrom khai báo sẵn.
      onEditingFieldChanged: null,
      onDataLoaded:       null,
      onLoaded:           null,   // fn({ data, totalCount, elapsedMs }) - fires after data load completes
      onSelectionChanged: null,
      onError:            null,
      onCellClick:        null,   // fn({ row, key, field, value, column, event })
      onRowReordered:     null,   // fn({ row, fromIndex, toIndex, data }) — sau khi kéo-thả dòng

      ...options,
    };

    // Merge lang options with defaults (user options override defaults)
    this.opts.lang = { ...this.opts._defaultLang, ...(options.lang || {}) };
    delete this.opts._defaultLang;  // Clean up internal property

    // DataSource
    if (options.dataSource instanceof DataSource) {
      this._ds = options.dataSource;
    } else if (Array.isArray(options.dataSource)) {
      this._ds = new DataSource({ data: options.dataSource, key: this.opts.keyField });
    } else if (typeof options.dataSource === 'string') {
      this._ds = new DataSource({ remote: true, url: options.dataSource, key: this.opts.keyField });
    } else if (typeof options.dataSource === 'object' && options.dataSource.store) {
      // Handle dataSource as { store: new CustomStore({ key, load, insert, update, remove }) }
      // — phỏng theo DevExtreme's `new DataSource({ store: new CustomStore({...}) })`.
      // load() cấp dữ liệu, insert/update/remove được ApexGrid tự gọi khi create/update/delete.
      this._ds = new DataSource({ key: this.opts.keyField, ...options.dataSource });
    } else if (typeof options.dataSource === 'object' && options.dataSource.url) {
      // Handle dataSource as object: { url: '...', method: 'GET', ... }
      this._ds = new DataSource({
        remote: true,
        key: this.opts.keyField,
        ...options.dataSource
      });
    } else {
      this._ds = new DataSource({ data: [], key: this.opts.keyField });
    }

    // State
    this._state = {
      allData:          [],
      displayData:      [],
      totalRows:        0,
      page:             1,
      pageSize:         this.opts.pageSize,
      sort:             [],
      colFilters:       {},
      colCheckFilters:  {},
      globalSearch:     '',
      editingKey:       null,
      editBuffer:       null,
      newRowBuffer:     null,
      loading:          false,
      selectedKeys:     new Set(),
      pendingDeleteKey: null,
    };

    this._cols      = [];
    this._colsReady = false;
    this._uid       = uid();
    this._filterMgr = new FilterPopupManager(this);
    this._vs        = null;  // VirtualScroll instance
    this._multiInstances = {};  // { 'field:rowKey': ComboBox instance } for multiselect editors

    // State persistence
    this._stateMgr = this.opts.stateStoreKey
      ? new StateManager(this.opts.stateStoreKey)
      : null;

    this._render();
    this._bindEvents();
    this._init();
  }

  // ── Init ───────────────────────────────────────────────
  async _init() {
    // Load persisted state
    if (this._stateMgr) {
      const saved = this._stateMgr.load();
      if (saved) {
        if (saved.sort)      this._state.sort     = saved.sort;
        if (saved.pageSize)  this._state.pageSize = saved.pageSize;
        if (saved.filters)   this._state.colFilters = saved.filters;
      }
    }

    // Resolve all lookups first, then load data
    if (this.opts.columns) {
      const lookupCols = this.opts.columns.filter(c => c.lookup);
      await Promise.all(lookupCols.map(col => DataSource.resolveLookup(col.lookup)));
    }

    if (Array.isArray(this.opts.dataSource)) {
      this._ingestData(this.opts.dataSource, this.opts.dataSource.length);
    } else {
      await this.refresh();
    }
  }

  // ── Shell Render ───────────────────────────────────────
  _render() {
    this.container.innerHTML = '';
    this.container.classList.add('apx-grid-host', `apx-density-${this.opts.density}`);

    const L = this.opts.lang;
    this.container.innerHTML = `
      <div class="apx-grid" id="${this._uid}">

        <div class="apx-toolbar">
          <div class="apx-toolbar-left">
            ${this.opts.allowAdding   ? `<button class="apx-btn apx-btn-add" data-action="add">${L.add}</button>` : ''}
            ${this.opts.allowRefresh  ? `<button class="apx-btn apx-btn-ghost" data-action="refresh">↺ ${L.refresh}</button>` : ''}
            ${this.opts.allowExport   ? `<button class="apx-btn apx-btn-ghost" data-action="export">⬇ ${L.export}</button>` : ''}
            ${this.opts.allowSelectedDeleting ? `<button class="apx-btn apx-btn-danger" data-action="delete-selected" style="display:none">🗑 ${L.deleteSelected}</button>` : ''}
            ${this.opts.allowColumnChooser ? `<button class="apx-btn apx-btn-ghost" data-action="column-chooser">⊞ Cột</button>` : ''}
            ${this.opts.importClipboard ? `<button class="apx-btn apx-btn-ghost" data-action="import-clipboard">${L.importClipboard}</button>` : ''}
            ${this.opts.editMode === 'batch' ? `<button class="apx-btn apx-btn-primary" data-action="batch-save" style="display:none">💾 ${L.saveChanges}</button><button class="apx-btn apx-btn-ghost" data-action="batch-cancel" style="display:none">↶ ${L.cancelChanges}</button>` : ''}
          </div>
          <div class="apx-toolbar-right">
            ${this.opts.allowSearch ? `
              <div class="apx-search-wrap">
                <span class="apx-search-icon">🔍</span>
                <input class="apx-search-input" type="text" placeholder="${L.search}" autocomplete="off">
              </div>` : ''}
          </div>
        </div>

        <div class="apx-filter-chips" data-role="chips"></div>

        <div class="apx-table-wrap"${this.opts.height ? ` style="height:${esc(this.opts.height)};flex:none;overflow-y:auto"` : ''}>
          <table class="apx-table">
            <thead class="apx-thead">
              <tr class="apx-header-row" data-role="header"></tr>
              ${this.opts.allowFiltering ? `<tr class="apx-filter-row" data-role="filter"></tr>` : ''}
            </thead>
            <tbody class="apx-tbody" data-role="body"></tbody>
          </table>
        </div>

        <div class="apx-loading-overlay" style="display:none">
          <div class="apx-spinner-wrap">
            <svg class="apx-spinner-ring" viewBox="0 0 48 48">
              <circle class="apx-spinner-ring-bg" cx="24" cy="24" r="20"></circle>
              <circle class="apx-spinner-ring-fg" cx="24" cy="24" r="20"></circle>
            </svg>
            <span class="apx-loading-seconds">0.0s</span>
          </div>
          <span>${L.loading}</span>
        </div>

        <div class="apx-footer">
          <div class="apx-row-info"></div>
          <div class="apx-pager"></div>
          <div class="apx-pagesize-wrap">
            <span>${L.rowsPerPage}:</span>
            <select class="apx-pagesize-sel">
              ${this.opts.pageSizeOptions.map(n =>
                `<option value="${n}"${n === this.opts.pageSize ? ' selected' : ''}>${n}</option>`
              ).join('')}
            </select>
          </div>
        </div>
      </div>

      <!-- Confirm dialog -->
      <div class="apx-backdrop" data-role="backdrop" style="display:none">
        <div class="apx-dialog">
          <div class="apx-dialog-icon">⚠</div>
          <div class="apx-dialog-title">${L.confirmDeleteTitle || 'Xác nhận xóa'}</div>
          <div class="apx-dialog-msg">${L.confirmDeleteMsg || 'Bạn có chắc muốn xóa bản ghi này?'}</div>
          <div class="apx-dialog-actions">
            <button class="apx-btn apx-btn-ghost" data-action="cancel-delete">${L.no || 'Hủy'}</button>
            <button class="apx-btn apx-btn-danger" data-action="confirm-delete">${L.yes || 'Xóa'}</button>
          </div>
        </div>
      </div>
    `;

    this._$toolbar   = this.container.querySelector('.apx-toolbar');
    this._$thead     = this.container.querySelector('.apx-thead');
    this._$tbody     = this.container.querySelector('.apx-tbody');
    this._$chips     = this.container.querySelector('[data-role="chips"]');
    this._$loading   = this.container.querySelector('.apx-loading-overlay');
    this._$backdrop  = this.container.querySelector('[data-role="backdrop"]');
    this._$searchInput = this.container.querySelector('.apx-search-input');
    this._$pager     = this.container.querySelector('.apx-pager');
    this._$rowInfo   = this.container.querySelector('.apx-row-info');
    this._$pagesizeSel = this.container.querySelector('.apx-pagesize-sel');
    this._$tableWrap = this.container.querySelector('.apx-table-wrap');
  }

  // ── Column Resolution ──────────────────────────────────
  _resolveCols(sample) {
    const declared = this.opts.columns || [];

    let cols;
    if (!this.opts.columns && !this.opts.autoColumns) {
      // Auto from first data row
      cols = sample
        ? Object.keys(sample)
            .filter(f => !this.opts.excludeFields.includes(f))
            .map(f => ({ field: f, caption: this._fieldCaption(f), dataType: TypeSystem.detect(sample[f]) }))
        : [];
    } else if (this.opts.autoColumns) {
      const declared_map = {};
      declared.forEach(c => { if (c.field) declared_map[c.field] = c; });
      cols = sample
        ? Object.keys(sample)
            .filter(f => !this.opts.excludeFields.includes(f))
            .map(f => declared_map[f]
              ? { field: f, caption: this._fieldCaption(f), dataType: TypeSystem.detect(sample[f]), ...declared_map[f] }
              : { field: f, caption: this._fieldCaption(f), dataType: TypeSystem.detect(sample[f]) }
            )
        : declared;
    } else {
      cols = declared;
    }

    this._cols = cols
      .filter(c => c.visible !== false)
      .map((c, i) => ({
        index:           i,
        field:           c.field || '',
        caption:         c.caption || this._fieldCaption(c.field || ''),
        dataType:        c.dataType || (sample ? TypeSystem.detect(this._getField(sample, c.field)) : FieldTypes.STRING),
        width:           c.width || null,
        minWidth:        c.minWidth || 60,
        allowSort:       c.allowSort !== false && this.opts.allowSorting,
        allowFilter:     c.allowFilter !== false && this.opts.allowFiltering,
        allowFilterPopup:c.allowFilterPopup !== false && this.opts.allowFilterPopup,
        allowEdit:       c.allowEdit !== false,
        editorType:      c.editorType || this._inferEditorType(c),
        editorOptions:   c.editorOptions || {},
        lookup:          c.lookup || null,
        filterValues:    c.filterValues || null,
        format:          c.format || null,
        cellTemplate:    c.cellTemplate || null,
        editTemplate:    c.editTemplate || null,
        currency:        c.currency || 'VND',
        cssClass:        c.cssClass || '',
        align:           c.align || this._inferAlign(c.dataType || FieldTypes.STRING),
        fixed:           c.fixed || false,
        freeze:          c.freeze || false,
      }));

    this._colsReady = true;
  }

  _inferEditorType(col) {
    if (col.lookup) return 'combobox';
    switch (col.dataType) {
      case FieldTypes.BOOLEAN:  return 'checkbox';
      case FieldTypes.DATE:     return 'date';
      case FieldTypes.DATETIME: return 'datetime-local';
      case FieldTypes.NUMBER:
      case FieldTypes.CURRENCY: return 'number';
      default: return 'text';
    }
  }

  _inferAlign(dt) {
    return [FieldTypes.NUMBER, FieldTypes.CURRENCY].includes(dt) ? 'right' : 'left';
  }

  _fieldCaption(f) {
    return f.replace(/_/g,' ').replace(/([A-Z])/g,' $1').replace(/^./,s=>s.toUpperCase()).trim();
  }

  _getField(row, field) {
    return field.split('.').reduce((o, k) => o?.[k], row);
  }

  _setField(obj, field, val) {
    const parts = field.split('.');
    let o = obj;
    parts.slice(0,-1).forEach(k => { if (!o[k]) o[k]={}; o=o[k]; });
    o[parts[parts.length-1]] = val;
  }

  // ── Helpers: Build Frozen Left Map ─────────────────────
  /** true khi paging/sort/filter được giao cho server (xem opts.remoteOperations) */
  _isRemoteOps() {
    return !!this.opts.remoteOperations
      && !Array.isArray(this.opts.dataSource)
      && !!(this._ds?.opts?.remote || this._ds?.hasStore?.());
  }

  /**
   * Áp dụng lại page/sort/filter/search: remote ops → gọi lại server,
   * ngược lại → xử lý local như cũ.
   */
  _requery() {
    if (this._isRemoteOps()) return this.refresh();
    this._applyAndRender();
  }

  /** Giá trị dùng để sort/search: cột lookup dùng text hiển thị thay vì ID */
  _displayValueForOps(row, col) {
    const raw = this._getField(row, col.field);
    if (col?.lookup?._resolved && raw !== null && raw !== undefined && raw !== '' && !Array.isArray(raw)) {
      return DataSource.getLookupDisplay(raw, col.lookup);
    }
    return raw;
  }

  _applyAndRender() {
    const s = this._state;

    // Remote operations: server đã lọc/sort/cắt trang — hiển thị nguyên
    // trang server trả về, giữ totalRows = totalCount của server.
    if (this._isRemoteOps()) {
      s.displayData = [...s.allData];
      this._renderBody();
      this._renderFooter();
      this.opts.onDataLoaded && this.opts.onDataLoaded(s.displayData);
      return;
    }

    let data = [...s.allData];

    // 1. Checkbox popup filters
    Object.entries(s.colCheckFilters).forEach(([field, valSet]) => {
      data = data.filter(row => {
        const raw = this._getField(row, field);
        const key = (raw === null || raw === undefined) ? '__null__' : String(raw);
        return valSet.has(key);
      });
    });

    // 2. Column text filters
    const textFilters = Object.entries(s.colFilters).filter(([, v]) => v);
    if (textFilters.length) {
      data = data.filter(row =>
        textFilters.every(([field, term]) =>
          String(this._getField(row, field) ?? '').toLowerCase().includes(term.toLowerCase())
        )
      );
    }

    // 3. Global search
    if (s.globalSearch) {
      const kw = s.globalSearch.toLowerCase();
      data = data.filter(row =>
        this._cols.some(col => {
          if (String(this._getField(row, col.field) ?? '').toLowerCase().includes(kw)) return true;
          // Cột lookup: tìm được theo cả text hiển thị (vd tên phòng ban)
          return !!col.lookup?._resolved &&
            String(this._displayValueForOps(row, col) ?? '').toLowerCase().includes(kw);
        })
      );
    }

    // 4. Sort
    if (s.sort.length) {
      const colMap = new Map(this._cols.map(c => [c.field, c]));
      data = [...data].sort((a, b) => {
        for (const { field, dir } of s.sort) {
          const col = colMap.get(field);
          const va = col ? this._displayValueForOps(a, col) : this._getField(a, field);
          const vb = col ? this._displayValueForOps(b, col) : this._getField(b, field);
          const aNull = va === null || va === undefined || va === '';
          const bNull = vb === null || vb === undefined || vb === '';
          if (aNull || bNull) {
            if (aNull && bNull) continue;
            return aNull ? 1 : -1;                   // null luôn xếp cuối
          }
          // So sánh theo collator tiếng Việt / số / ngày (trước đây dùng
          // toán tử < nên "Ánh" bị xếp sau "Zed")
          const cmp = TypeSystem.compare(va, vb);
          if (cmp !== 0) return dir === 'desc' ? -cmp : cmp;
        }
        return 0;
      });
    }

    s.totalRows = data.length;

    // 5a. Virtual scroll: không phân trang — render theo cửa sổ cuộn
    if (this._isVirtual()) {
      s.page = 1;
      s.displayData = data;
      this._renderBody();
      this._renderFooter();
      this.opts.onDataLoaded && this.opts.onDataLoaded(s.displayData);
      return;
    }

    // 5. Paginate — kéo page về trang cuối nếu lọc làm giảm số trang
    const maxPage = Math.max(1, Math.ceil(s.totalRows / s.pageSize));
    if (s.page > maxPage) s.page = maxPage;
    const start     = (s.page - 1) * s.pageSize;
    s.displayData   = data.slice(start, start + s.pageSize);

    this._renderBody();
    this._renderFooter();

    this.opts.onDataLoaded && this.opts.onDataLoaded(s.displayData);
  }

  // ── Events ─────────────────────────────────────────────
  _ingestData(rows, total, isLocalArray = false) {
    if (!this._colsReady || (!this.opts.columns && !this.opts.autoColumns)) {
      this._resolveCols(rows?.[0] || null);
      this._renderHeaders();
      this._renderFilterChips();
    }
    this._allData         = rows || [];
    this._state.allData   = rows || [];
    this._state.totalRows = total ?? rows?.length ?? 0;
    this._applyAndRender();
    
    // Call onLoaded callback after data is loaded
    // For local array, we measure time from constructor/init
    // For remote data, time is measured by _setLoading timer
    if (this.opts.onLoaded) {
      const elapsedMs = isLocalArray 
        ? (Date.now() - (this._loadStartTime || Date.now()))
        : (Date.now() - (this._loadStartTime || Date.now()));
      this.opts.onLoaded({ data: rows, totalCount: this._state.totalRows, elapsedMs });
    }
  }

  _findRow(key) {
    return this._state.allData.find(r => String(this._getField(r, this.opts.keyField)) === String(key));
  }

  // ── CRUD ───────────────────────────────────────────────
  _setLoading(on, label = null) {
    this._state.loading = on;
    this._$loading.style.display = on ? 'flex' : 'none';
    
    const labelEl = this._$loading?.querySelector('.apx-loading-label');
    if (labelEl && label) {
      labelEl.textContent = label;
    } else if (labelEl && !label) {
      labelEl.textContent = this.opts.lang.loading;
    }
    
    if (on) {
      this._loadStartTime = Date.now();
      this._startLoadingTimer();
    } else {
      this._stopLoadingTimer();
    }
  }
  
  _startLoadingTimer() {
    this._stopLoadingTimer(); // avoid duplicate timers
    const labelEl = this._$loading?.querySelector('.apx-loading-seconds');
    if (!labelEl) return;
    labelEl.textContent = '0.0s';
    this._loadStartTime = this._loadStartTime || Date.now();
    this._loadingTimerInterval = setInterval(() => {
      const elapsed = ((Date.now() - this._loadStartTime) / 1000).toFixed(1);
      labelEl.textContent = `${elapsed}s`;
    }, 100);
  }
  
  _stopLoadingTimer() {
    if (this._loadingTimerInterval) {
      clearInterval(this._loadingTimerInterval);
      this._loadingTimerInterval = null;
    }
  }

  // ── Public API ─────────────────────────────────────────
  reload()       { return this.refresh(); }
  getData()      { return [...this._state.allData]; }
  setData(rows)  { this._ingestData(rows, rows.length); }
  // Trả về DataSource instance đang dùng — giống dxDataGrid.getDataSource().
  // Hữu ích khi cần gọi thẳng ._ds.load(...) hoặc kiểm tra ._ds.hasStore().
  getDataSource() { return this._ds; }

  // Loading overlay — public wrappers around _setLoading, documented in
  // APEX_LIBRARY_USAGE_GUIDE.md (mục "Xử lý loading state") nhưng trước đây
  // chưa được implement, khiến grid.hideLoading() trong onRowSaved (chế độ
  // manual AJAX) là undefined -> lỗi ném ra sau khi toast đã hiển thị ->
  // overlay + timer đếm giây không bao giờ được tắt.
  showLoading(label = null) { this._setLoading(true, label); }
  hideLoading()             { this._setLoading(false); }

  // Cho chế độ manual AJAX (không dùng editAjax.createUrl): sau khi API
  // create trả về thành công, gọi hàm này để chèn row mới vào grid.
  commitNewRow(created) { this._commitNew(created, false); }
  clearNewRowBuffer()   { this._clearNewRowBuffer(); }
  clearFilters() {
    this._state.colFilters = {};
    this._state.colCheckFilters = {};
    this._state.globalSearch = '';
    if (this._$searchInput) this._$searchInput.value = '';
    this._state.page = 1;
    this._requery();
    this._renderHeaders();
    this._renderFilterChips();
  }
  goToPage(p)    { this._state.page = p; return this._requery(); }

  getRow(key) {
    return this._findRow(key) || false;
  }

  // Set filter
  setFilter(value) {
    this._state.globalSearch = value;
    this._state.page = 1;
    return this._requery();
  }

  // Clear filter
  clearFilter() {
    this._state.globalSearch = '';
    this._state.colFilters = {};
    this._state.colCheckFilters = {};
    this._state.page = 1;
    return this._requery();
  }

  // Update data (for SignalR updates)
  updateData(changes) {
    changes.forEach(change => {
      const key = this._getField(change, this.opts.keyField);
      const idx = this._state.allData.findIndex(r =>
        String(this._getField(r, this.opts.keyField)) === String(key)
      );
      if (idx !== -1) {
        this._state.allData[idx] = { ...this._state.allData[idx], ...change };
      }
    });
    this._applyAndRender();
  }

  // Open Column Chooser
  destroy() {
    this._filterMgr.close();
    this._vs?.destroy();
    // Cleanup all multiselect instances
    Object.values(this._multiInstances).forEach(inst => {
      try { inst.destroy(); } catch(e) {}
    });
    this._multiInstances = {};
    
    // Cleanup ResizeObserver to prevent memory leaks
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    
    // Cleanup drag-pan listeners if any exist
    // (pointer events are attached to _tableWrap and cleaned up automatically)
    
    this._stopLoadingTimer();
    this._unbindModeEvents();
    // Bỏ mọi response load() còn đang bay về sau khi destroy
    this._refreshSeq = (this._refreshSeq || 0) + 1;
    this._destroyed = true;

    this.container.innerHTML = '';
    this.container.classList.remove('apx-grid-host', `apx-density-${this.opts.density}`);
  }
}

// ── Gắn các nhóm method đã tách vào prototype ───────────────────
mixin(ApexGrid.prototype, ApexGridRenderingMixin.prototype);
mixin(ApexGrid.prototype, ApexGridEventsMixin.prototype);
mixin(ApexGrid.prototype, ApexGridEditingMixin.prototype);
mixin(ApexGrid.prototype, ApexGridSelectionMixin.prototype);
mixin(ApexGrid.prototype, ApexGridImportExportMixin.prototype);
mixin(ApexGrid.prototype, ApexGridModesMixin.prototype);

// ── TreeList.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — TreeList.js
 */
/**
 * ApexGrid v2.0 — TreeList.js
 * Thay dxTreeList. EXTENDS ApexGrid (kế thừa toàn bộ sort/filter/search/
 * edit/export/column-chooser có sẵn) — chỉ thêm logic:
 *   1. Gom dữ liệu phẳng (flat array + parentIdField) thành cây
 *   2. Flatten cây theo thứ tự DFS, tôn trọng trạng thái mở/đóng từng node
 *   3. Sau khi ApexGrid render xong <tbody>, chèn thêm indent + nút mở/đóng
 *      vào ô đầu tiên của mỗi hàng (post-render DOM pass — không đụng vào
 *      ApexGrid.rendering.js để tránh rủi ro regression cho ApexGrid gốc)
 *
 * ⚠️ GIỚI HẠN ĐÃ BIẾT (đọc trước khi dùng cho use-case cần edit nhiều):
 *   - Mỗi hàng hiển thị là 1 BẢN SAO (spread) của row gốc trong allData
 *     (để gắn thêm __apxLevel/__apxHasChildren mà không sửa data gốc).
 *     Điều này có nghĩa: sửa trực tiếp field trên object hàng đang hiển thị
 *     sẽ KHÔNG tự động ghi ngược vào allData. Inline edit qua cơ chế
 *     edit-buffer bình thường của ApexGrid (dùng key để tra cứu, không
 *     dùng object reference) vẫn hoạt động đúng, nhưng nếu bạn có code tự
 *     viết thao tác trực tiếp trên object hàng lấy từ onRowClick/cellTemplate,
 *     nhớ đây là bản sao.
 *   - Không phân trang (showPager mặc định false) — hiện toàn bộ cây, cuộn
 *     thay vì phân trang, vì phân trang theo hàng phẳng sẽ cắt ngang cây
 *     giữa chừng (không có ý nghĩa với UI dạng cây).
 *   - Sort áp dụng toàn cục lên danh sách đã làm phẳng (giống ApexGrid gốc),
 *     KHÔNG sort riêng trong từng nhóm anh em rồi giữ cây — nếu cần sort
 *     "trong phạm vi từng cấp cha" (đúng hành vi dxTreeList mặc định), đây
 *     là việc cần làm thêm sau, chưa có trong bản này.
 *
 * DevExpress → Apex:
 *   $(sel).dxTreeList(opts)         → new TreeList(sel, opts)
 *   opts.parentIdExpr               → opts.parentIdField
 *   opts.keyExpr                    → opts.keyField (giữ tên như ApexGrid)
 *   opts.autoExpandAll              → giữ nguyên tên
 *   opts.expandedRowKeys            → giữ nguyên tên
 *   treeList.expandRow(key)/.collapseRow(key)/.expandAll()/.collapseAll() → giữ nguyên tên
 */

class TreeList extends ApexGrid {
  constructor(el, opts = {}) {
    super(el, {
      showPager: false,   // mặc định tắt — xem giới hạn đã biết ở đầu file
      indentSize: 22,
      parentIdField: 'parentId',
      rootValue: null,
      autoExpandAll: true,
      expandedRowKeys: [],
      ...opts,
    });
    // KHÔNG gán _expandedKeys/_autoExpandAll ở đây — xem _ensureTreeState().
    // Lý do: ApexGrid._init() là async nhưng khi dataSource là mảng thuần
    // và KHÔNG truyền `columns`, _ingestData()→_applyAndRender() (override
    // bên dưới) chạy ĐỒNG BỘ ngay trong super(), tức là TRƯỚC KHI dòng code
    // này kịp chạy. Gán field ở đây sẽ bị ghi đè bởi giá trị "chưa kịp khởi
    // tạo" nếu _applyAndRender() đã lỡ chạy trước và tự lazy-init rồi.
    // → Dùng lazy-init (??=) ngay trong _applyAndRender() thay vì ở đây.
  }

  _ensureTreeState() {
    if (this._expandedKeys) return;
    this._expandedKeys = new Set((this.opts.expandedRowKeys || []).map(String));
    this._autoExpandAll = this.opts.autoExpandAll !== false && !(this.opts.expandedRowKeys || []).length;
  }

  // ── Override: build cây trước khi filter/sort/paginate/render ──
  _applyAndRender() {
    this._ensureTreeState();
    const s = this._state;
    const keyField    = this.opts.keyField;
    const parentField = this.opts.parentIdField;
    const rootKey      = this.opts.rootValue === undefined || this.opts.rootValue === null ? '__root__' : String(this.opts.rootValue);

    // 1. Nhóm theo parentId
    const childrenMap = new Map();
    s.allData.forEach(row => {
      const pid = this._getField(row, parentField);
      const pidKey = (pid === null || pid === undefined || pid === '') ? '__root__' : String(pid);
      if (!childrenMap.has(pidKey)) childrenMap.set(pidKey, []);
      childrenMap.get(pidKey).push(row);
    });

    // 2. Tính tập key cần hiện nếu đang filter/search (lan lên tổ tiên để
    //    không "cắt cụt" cây khi 1 node con khớp điều kiện)
    const matchSet = this._computeTreeMatch(s, childrenMap, rootKey);

    // 3. Flatten theo DFS, tôn trọng expand state
    const flat = [];
    const walk = (pidKey, level) => {
      const children = childrenMap.get(pidKey) || [];
      children.forEach(row => {
        const key = String(this._getField(row, keyField));
        const hasChildren = (childrenMap.get(key) || []).length > 0;
        const visible = !matchSet || matchSet.has(key);
        if (visible) {
          flat.push({ ...row, __apxLevel: level, __apxHasChildren: hasChildren, __apxKey: key });
        }
        const expanded = this._autoExpandAll || this._expandedKeys.has(key);
        if (hasChildren && expanded) walk(key, level + 1);
      });
    };
    walk(rootKey, 0);

    s.totalRows   = flat.length;
    s.displayData = flat; // TreeList: không phân trang — xem giới hạn đã biết đầu file

    this._renderBody();
    this._renderFooter();
    this._decorateTreeRows();

    this.opts.onDataLoaded && this.opts.onDataLoaded(s.displayData);
  }

  _computeTreeMatch(s, childrenMap, rootKey) {
    const hasCheckFilter = Object.keys(s.colCheckFilters).length > 0;
    const hasTextFilter  = Object.values(s.colFilters).some(v => v);
    const hasSearch      = !!s.globalSearch;
    if (!hasCheckFilter && !hasTextFilter && !hasSearch) return null;

    let matched = [...s.allData];
    Object.entries(s.colCheckFilters).forEach(([field, valSet]) => {
      matched = matched.filter(row => {
        const raw = this._getField(row, field);
        const key = (raw === null || raw === undefined) ? '__null__' : String(raw);
        return valSet.has(key);
      });
    });
    const textFilters = Object.entries(s.colFilters).filter(([, v]) => v);
    if (textFilters.length) {
      matched = matched.filter(row =>
        textFilters.every(([field, term]) =>
          String(this._getField(row, field) ?? '').toLowerCase().includes(term.toLowerCase())
        )
      );
    }
    if (s.globalSearch) {
      const kw = s.globalSearch.toLowerCase();
      matched = matched.filter(row =>
        this._cols.some(col => String(this._getField(row, col.field) ?? '').toLowerCase().includes(kw))
      );
    }

    // Lan lên tổ tiên + tự động mở đường dẫn để nhìn thấy kết quả
    const byKey = new Map(s.allData.map(r => [String(this._getField(r, this.opts.keyField)), r]));
    const resultKeys = new Set();
    matched.forEach(row => {
      let cur = row;
      while (cur) {
        const key = String(this._getField(cur, this.opts.keyField));
        if (resultKeys.has(key)) break;
        resultKeys.add(key);
        this._expandedKeys.add(key);
        const pid = this._getField(cur, this.opts.parentIdField);
        cur = (pid === null || pid === undefined || pid === '') ? null : byKey.get(String(pid));
      }
    });
    return resultKeys;
  }

  _decorateTreeRows() {
    if (!this._$tbody) return;
    const byKey = new Map(this._state.displayData.map(r => [r.__apxKey, r]));
    this._$tbody.querySelectorAll('tr.apx-row').forEach(tr => {
      const key = tr.dataset.key;
      const meta = byKey.get(key);
      if (!meta) return;
      const firstCell = tr.querySelector('td');
      if (!firstCell) return;
      firstCell.classList.add('apx-tree-cell');
      firstCell.style.paddingLeft = `${8 + meta.__apxLevel * this.opts.indentSize}px`;

      const toggle = document.createElement(meta.__apxHasChildren ? 'button' : 'span');
      toggle.className = 'apx-tree-toggle' + (meta.__apxHasChildren ? '' : ' apx-tree-toggle-leaf');
      if (meta.__apxHasChildren) {
        toggle.type = 'button';
        const expanded = this._autoExpandAll || this._expandedKeys.has(key);
        toggle.textContent = expanded ? '▾' : '▸';
        toggle.setAttribute('aria-label', expanded ? 'Thu gọn' : 'Mở rộng');
        toggle.addEventListener('click', (e) => {
          e.stopPropagation();
          this.toggleExpand(key);
        });
      }
      firstCell.insertBefore(toggle, firstCell.firstChild);
    });
  }

  // ── Public API ───────────────────────────────────────────
  toggleExpand(key) {
    this._ensureTreeState();
    key = String(key);
    if (this._autoExpandAll) {
      // Chuyển từ "mở tất" sang theo dõi state thủ công: coi như đang mở
      // hết, rồi bỏ đúng key vừa bấm ra khỏi tập mở.
      this._autoExpandAll = false;
      this._expandedKeys = new Set(
        this._state.allData.map(r => String(this._getField(r, this.opts.keyField)))
      );
    }
    if (this._expandedKeys.has(key)) this._expandedKeys.delete(key);
    else this._expandedKeys.add(key);
    this._applyAndRender();
  }
  expandRow(key)   { this._ensureTreeState(); this._expandedKeys.add(String(key)); this._applyAndRender(); }
  collapseRow(key) { this._ensureTreeState(); this._expandedKeys.delete(String(key)); this._applyAndRender(); }
  expandAll()      { this._ensureTreeState(); this._autoExpandAll = true; this._expandedKeys.clear(); this._applyAndRender(); }
  collapseAll()    { this._ensureTreeState(); this._autoExpandAll = false; this._expandedKeys.clear(); this._applyAndRender(); }
  isRowExpanded(key) { this._ensureTreeState(); return this._autoExpandAll || this._expandedKeys.has(String(key)); }
}

// ── NotificationManager.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — NotificationManager.js
 */
/**
 * ApexGrid v2.0 — NotificationManager.js
 * Toast, Alert Dialog, Progress Bar, Badge, Tooltip — dùng chung toàn bộ thư viện.
 */


var _container = null;
var _toastQueue = [];
var _isProcessing = false;

function getContainer() {
  if (!_container) {
    _container = document.createElement('div');
    _container.id = 'apx-toast-root';
    _container.style.cssText =
      'position:fixed;bottom:22px;right:22px;z-index:99999;display:flex;flex-direction:column-reverse;gap:8px;pointer-events:none;';
    document.body.appendChild(_container);
  }
  return _container;
}

// ═══════════════════════════════════════════════════════════
// TOAST
// ═══════════════════════════════════════════════════════════
class Toast {
  /**
   * @param {object|string} opts
   * opts.message  - text (được escape — an toàn khi chứa dữ liệu từ server)
   * opts.html     - true → message/icon/action.label được hiểu là HTML
   *                 (chỉ dùng với nội dung bạn kiểm soát, KHÔNG dùng với
   *                 dữ liệu từ người dùng/server — nguy cơ XSS)
   * opts.type     - 'success'|'error'|'warning'|'info'
   * opts.duration - ms (default 3000, 0 = permanent)
   * opts.icon     - override icon
   * opts.action   - { label, onClick }
   */
  static show(opts) {
    if (typeof opts === 'string') opts = { message: opts };
    const {
      message  = '',
      type     = 'info',
      duration = 3000,
      icon,
      action,
      html     = false,
      id       = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    } = opts;
    const t = v => (html ? String(v ?? '') : esc(v));

    const icons = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
    const colors = {
      success: { border: '#16a34a', icon: '#16a34a', bg: '#f0fdf4' },
      error:   { border: '#dc2626', icon: '#dc2626', bg: '#fef2f2' },
      warning: { border: '#d97706', icon: '#d97706', bg: '#fffbeb' },
      info:    { border: '#2563eb', icon: '#2563eb', bg: '#eff6ff' },
    };
    const c = colors[type] || colors.info;

    const el = document.createElement('div');
    el.className = `apx-toast apx-toast-${type}`;
    el.dataset.id = id;
    el.style.cssText = `
      display:flex;align-items:flex-start;gap:10px;padding:11px 14px;
      background:#fff;color:#1e293b;border-radius:10px;
      font-family:'DM Sans','Segoe UI',system-ui,sans-serif;font-size:13px;font-weight:500;
      box-shadow:0 8px 28px rgba(0,0,0,.14),0 2px 8px rgba(0,0,0,.07);
      min-width:240px;max-width:360px;pointer-events:all;
      border-left:3px solid ${c.border};
      transform:translateX(20px);opacity:0;
      transition:transform .22s cubic-bezier(.34,1.4,.64,1),opacity .22s ease;
    `;

    el.innerHTML = `
      <span style="color:${c.icon};font-size:15px;font-weight:800;flex-shrink:0;line-height:1.4">
        ${icon ? t(icon) : icons[type]}
      </span>
      <span style="flex:1;line-height:1.5">${t(message)}</span>
      ${action ? `<button class="apx-toast-action" style="flex-shrink:0;padding:3px 9px;border-radius:5px;border:1.5px solid ${c.border};background:transparent;color:${c.icon};font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;">${t(action.label)}</button>` : ''}
      <button class="apx-toast-close" style="flex-shrink:0;background:transparent;border:none;color:#94a3b8;cursor:pointer;font-size:14px;line-height:1;padding:0;margin-left:2px;">&times;</button>
    `;

    const close = () => {
      el.style.transform = 'translateX(20px)';
      el.style.opacity   = '0';
      setTimeout(() => el.remove(), 250);
    };

    el.querySelector('.apx-toast-close').addEventListener('click', close);
    el.querySelector('.apx-toast-action')?.addEventListener('click', () => { action.onClick?.(); close(); });

    getContainer().appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.transform = 'translateX(0)';
      el.style.opacity   = '1';
    }));

    if (duration > 0) setTimeout(close, duration);
    return { close, id };
  }

  static success(msg, opts = {}) { return Toast.show({ message: msg, type: 'success', ...opts }); }
  static error(msg, opts = {})   { return Toast.show({ message: msg, type: 'error',   ...opts }); }
  static warning(msg, opts = {}) { return Toast.show({ message: msg, type: 'warning', ...opts }); }
  static info(msg, opts = {})    { return Toast.show({ message: msg, type: 'info',    ...opts }); }

  static dismiss(id) {
    const el = [...document.querySelectorAll('[data-id]')].find(e => e.dataset.id === String(id));
    if (el) { el.style.opacity = '0'; setTimeout(() => el.remove(), 250); }
  }

  static dismissAll() {
    getContainer().querySelectorAll('.apx-toast').forEach(el => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 250);
    });
  }
}

// ═══════════════════════════════════════════════════════════
// CONFIRM DIALOG
// ═══════════════════════════════════════════════════════════
class ConfirmDialog {
  /**
   * @returns {Promise<boolean>}
   */
  static show(opts = {}) {
    const {
      title   = 'Xác nhận',
      message = 'Bạn có chắc muốn thực hiện thao tác này?',
      okText  = 'Đồng ý',
      cancelText = 'Hủy',
      type    = 'warning',  // 'warning'|'danger'|'info'
      width   = 380,
      html    = false,      // true → title/message là HTML (chỉ nội dung tin cậy)
    } = opts;
    const t = v => (html ? String(v ?? '') : esc(v));

    return new Promise(resolve => {
      const icons   = { warning: '⚠', danger: '🗑', info: 'ℹ' };
      const colors  = { warning: '#d97706', danger: '#dc2626', info: '#2563eb' };
      const color   = colors[type] || colors.warning;

      const backdrop = document.createElement('div');
      backdrop.style.cssText =
        'position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.45);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;animation:apx-fade-in .15s ease;';

      backdrop.innerHTML = `
        <div style="background:#fff;border-radius:14px;padding:30px 32px;width:${width}px;max-width:calc(100vw-32px);text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.25);animation:apx-dialog-in .2s cubic-bezier(.34,1.56,.64,1);">
          <div style="font-size:36px;margin-bottom:14px">${icons[type] || '⚠'}</div>
          <div style="font-size:17px;font-weight:800;color:#0f172a;margin-bottom:8px;font-family:'DM Sans','Segoe UI',system-ui,sans-serif">${t(title)}</div>
          <div style="font-size:13.5px;color:#64748b;margin-bottom:26px;line-height:1.6;font-family:'DM Sans','Segoe UI',system-ui,sans-serif">${t(message)}</div>
          <div style="display:flex;gap:10px;justify-content:center">
            <button class="apx-dlg-cancel" style="padding:9px 22px;border-radius:8px;border:1.5px solid #e2e8f0;background:#fff;color:#475569;font-family:inherit;font-size:13.5px;font-weight:700;cursor:pointer;min-width:90px;">${esc(cancelText)}</button>
            <button class="apx-dlg-ok" style="padding:9px 22px;border-radius:8px;border:1.5px solid ${color};background:${color};color:#fff;font-family:inherit;font-size:13.5px;font-weight:700;cursor:pointer;min-width:90px;">${esc(okText)}</button>
          </div>
        </div>`;

      let closed = false;
      const onKey = e => { if (e.key === 'Escape') close(false); };
      const close = (result) => {
        if (closed) return;
        closed = true;
        // Gỡ listener phím trong mọi trường hợp đóng (trước đây chỉ gỡ khi
        // bấm Escape → rò 1 listener mỗi lần đóng bằng chuột)
        document.removeEventListener('keydown', onKey);
        backdrop.style.opacity = '0';
        setTimeout(() => { backdrop.remove(); resolve(result); }, 200);
      };

      backdrop.querySelector('.apx-dlg-ok').addEventListener('click',     () => close(true));
      backdrop.querySelector('.apx-dlg-cancel').addEventListener('click', () => close(false));
      backdrop.addEventListener('click', e => { if (e.target === backdrop) close(false); });
      document.addEventListener('keydown', onKey);

      // Inject keyframe if not exists
      if (!document.querySelector('#apx-anim-style')) {
        const s = document.createElement('style');
        s.id = 'apx-anim-style';
        s.textContent = `
          @keyframes apx-fade-in    { from{opacity:0} to{opacity:1} }
          @keyframes apx-dialog-in  { from{transform:scale(.85) translateY(20px);opacity:0} to{transform:scale(1) translateY(0);opacity:1} }
        `;
        document.head.appendChild(s);
      }

      document.body.appendChild(backdrop);
      setTimeout(() => backdrop.querySelector('.apx-dlg-ok')?.focus(), 50);
    });
  }

  static confirm(message, title) { return ConfirmDialog.show({ message, title, type: 'warning' }); }
  static danger(message, title)  { return ConfirmDialog.show({ message, title, type: 'danger', okText: 'Xóa' }); }
}

// ═══════════════════════════════════════════════════════════
// PROGRESS BAR
// ═══════════════════════════════════════════════════════════
class ProgressBar {
  constructor(container, opts = {}) {
    this.el = typeof container === 'string' ? document.querySelector(container) : container;
    this.opts = { value: 0, min: 0, max: 100, showLabel: true, color: '#2563eb', height: 8, animated: true, ...opts };
    this._value = this.opts.value;
    this._build();
  }

  _build() {
    this.el.innerHTML = `
      <div class="apx-progress-wrap" style="position:relative;height:${this.opts.height}px;background:#e2e8f0;border-radius:9999px;overflow:hidden;">
        <div class="apx-progress-bar" style="height:100%;width:${this._pct()}%;background:${this.opts.color};border-radius:9999px;transition:width .4s ease;${this.opts.animated ? 'background-size:200% 100%;animation:apx-progress-stripe 1.5s linear infinite;' : ''}"></div>
      </div>
      ${this.opts.showLabel ? `<div class="apx-progress-label" style="text-align:right;font-size:11.5px;color:#64748b;margin-top:4px;font-family:'DM Sans',system-ui,sans-serif;font-variant-numeric:tabular-nums">${this._pct()}%</div>` : ''}`;

    if (this.opts.animated && !document.querySelector('#apx-progress-style')) {
      const s = document.createElement('style');
      s.id = 'apx-progress-style';
      s.textContent = `@keyframes apx-progress-stripe{0%{background-position:200% 0}100%{background-position:-200% 0}}`;
      document.head.appendChild(s);
    }
  }

  _pct() { return Math.round(((this._value - this.opts.min) / (this.opts.max - this.opts.min)) * 100); }

  setValue(v) {
    this._value = Math.max(this.opts.min, Math.min(this.opts.max, v));
    const bar   = this.el.querySelector('.apx-progress-bar');
    const lbl   = this.el.querySelector('.apx-progress-label');
    if (bar) bar.style.width = this._pct() + '%';
    if (lbl) lbl.textContent = this._pct() + '%';
  }

  increment(step = 1) { this.setValue(this._value + step); }
  complete()          { this.setValue(this.opts.max); }
  reset()             { this.setValue(this.opts.min); }
  getValue()          { return this._value; }
}

// ═══════════════════════════════════════════════════════════
// TOOLTIP
// ═══════════════════════════════════════════════════════════
class Tooltip {
  static _el = null;

  static init() {
    if (this._el) return;
    this._el = document.createElement('div');
    this._el.id = 'apx-tooltip';
    this._el.style.cssText =
      'position:fixed;z-index:99998;padding:5px 10px;background:#1e293b;color:#f1f5f9;border-radius:6px;font-family:"DM Sans",system-ui,sans-serif;font-size:12px;font-weight:500;pointer-events:none;opacity:0;transition:opacity .15s ease;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,.2);';
    document.body.appendChild(this._el);

    document.addEventListener('mouseover', e => {
      const target = e.target.closest('[data-tip]');
      if (!target) return;
      this._el.textContent = target.dataset.tip;
      this._el.style.opacity = '1';
    });
    document.addEventListener('mousemove', e => {
      if (!this._el.style.opacity || this._el.style.opacity === '0') return;
      this._el.style.top  = (e.clientY - 34) + 'px';
      this._el.style.left = (e.clientX - this._el.offsetWidth / 2) + 'px';
    });
    document.addEventListener('mouseout', e => {
      if (e.target.closest('[data-tip]')) this._el.style.opacity = '0';
    });
  }

  /** Attach tooltip to an element */
  static attach(el, text) {
    el.dataset.tip = text;
    this.init();
  }
}

// Auto-init tooltip on DOMContentLoaded — chỉ khi có DOM (cho phép import
// bundle trên Node/SSR/test runner mà không ném "document is not defined")
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Tooltip.init());
  } else {
    Tooltip.init();
  }
}

// ═══════════════════════════════════════════════════════════
// BADGE  (counter indicator)
// ═══════════════════════════════════════════════════════════
class Badge {
  constructor(el, opts = {}) {
    this.el = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = { value: 0, max: 99, color: '#2563eb', visible: true, dot: false, ...opts };
    this._build();
  }

  _build() {
    this.el.style.position = 'relative';
    this._badge = document.createElement('span');
    this._badge.className = 'apx-badge';
    this._update();
    this.el.appendChild(this._badge);
  }

  _update() {
    const { value, max, color, dot } = this.opts;
    const display = dot ? '' : (value > max ? `${max}+` : String(value));
    const size    = dot ? '8px' : (display.length > 2 ? '18px' : '18px');

    this._badge.style.cssText = `
      position:absolute;top:-6px;right:-6px;
      min-width:${size};height:${size};
      background:${color};color:#fff;
      border-radius:9999px;
      font-family:'DM Sans',system-ui,sans-serif;
      font-size:10px;font-weight:800;
      display:${this.opts.visible && (value > 0 || dot) ? 'flex' : 'none'};
      align-items:center;justify-content:center;
      padding:${dot ? '0' : '0 5px'};
      border:2px solid #fff;
      animation:apx-badge-pop .2s cubic-bezier(.34,1.6,.64,1);
      pointer-events:none;
    `;
    this._badge.textContent = display;

    if (!document.querySelector('#apx-badge-style')) {
      const s = document.createElement('style');
      s.id = 'apx-badge-style';
      s.textContent = `@keyframes apx-badge-pop{from{transform:scale(0)}to{transform:scale(1)}}`;
      document.head.appendChild(s);
    }
  }

  setValue(v) { this.opts.value = v; this._update(); }
  show()      { this.opts.visible = true;  this._update(); }
  hide()      { this.opts.visible = false; this._update(); }
  setDot(v)   { this.opts.dot = !!v; this._update(); }
  increment() { this.setValue(this.opts.value + 1); }
  reset()     { this.setValue(0); }
}

// ── ContextMenu.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ContextMenu.js
 */
/**
 * ApexGrid v2.0 — ContextMenu.js
 * Right-click context menu: hierarchical items, icons, dividers, keyboard nav.
 * Can be used standalone or attached to ApexGrid rows/headers.
 */

var _activeMenu = null;

class ContextMenu {
  constructor(opts = {}) {
    this.opts = {
      items:    opts.items    || [],  // [{text, icon, action, disabled, divider, children}]
      onShown:  opts.onShown  || null,
      onHidden: opts.onHidden || null,
      target:   opts.target   || null, // element to right-click on (optional)
      theme:    opts.theme    || 'light',
      width:    opts.width    || 200,
      zIndex:   opts.zIndex   || 9999,
    };

    this._el        = null;
    this._subMenu   = null;
    this._activeIdx = -1;

    this._outsideHandler = (e) => {
      if (this._el && !this._el.contains(e.target)) this.hide();
    };

    this._keyHandler = (e) => {
      if (!this._el) return;
      const items = [...this._el.querySelectorAll('.apx-ctx-item:not(.apx-ctx-disabled)')];
      if (e.key === 'ArrowDown')  { e.preventDefault(); this._activeIdx = Math.min(this._activeIdx + 1, items.length - 1); this._hilite(items); }
      if (e.key === 'ArrowUp')    { e.preventDefault(); this._activeIdx = Math.max(this._activeIdx - 1, 0); this._hilite(items); }
      if (e.key === 'Enter')      { e.preventDefault(); items[this._activeIdx]?.click(); }
      if (e.key === 'Escape')     this.hide();
    };

    if (opts.target) this._bindTarget(opts.target);
  }

  _bindTarget(target) {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) return;
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.show(e.clientX, e.clientY);
    });
  }

  /**
   * Show at position (x, y)
   * @param {number} x
   * @param {number} y
   * @param {object} context - passed to action callbacks
   */
  show(x, y, context = {}) {
    this.hide();
    _activeMenu?.hide();
    _activeMenu = this;

    this._context = context;
    this._activeIdx = -1;

    this._el = this._buildMenu(this.opts.items, x, y);
    document.body.appendChild(this._el);

    // Adjust position to keep in viewport
    const rect  = this._el.getBoundingClientRect();
    const vw    = window.innerWidth, vh = window.innerHeight;
    let left    = x, top = y;
    if (left + rect.width  > vw - 8) left = Math.max(8, vw - rect.width - 8);
    if (top  + rect.height > vh - 8) top  = Math.max(8, vh - rect.height - 8);
    this._el.style.left = left + 'px';
    this._el.style.top  = top  + 'px';
    this._el.style.opacity = '1';
    this._el.style.transform = 'scale(1) translateY(0)';

    setTimeout(() => {
      document.addEventListener('mousedown', this._outsideHandler);
      document.addEventListener('keydown',   this._keyHandler);
    }, 20);

    this.opts.onShown?.({ x, y, context });
    return this;
  }

  hide() {
    if (!this._el) return;
    this._el.remove();
    this._el = null;
    this._subMenu?.remove();
    this._subMenu = null;
    document.removeEventListener('mousedown', this._outsideHandler);
    document.removeEventListener('keydown',   this._keyHandler);
    this.opts.onHidden?.();
    if (_activeMenu === this) _activeMenu = null;
  }

  _buildMenu(items, x, y) {
    const menu = document.createElement('div');
    menu.className = 'apx-ctx-menu';
    menu.style.cssText = `
      position:fixed;left:${x}px;top:${y}px;z-index:${this.opts.zIndex};
      background:#fff;border:1.5px solid #e2e8f0;border-radius:10px;
      box-shadow:0 8px 32px rgba(0,0,0,.14),0 2px 8px rgba(0,0,0,.07);
      padding:5px;min-width:${this.opts.width}px;
      font-family:'DM Sans','Segoe UI',system-ui,sans-serif;font-size:13px;
      opacity:0;transform:scale(.93) translateY(-6px);
      transition:opacity .14s ease,transform .14s cubic-bezier(.34,1.4,.64,1);
      user-select:none;
    `;

    items.forEach((item, idx) => {
      if (item === 'divider' || item.divider) {
        const div = document.createElement('div');
        div.style.cssText = 'height:1px;background:#f1f5f9;margin:4px 0;';
        menu.appendChild(div);
        return;
      }

      const el = document.createElement('div');
      el.className = `apx-ctx-item${item.disabled ? ' apx-ctx-disabled' : ''}${item.destructive ? ' apx-ctx-destructive' : ''}`;
      el.style.cssText = `
        display:flex;align-items:center;gap:9px;
        padding:7px 10px;border-radius:6px;
        color:${item.destructive ? '#dc2626' : '#1e293b'};
        cursor:${item.disabled ? 'not-allowed' : 'pointer'};
        opacity:${item.disabled ? '.45' : '1'};
        transition:background .12s ease;
        white-space:nowrap;
      `;

      el.innerHTML = `
        <span style="width:16px;flex-shrink:0;text-align:center;font-size:13px">${item.icon || ''}</span>
        <span style="flex:1">${item.text || ''}</span>
        ${item.shortcut ? `<span style="font-size:11px;color:#94a3b8;font-family:'DM Mono',monospace">${item.shortcut}</span>` : ''}
        ${item.children?.length ? `<span style="font-size:10px;color:#94a3b8">▶</span>` : ''}
        ${item.badge ? `<span style="padding:1px 6px;background:#ef4444;color:#fff;border-radius:9999px;font-size:10px;font-weight:800">${item.badge}</span>` : ''}
      `;

      if (!item.disabled) {
        el.addEventListener('mouseenter', () => {
          el.style.background = '#f4f6f9';
          // Show submenu
          if (item.children?.length) {
            this._subMenu?.remove();
            const rect   = el.getBoundingClientRect();
            this._subMenu = this._buildMenu(item.children, rect.right + 2, rect.top - 5);
            document.body.appendChild(this._subMenu);
            setTimeout(() => { this._subMenu.style.opacity = '1'; this._subMenu.style.transform = 'scale(1) translateY(0)'; }, 10);
          } else {
            this._subMenu?.remove();
            this._subMenu = null;
          }
        });
        el.addEventListener('mouseleave', () => { el.style.background = ''; });

        if (!item.children?.length) {
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            this.hide();
            item.action?.(this._context);
          });
        }
      }

      menu.appendChild(el);
    });

    return menu;
  }

  _hilite(items) {
    items.forEach((el, i) => { el.style.background = i === this._activeIdx ? '#f4f6f9' : ''; });
    items[this._activeIdx]?.scrollIntoView({ block: 'nearest' });
  }

  /** Update items dynamically */
  setItems(items) { this.opts.items = items; }

  /**
   * Factory: create and bind to grid row right-click
   * @param {ApexGrid} grid
   * @param {function} itemsFn - (row) => items[]
   */
  static bindToGrid(grid, itemsFn) {
    const menu = new ContextMenu({});
    grid._$tbody.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const row    = e.target.closest('[data-key]');
      if (!row) return;
      const key    = row.dataset.key;
      const rowData = grid._findRow(key);
      if (!rowData) return;
      menu.setItems(itemsFn(rowData));
      menu.show(e.clientX, e.clientY, { row: rowData, key });
    });
    return menu;
  }
}

// ── ExcelExporter.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ExcelExporter.js
 */
/**
 * ApexGrid v2.0 — ExcelExporter.js
 * Xuất Excel (.xlsx) thực sự: header styling, column width auto, multiple sheets,
 * number/date/currency formatting, freeze rows, no external dependency (pure XML/ZIP).
 *
 * Dùng chuẩn OOXML (Office Open XML) — tương thích Excel, LibreOffice, Google Sheets.
 */

// ── Tiny ZIP builder (no dependency) ─────────────────────────
// Uses the browser's CompressionStream API (Chrome 80+, Firefox 113+) or falls back to stored.
class MiniZip {
  constructor() { this._files = []; }

  add(name, data) {
    this._files.push({ name, data: typeof data === 'string' ? this._strToU8(data) : data });
  }

  _strToU8(str) {
    return new TextEncoder().encode(str);
  }

  async build() {
    const parts = [];
    const entries = [];
    let offset = 0;

    for (const file of this._files) {
      const nameBytes = this._strToU8(file.name);
      const data      = file.data;
      const crc       = this._crc32(data);

      // Local file header
      const local = new Uint8Array(30 + nameBytes.length + data.length);
      const dv    = new DataView(local.buffer);
      dv.setUint32(0,  0x04034B50, true); // signature (PK\x03\x04)
      dv.setUint16(4,  20,         true); // version needed
      dv.setUint16(6,  0,          true); // flags
      dv.setUint16(8,  0,          true); // compression = stored
      dv.setUint16(10, 0,          true); // mod time
      dv.setUint16(12, 0,          true); // mod date
      dv.setUint32(14, crc,        true); // crc-32
      dv.setUint32(18, data.length,true); // compressed size
      dv.setUint32(22, data.length,true); // uncompressed size
      dv.setUint16(26, nameBytes.length, true);
      dv.setUint16(28, 0,          true); // extra length
      local.set(nameBytes, 30);
      local.set(data, 30 + nameBytes.length);

      entries.push({ name: nameBytes, crc, size: data.length, offset });
      parts.push(local);
      offset += local.length;
    }

    // Central directory
    const cdParts = [];
    for (const e of entries) {
      const cd = new Uint8Array(46 + e.name.length);
      const dv = new DataView(cd.buffer);
      dv.setUint32(0,  0x02014B50, true); // central directory (PK\x01\x02)
      dv.setUint16(4,  20,         true);
      dv.setUint16(6,  20,         true);
      dv.setUint16(8,  0,          true);
      dv.setUint16(10, 0,          true);
      dv.setUint16(12, 0,          true);
      dv.setUint16(14, 0,          true);
      dv.setUint32(16, e.crc,      true);
      dv.setUint32(20, e.size,     true);
      dv.setUint32(24, e.size,     true);
      dv.setUint16(28, e.name.length, true);
      dv.setUint16(30, 0,          true);
      dv.setUint16(32, 0,          true);
      dv.setUint16(34, 0,          true);
      dv.setUint16(36, 0,          true);
      dv.setUint32(38, 0,          true);
      dv.setUint32(42, e.offset,   true);
      cd.set(e.name, 46);
      cdParts.push(cd);
    }

    const cdBytes = this._concat(cdParts);
    const eocd = new Uint8Array(22);
    const ev   = new DataView(eocd.buffer);
    ev.setUint32(0,  0x06054B50, true); // EOCD (PK\x05\x06)
    ev.setUint16(4,  0,          true);
    ev.setUint16(6,  0,          true);
    ev.setUint16(8,  entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdBytes.length,  true);
    ev.setUint32(16, offset,          true);
    ev.setUint16(20, 0,               true);

    return this._concat([...parts, cdBytes, eocd]);
  }

  _concat(arrays) {
    const total = arrays.reduce((s, a) => s + a.length, 0);
    const out   = new Uint8Array(total);
    let pos     = 0;
    arrays.forEach(a => { out.set(a, pos); pos += a.length; });
    return out;
  }

  _crc32(data) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < data.length; i++) {
      crc ^= data[i];
      for (let j = 0; j < 8; j++) crc = crc & 1 ? (crc >>> 1) ^ 0xEDB88320 : crc >>> 1;
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
}

// ── XLSX Helpers ──────────────────────────────────────────────
function xmlEsc(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
}

function colLetter(n) {  // 1=A, 26=Z, 27=AA
  let s = '';
  while (n > 0) { n--; s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26); }
  return s;
}

function dateToSerial(date) {  // Excel date serial
  if (!date) return 0;
  const d = date instanceof Date ? date : new Date(date);
  return Math.floor((d - new Date(1899, 11, 30)) / 86400000);
}

// ── ExcelExporter ─────────────────────────────────────────────
class ExcelExporter {
  /**
   * @param {object} opts
   * opts.filename     - output file name
   * opts.sheets       - [{ name, columns, rows, freezeRows, freezeCols }]
   *   columns         - [{ header, field, dataType, width, format }]
   *   rows            - array of data objects
   * opts.author       - document author
   */
  static async export(opts = {}) {
    const {
      filename = `export_${new Date().toISOString().split('T')[0]}.xlsx`,
      sheets   = [],
      author   = 'ApexGrid v2.0',
    } = opts;

    if (!sheets.length) throw new Error('[ExcelExporter] No sheets provided');

    const zip = new MiniZip();

    // Shared strings
    const sharedStrings = [];
    const ssMap = new Map();
    const addStr = (s) => {
      const str = String(s ?? '');
      if (!ssMap.has(str)) { ssMap.set(str, sharedStrings.length); sharedStrings.push(str); }
      return ssMap.get(str);
    };

    // Styles
    const styles = this._buildStyles();

    // Build sheets
    const sheetXmls   = [];
    const sheetRels   = [];

    sheets.forEach((sheet, si) => {
      const xml = this._buildSheet(sheet, si + 1, addStr);
      sheetXmls.push(xml);
      sheetRels.push({ id: `rId${si + 1}`, name: sheet.name || `Sheet${si + 1}`, idx: si + 1 });
    });

    // [Content_Types].xml
    zip.add('[Content_Types].xml', this._contentTypes(sheetRels.length));

    // _rels/.rels
    zip.add('_rels/.rels', this._rootRels());

    // xl/workbook.xml
    zip.add('xl/workbook.xml', this._workbook(sheetRels));

    // xl/_rels/workbook.xml.rels
    zip.add('xl/_rels/workbook.xml.rels', this._workbookRels(sheetRels.length));

    // xl/styles.xml
    zip.add('xl/styles.xml', styles);

    // xl/sharedStrings.xml
    zip.add('xl/sharedStrings.xml', this._sharedStrings(sharedStrings));

    // Sheets
    sheetXmls.forEach((xml, i) => zip.add(`xl/worksheets/sheet${i + 1}.xml`, xml));

    // Build & download
    const bytes = await zip.build();
    const blob  = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url   = URL.createObjectURL(blob);
    const a     = document.createElement('a');
    a.href      = url;
    a.download  = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  /** Convenience: export from ApexGrid instance */
  static async exportGrid(grid, opts = {}) {
    const cols = grid._cols || [];
    const data = grid._state?.allData || [];
    const columns = cols.map(c => ({
      header:   c.caption,
      field:    c.field,
      dataType: c.dataType,
      width:    c.width ? (typeof c.width === 'number' ? c.width / 7 : 15) : 15,
      lookup:   c.lookup,
    }));

    const rows = data.map(row => {
      const r = {};
      cols.forEach(c => {
        let val = (c.field || '').split('.').reduce((o, k) => o?.[k], row);
        if (c.lookup?._resolved) {
          const item = c.lookup._resolved.find(d => String(d[c.lookup._vExpr]) === String(val));
          if (item) val = item[c.lookup._dExpr];
        }
        r[c.field] = val;
      });
      return r;
    });

    await ExcelExporter.export({
      filename: opts.filename || 'grid-export.xlsx',
      sheets: [{ name: opts.sheetName || 'Sheet1', columns, rows, freezeRows: 1 }],
    });
  }

  static _buildSheet(sheet, idx, addStr) {
    const { columns = [], rows = [], freezeRows = 0, freezeCols = 0 } = sheet;
    const totalCols = columns.length;

    let xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`;

    // Freeze pane
    if (freezeRows || freezeCols) {
      const cell = `${colLetter(freezeCols + 1)}${freezeRows + 1}`;
      xml += `<sheetViews><sheetView tabSelected="${idx === 1 ? '1' : '0'}" workbookViewId="0">
        <pane xSplit="${freezeCols}" ySplit="${freezeRows}" topLeftCell="${cell}" activePane="bottomRight" state="frozen"/>
      </sheetView></sheetViews>`;
    }

    // Column widths
    if (columns.some(c => c.width)) {
      xml += '<cols>';
      columns.forEach((c, i) => {
        xml += `<col min="${i+1}" max="${i+1}" width="${c.width || 15}" customWidth="1"/>`;
      });
      xml += '</cols>';
    }

    xml += '<sheetData>';

    // Header row — style 1 (bold + fill)
    xml += `<row r="1">`;
    columns.forEach((col, ci) => {
      const ref = `${colLetter(ci + 1)}1`;
      const si  = addStr(col.header || col.field || '');
      xml += `<c r="${ref}" t="s" s="1"><v>${si}</v></c>`;
    });
    xml += '</row>';

    // Data rows
    rows.forEach((row, ri) => {
      xml += `<row r="${ri + 2}">`;
      columns.forEach((col, ci) => {
        const ref  = `${colLetter(ci + 1)}${ri + 2}`;
        const val  = (col.field || '').split('.').reduce((o, k) => o?.[k], row);
        xml += this._cell(ref, val, col.dataType, addStr);
      });
      xml += '</row>';
    });

    xml += '</sheetData></worksheet>';
    return xml;
  }

  static _cell(ref, val, dataType, addStr) {
    if (val === null || val === undefined || val === '') {
      return `<c r="${ref}"/>`;
    }
    if (dataType === 'number' || dataType === 'currency') {
      const n = Number(val);
      return isNaN(n) ? `<c r="${ref}" t="s" s="0"><v>${addStr(val)}</v></c>`
                      : `<c r="${ref}" s="2"><v>${n}</v></c>`;
    }
    if (dataType === 'date' || dataType === 'datetime') {
      const serial = dateToSerial(new Date(val));
      return serial ? `<c r="${ref}" s="3"><v>${serial}</v></c>`
                    : `<c r="${ref}" t="s" s="0"><v>${addStr(val)}</v></c>`;
    }
    if (dataType === 'boolean') {
      return `<c r="${ref}" t="b"><v>${val ? 1 : 0}</v></c>`;
    }
    // String
    const si = addStr(val);
    return `<c r="${ref}" t="s" s="0"><v>${si}</v></c>`;
  }

  static _buildStyles() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts>
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills>
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF2563EB"/></patternFill></fill>
  </fills>
  <borders>
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE2E8F0"/></left>
      <right style="thin"><color rgb="FFE2E8F0"/></right>
      <top style="thin"><color rgb="FFE2E8F0"/></top>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs>
    <xf numFmtId="0"  fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
    <xf numFmtId="0"  fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1">
      <alignment horizontal="center"/>
    </xf>
    <xf numFmtId="4"  fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyNumberFormat="1"/>
    <xf numFmtId="14" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyNumberFormat="1"/>
  </cellXfs>
</styleSheet>`;
  }

  static _contentTypes(sheetCount) {
    let parts = '';
    for (let i = 1; i <= sheetCount; i++) {
      parts += `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`;
    }
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml"  ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml"   ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
  ${parts}
</Types>`;
  }

  static _rootRels() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;
  }

  static _workbook(sheets) {
    const sh = sheets.map(s => `<sheet name="${xmlEsc(s.name)}" sheetId="${s.idx}" r:id="${s.id}"/>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <bookViews><workbookView/></bookViews>
  <sheets>${sh}</sheets>
</workbook>`;
  }

  static _workbookRels(count) {
    let rels = `<Relationship Id="rId${count + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
    <Relationship Id="rId${count + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>`;
    for (let i = 1; i <= count; i++) {
      rels += `<Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"/>`;
    }
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`;
  }

  static _sharedStrings(strings) {
    const items = strings.map(s => `<si><t xml:space="preserve">${xmlEsc(s)}</t></si>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${items}</sst>`;
  }
}

// ── AIParser.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — AIParser.js
 */
/**
 * ApexGrid v2.0 — AIParser.js
 * Chuyển đổi ngôn ngữ tự nhiên → FilterGroup JSON.
 * Hỗ trợ: Claude (qua endpoint backend — opts.apiUrl) hoặc keyword fallback.
 *
 * Ví dụ:
 *   "lương trên 30 triệu và phòng Engineering" → { logic:'and', rules:[...] }
 *   "nhân viên senior đang active"             → { logic:'and', rules:[...] }
 */


// ── Keyword fallback engine ───────────────────────────────────

// 3. FIX: Thêm rule phủ định lên đầu danh sách
var VI_OPERATORS = [
  // Phủ định - đặt ĐẦU TIÊN để ưu tiên match
  { patterns: [/không\s+chứa|không\s+bao\s+gồm/i], op: 'notcontains' },
  { patterns: [/không\s+bắt\s+đầu/i], op: '!startswith' },
  { patterns: [/không\s+kết\s+thúc/i], op: '!endswith' },
  // Các operator khác
  { patterns: [/lớn hơn hoặc bằng|>=|từ|tối thiểu|không dưới/i], op: '>=' },
  { patterns: [/nhỏ hơn hoặc bằng|<=|tối đa|không quá/i],        op: '<=' },
  { patterns: [/lớn hơn|sau ngày|hơn|trên|>(?!=)/],               op: '>'  },
  { patterns: [/nhỏ hơn|trước ngày|dưới|</],                      op: '<'  },
  { patterns: [/không phải|không bằng|khác|ngoại trừ/i],          op: '!=' },
  { patterns: [/chứa|có|bao gồm/i],                               op: 'contains' },
  { patterns: [/bắt đầu với/i],                                    op: 'startswith' },
  { patterns: [/kết thúc với/i],                                   op: 'endswith' },
  { patterns: [/trống|rỗng|null|chưa điền/i],                     op: 'isblank' },
  { patterns: [/không trống|đã có/i],                              op: 'isnotblank' },
  { patterns: [/là|bằng|=/],                                       op: '='  },
];

function detectOperator(text) {
  // Check phủ định đặc biệt trước
  if (/không\s+chứa/i.test(text)) return 'notcontains';
  if (/không\s+bắt\s+đầu/i.test(text)) return '!startswith';
  if (/không\s+kết\s+thúc/i.test(text)) return '!endswith';
  
  for (const { patterns, op } of VI_OPERATORS) {
    if (patterns.some(p => p.test(text))) return op;
  }
  return '=';
}

// 1. & 2. NEW: extractRange và extractDate helpers
function extractNumber(text) {
  // Handle "30 triệu", "1.5 tỷ", "500k", etc.
  const m = text.match(/([\d,.]+)\s*(triệu|tỷ|ngàn|nghìn|k|m|b)?/i);
  if (!m) return null;
  let n = parseFloat(m[1].replace(/,/g, ''));
  const unit = (m[2] || '').toLowerCase();
  if (unit === 'triệu' || unit === 'm') n *= 1_000_000;
  if (unit === 'tỷ'    || unit === 'b') n *= 1_000_000_000;
  if (unit === 'ngàn'  || unit === 'nghìn' || unit === 'k') n *= 1_000;
  return n;
}

/**
 * 2. NEW: extractDate - parse ngày tháng tiếng Việt
 * Hỗ trợ: dd/mm/yyyy, dd-mm-yyyy, "ngày X tháng Y năm Z",
 *         "hôm nay", "hôm qua", "tuần trước", "tháng trước"
 */
function extractDate(text) {
  const now = new Date();
  
  // Relative dates
  if (/hôm nay/i.test(text)) return now.toISOString().slice(0, 10);
  if (/hôm qua/i.test(text)) {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  if (/tuần trước/i.test(text)) {
    const d = new Date(now);
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  }
  if (/tháng trước/i.test(text)) {
    const d = new Date(now);
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 10);
  }
  if (/năm trước/i.test(text)) {
    const d = new Date(now);
    d.setFullYear(d.getFullYear() - 1);
    return d.toISOString().slice(0, 10);
  }
  if (/đầu năm/i.test(text)) {
    return `${now.getFullYear()}-01-01`;
  }
  if (/cuối năm/i.test(text)) {
    return `${now.getFullYear()}-12-31`;
  }
  
  // dd/mm/yyyy or dd-mm-yyyy
  const m = text.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (m) {
    const day = m[1].padStart(2, '0');
    const month = m[2].padStart(2, '0');
    const year = m[3];
    return `${year}-${month}-${day}`;
  }
  
  // "ngày X tháng Y năm Z"
  const m2 = text.match(/ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/i);
  if (m2) {
    const day = m2[1].padStart(2, '0');
    const month = m2[2].padStart(2, '0');
    const year = m2[3];
    return `${year}-${month}-${day}`;
  }
  
  // "ngày X tháng Y" (current year)
  const m3 = text.match(/ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})(?!\s+năm)/i);
  if (m3) {
    const day = m3[1].padStart(2, '0');
    const month = m3[2].padStart(2, '0');
    const year = now.getFullYear();
    return `${year}-${month}-${day}`;
  }
  
  return null;
}

/**
 * 1. NEW: extractRange - parse range values for between operator
 * Patterns: "từ X đến Y", "từ X tới Y", "trong khoảng X-Y", "X đến Y"
 */
function extractRange(text) {
  // Pattern cho số: "từ 5 triệu đến 10 triệu", "từ 5 tới 10", "5-10"
  const numPattern = /từ\s+([\d.,]+\s*(?:triệu|tỷ|ngàn|nghìn|k|m|b)?)\s*(?:đến|tới|->|-)\s*([\d.,]+\s*(?:triệu|tỷ|ngàn|nghìn|k|m|b)?)/i;
  const m = text.match(numPattern);
  if (!m) return null;
  return [extractNumber(m[1]), extractNumber(m[2])];
}

/**
 * 1. NEW: extractDateRange - parse date ranges
 * Patterns: "từ 01/01/2023 đến 31/12/2023", "từ hôm nay đến tuần sau"
 */
function extractDateRange(text) {
  const datePattern = /từ\s+(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}|hôm nay|hôm qua|tuần trước|tháng trước|năm trước|đầu năm|cuối năm|ngày\s+\d{1,2}\s+tháng\s+\d{1,2}(?:\s+năm\s+\d{4})?)\s*(?:đến|tới|đến ngày|tới ngày)\s+(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}|hôm nay|hôm qua|tuần trước|tháng trước|năm trước|đầu năm|cuối năm|ngày\s+\d{1,2}\s+tháng\s+\d{1,2}(?:\s+năm\s+\d{4})?)/i;
  const m = text.match(datePattern);
  if (!m) return null;
  const startDate = extractDate(m[1]);
  const endDate = extractDate(m[2]);
  if (startDate && endDate) return [startDate, endDate];
  return null;
}

// \b của JS chỉ hiểu ký tự ASCII: /\bvà\b/ KHÔNG BAO GIỜ khớp "và" (chữ "à"
// không phải word-char) → câu "lương trên 30 triệu và active" không được tách
// và chỉ sinh 1 rule. Dùng ranh giới theo Unicode letter/number thay thế.
var WB_START = '(?<![\\p{L}\\p{N}_])';
var WB_END   = '(?![\\p{L}\\p{N}_])';

// "hoặc" nằm trong toán tử so sánh ("lớn hơn hoặc bằng") không phải từ nối
var OP_HOAC_RE = /(lớn hơn|nhỏ hơn|hơn|trên|dưới)\s+hoặc\s+bằng/giu;
var OP_HOAC_MASK = '\u0001';

var CONNECTOR_RE = new RegExp(`${WB_START}(và|hoặc|and|or)${WB_END}|[,;]`, 'giu');

/** true nếu câu dùng "hoặc"/"or" làm từ nối (không tính "lớn hơn hoặc bằng") */
function hasOrConnector(prompt) {
  const masked = prompt.replace(OP_HOAC_RE, '$1 ' + OP_HOAC_MASK + ' bằng');
  return new RegExp(`${WB_START}(hoặc|or)${WB_END}`, 'iu').test(masked);
}

/**
 * Tách câu thành các đoạn điều kiện, kèm từ nối đứng TRƯỚC mỗi đoạn
 * ('' cho đoạn đầu, 'and' | 'or'). Không cắt trong ngoặc kép, không cắt
 * "hoặc" của "lớn hơn hoặc bằng".
 */
function splitSegmentsWithConnectors(prompt) {
  const quotes = [];
  let masked = prompt
    .replace(/"([^"]+)"/g, (_, v) => { quotes.push(v); return `__Q${quotes.length - 1}__`; })
    .replace(/'([^']+)'/g, (_, v) => { quotes.push(v); return `__Q${quotes.length - 1}__`; })
    .replace(OP_HOAC_RE, '$1 ' + OP_HOAC_MASK + ' bằng');

  const out = [];
  let last = 0, conn = '';
  const push = (text, c) => {
    const restored = text
      .replace(new RegExp(OP_HOAC_MASK, 'g'), 'hoặc')
      .replace(/__Q(\d+)__/g, (_, i) => quotes[Number(i)])
      .trim();
    if (restored.length > 1) out.push({ text: restored, conn: c });
  };
  for (const m of masked.matchAll(CONNECTOR_RE)) {
    push(masked.slice(last, m.index), conn);
    const w = (m[1] || '').toLowerCase();
    conn = (w === 'hoặc' || w === 'or') ? 'or' : 'and';
    last = m.index + m[0].length;
  }
  push(masked.slice(last), conn);
  return out;
}

/** Giá trị cho cột boolean: phủ định → false, còn lại → true */
var BOOL_NEGATIVE_RE = new RegExp(
  `${WB_START}(không|chưa|ngừng|tắt|nghỉ|inactive|false|no|disabled)${WB_END}`, 'iu');
function boolValue(seg) { return !BOOL_NEGATIVE_RE.test(seg); }

/**
 * 4. NEW: splitSegments - thông minh hơn, không cắt trong ngoặc kép
 */
function splitSegments(prompt) {
  return splitSegmentsWithConnectors(prompt).map(s => s.text);
}

// ── Main AIParser class ───────────────────────────────────────
class AIParser {
  /**
   * @param {object} opts
   * opts.fields   - [{field, label, dataType}] — column definitions for context
   * opts.useAPI   - boolean — phân tích bằng Claude qua BACKEND của bạn
   * opts.apiUrl   - URL endpoint backend (bắt buộc khi useAPI=true). Trình
   *                 duyệt KHÔNG gọi thẳng api.anthropic.com: làm vậy phải
   *                 nhúng API key vào frontend (lộ key cho mọi người dùng) và
   *                 bị chặn CORS. Backend nhận POST { model, max_tokens,
   *                 system, messages } và gọi Claude bằng SDK chính thức —
   *                 xem docs/README.md (mục AIParser) để có ví dụ.
   * opts.headers  - header thêm cho request tới apiUrl (vd CSRF token)
   * opts.model    - model gửi kèm cho backend (backend có thể bỏ qua)
   */
  constructor(opts = {}) {
    this.opts = {
      fields:  opts.fields  || [],
      useAPI:  opts.useAPI  || false,
      apiUrl:  opts.apiUrl  || null,
      headers: opts.headers || {},
      model:   opts.model   || 'claude-opus-5-5',
      ...opts,
    };
  }

  /**
   * Parse a natural language prompt into a FilterGroup
   * @param {string} prompt
   * @returns {Promise<{logic, rules}>}
   */
  async parse(prompt) {
    if (!prompt?.trim()) return { logic: 'and', rules: [] };

    if (this.opts.useAPI && !this.opts.apiUrl) {
      if (!this._warnedNoUrl) {
        console.warn('[AIParser] useAPI=true nhưng chưa cấu hình apiUrl (endpoint backend) → dùng keyword parser.');
        this._warnedNoUrl = true;
      }
    } else if (this.opts.useAPI) {
      try {
        return await this._parseWithClaude(prompt);
      } catch (e) {
        console.warn('[AIParser] API failed, falling back to keyword parser:', e.message);
      }
    }

    return this._parseKeyword(prompt);
  }

  // ── Claude API parse ───────────────────────────────────────
  async _parseWithClaude(prompt) {
    const fieldDesc = this.opts.fields
      .map(f => `  - "${f.field}" (${f.label}, type: ${f.dataType})`)
      .join('\n');

    const systemPrompt = `Bạn là AI chuyển đổi câu lệnh ngôn ngữ tự nhiên tiếng Việt sang JSON filter.

COLUMNS:
${fieldDesc || '  (không có thông tin cột)'}

OPERATORS: =, !=, >, >=, <, <=, between, contains, notcontains, startswith, endswith, anyof, noneof, isblank, isnotblank

QUY TẮC QUAN TRỌNG:
1. Mỗi rule chỉ chứa GIÁ TRỊ THUẦN cho field đó — KHÔNG bao giờ gộp nhiều điều
   kiện hoặc từ khóa của field khác vào value.
2. Khi câu có nhiều điều kiện nối tiếp (tên + số + trạng thái...), PHẢI tách
   thành nhiều rule riêng biệt, mỗi rule ứng với đúng 1 field.
3. Giá trị của field dạng text (contains) CHỈ lấy phần danh từ ngay sau từ
   ngữ cảnh (nhân viên, tên, khách hàng...) — KHÔNG lấy các từ phía sau thuộc
   về điều kiện khác (lương, trạng thái, ngày...).
4. Nếu phát hiện từ khóa số/đơn vị (triệu, tỷ, k, %, VNĐ) hoặc từ khóa so sánh
   (trên, dưới, từ...đến, lớn hơn, nhỏ hơn) — đó LUÔN LÀ một rule riêng, không
   thuộc về rule text phía trước.
5. Range dùng "between" với value là array 2 phần tử [min, max].
6. Nhiều giá trị cùng field nối bằng "hoặc" dùng "anyof" với value là array.

Trả về JSON hợp lệ duy nhất — không có markdown, không có giải thích:
{"logic":"and","rules":[{"field":"...","op":"...","value":"..."}]}

VÍ DỤ ĐÚNG:
- "lương trên 30 triệu"
  → {"logic":"and","rules":[{"field":"salary","op":">","value":30000000}]}

- "nhân viên active và senior"
  → {"logic":"and","rules":[{"field":"status","op":"=","value":"active"},{"field":"level","op":"=","value":"senior"}]}

- "nhân viên An lương trên 38 triệu"
  → {"logic":"and","rules":[{"field":"name","op":"contains","value":"An"},{"field":"salary","op":">","value":38000000}]}
  (CHÚ Ý: value của "name" CHỈ là "An", KHÔNG bao gồm "lương trên 38 triệu")

- "khách hàng ABC ở Hà Nội"
  → {"logic":"and","rules":[{"field":"customer","op":"contains","value":"ABC"},{"field":"city","op":"=","value":"Hà Nội"}]}

- "lương từ 20 triệu đến 50 triệu"
  → {"logic":"and","rules":[{"field":"salary","op":"between","value":[20000000,50000000]}]}

- "phòng Engineering hoặc Sales"
  → {"logic":"and","rules":[{"field":"department","op":"anyof","value":["Engineering","Sales"]}]}

VÍ DỤ SAI (KHÔNG LÀM THEO):
- "nhân viên An lương trên 38 triệu"
  → SAI: {"rules":[{"field":"name","op":"contains","value":"An lương trên 38 triệu"}]}
  (sai vì gộp toàn bộ phần sau vào 1 rule duy nhất, bỏ sót rule salary)`;

    const response = await fetch(this.opts.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...this.opts.headers },
      body: JSON.stringify({
        model: this.opts.model,
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) throw new Error(`API ${response.status}`);
    const data = await response.json();
    // Backend có thể trả nguyên Message của Claude ({ content: [...] })
    // hoặc gọn { text: '...' }
    const text = typeof data?.text === 'string'
      ? data.text
      : (data?.content?.find?.(b => b.type === 'text')?.text || '');
    const clean = text.replace(/```json|```/g, '').trim();

    try {
      const parsed = JSON.parse(clean);
      // Validate structure
      if (!parsed.logic || !Array.isArray(parsed.rules)) throw new Error('Invalid structure');
      return parsed;
    } catch {
      throw new Error('Invalid JSON from API');
    }
  }

  // ── Keyword fallback ───────────────────────────────────────
  _parseKeyword(prompt) {
    const rules   = [];
    const fields  = this.opts.fields;
    const text    = prompt.toLowerCase();

    // Determine logic — "hoặc" của "lớn hơn hoặc bằng" không tính là OR
    let logic = hasOrConnector(prompt) ? 'or' : 'and';

    // 1. Check for "between" range FIRST (before other operators)
    const numRange = extractRange(text);
    const dateRange = extractDateRange(text);
    
    if (numRange) {
      // Find the number field
      const numField = fields.find(f => f.dataType === 'number' || f.dataType === 'currency');
      if (numField) {
        rules.push({ field: numField.field, op: 'between', value: numRange });
      }
    }
    
    if (dateRange) {
      // Find the date field
      const dateField = fields.find(f => f.dataType === 'date' || f.dataType === 'datetime');
      if (dateField) {
        rules.push({ field: dateField.field, op: 'between', value: dateRange });
      }
    }

    // 5. MỞ RỘNG: contextPatterns dynamic từ fields + 4 pattern cũ làm fallback
    const contextPatterns = [
      // Person names
      { 
        contextWords: ['nhân viên', 'nhân sự', 'người', 'bạn', 'cộng tác viên'],
        fieldMatchers: ['name', 'fullname', 'họ tên', 'tên', 'họ', 'nhân viên'],
        labelMatchers: ['tên', 'họ tên', 'nhân viên', 'người', 'họ'],
        defaultOp: 'contains'
      },
      // Product/Item names
      {
        contextWords: ['sản phẩm', 'mặt hàng', 'item', 'product', 'vật tư', 'nguyên liệu'],
        fieldMatchers: ['name', 'productname', 'tên', 'mã', 'code', 'sku', 'item'],
        labelMatchers: ['tên', 'sản phẩm', 'mã', 'code', 'sku'],
        defaultOp: 'contains'
      },
      // Customer/Company
      {
        contextWords: ['khách', 'khách hàng', 'công ty', 'đối tác', 'vendor', 'customer'],
        fieldMatchers: ['customer', 'company', 'client', 'vendor', 'tên', 'name', 'code'],
        labelMatchers: ['khách', 'công ty', 'đối tác', 'tên', 'mã'],
        defaultOp: 'contains'
      },
      // Location
      {
        contextWords: ['tại', 'ở', 'địa chỉ', 'khu vực', 'vùng', 'location', 'address'],
        fieldMatchers: ['address', 'location', 'city', 'district', 'tỉnh', 'thành phố', 'quận'],
        labelMatchers: ['địa chỉ', 'tỉnh', 'thành phố', 'quận', 'khu vực'],
        defaultOp: 'contains'
      }
    ];

    // Apply context patterns
    for (const ctxPattern of contextPatterns) {
      const hasContext = ctxPattern.contextWords.some(cw => prompt.toLowerCase().includes(cw));
      if (!hasContext) continue;

      const targetField = fields.find(f => {
        const fieldLow = f.field.toLowerCase();
        const labelLow = (f.label || '').toLowerCase();
        return ctxPattern.fieldMatchers.some(m => fieldLow.includes(m)) ||
               ctxPattern.labelMatchers.some(m => labelLow.includes(m));
      });

      if (!targetField) continue;

      for (const cw of ctxPattern.contextWords) {
        const regex = new RegExp(`${cw}\\s+([a-zA-ZÀ-ỹ0-9\\-\\s]{2,})`, 'gi');
        const matches = [...prompt.matchAll(regex)];
        for (const match of matches) {
          let value = match[1]?.trim();
          
          const skipWords = ['lương', 'làm', 'ở', 'phòng', 'và', 'hoặc', 'người', 'bạn', 'tên', 'nhân viên', 'có', 'cũng', 'mà', 'thì', 'trên', 'dưới', 'sau', 'trước', 'trong', 'ngoài', 'với', 'của', 'là', 'không', 'được', 'phải', 'senior', 'junior', 'mid', 'lead', 'manager', 'active', 'inactive', 'status'];
          if (!value || skipWords.includes(value.toLowerCase())) {
            continue;
          }
          
          // Check if this field already has a rule
          if (rules.some(r => r.field === targetField.field)) break;
          
          rules.push({ field: targetField.field, op: ctxPattern.defaultOp, value });
          break;
        }
        if (rules.some(r => r.field === targetField.field)) break;
      }
      if (rules.some(r => r.field === targetField.field)) break;
    }

    // 5. NEW: Dynamic context patterns from fields (generic pass)
    for (const f of fields) {
      if (rules.some(r => r.field === f.field)) continue;
      if (f.dataType !== 'string') continue;
      
      const label = (f.label || f.field).toLowerCase();
      // Escape regex special characters in label
      const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // Pattern: "label là value", "label chứa value", "label = value"
      const regex = new RegExp(`${escapedLabel}\\s+(?:là|chứa|=)?\\s*["']?([a-zA-ZÀ-ỹ0-9\\-\\s]{2,30}?)["']?(?:\\s+(?:và|hoặc|,|;)|$)`, 'i');
      const m = prompt.match(regex);
      if (m && m[1]?.trim()) {
        const value = m[1].trim();
        // Skip common connector words
        if (!['và', 'hoặc', 'the', 'có', 'là', 'trong', 'của'].includes(value.toLowerCase())) {
          rules.push({ field: f.field, op: 'contains', value });
        }
      }
    }

    // 4. FIX: Use smart splitSegments instead of simple split
    const segParts = splitSegmentsWithConnectors(prompt);
    // "phòng ban Kinh doanh hoặc Kỹ thuật": đoạn sau "hoặc" không nhắc tên cột
    // nào → là thêm 1 giá trị cho rule text ngay trước → gộp thành anyof.
    let orMergedIntoAnyof = 0;
    const mentionsField = segLow => fields.some(f =>
      [f.field.toLowerCase(), (f.label || '').toLowerCase()].some(a => a && segLow.includes(a)));

    segParts.forEach(({ text: seg, conn }) => {
      const segLow = seg.toLowerCase();

      if (conn === 'or' && rules.length && !mentionsField(segLow) && !/\d/.test(seg)) {
        const prev = rules[rules.length - 1];
        const prevField = fields.find(f => f.field === prev.field);
        const isText = prevField && (prevField.dataType === 'string' || prevField.dataType === 'enum' || !prevField.dataType);
        if (isText && ['=', 'contains', 'anyof'].includes(prev.op)) {
          const extra = seg.replace(/["']/g, '').trim();
          prev.value = prev.op === 'anyof' ? [...prev.value, extra] : [prev.value, extra];
          prev.op = 'anyof';
          orMergedIntoAnyof++;
          return;
        }
      }

      // 6. NEW: Check for multi-value "anyof" pattern first
      // Pattern: "field value1 hoặc value2" in same segment
      for (const f of fields) {
        if (rules.some(r => r.field === f.field)) continue;
        
        const aliases = [f.field.toLowerCase(), (f.label || '').toLowerCase()].filter(Boolean);
        const matched = aliases.some(a => a && segLow.includes(a));
        if (!matched) continue;

        // Check for "hoặc" multi-value pattern
        const multiM = seg.match(new RegExp(`(?:${aliases.join('|')})\\s+(.+?)\\s+hoặc\\s+(.+?)(?:\\s+(?:và|,|;|$))`, 'i'));
        if (multiM) {
          const values = [multiM[1].trim(), multiM[2].trim()]
            .map(v => v.replace(/["']/g, '').trim())
            .filter(v => v.length > 0);
          if (values.length >= 2) {
            rules.push({ field: f.field, op: 'anyof', value: values });
            return; // Move to next segment
          }
        }
      }

      // Standard single-value processing
      for (const f of fields) {
        if (rules.some(r => r.field === f.field)) continue;
        
        const aliases = [f.field.toLowerCase(), (f.label || '').toLowerCase()];
        const matched = aliases.some(a => a && segLow.includes(a));
        if (!matched) continue;

        let op      = detectOperator(seg);
        let value;

        if (['isblank','isnotblank'].includes(op)) {
          value = '';
        } else if (f.dataType === 'number' || f.dataType === 'currency') {
          // Check if this segment already handled by range detection
          if (rules.some(r => r.op === 'between' && r.field === f.field)) continue;
          value = extractNumber(seg);
          if (value === null) continue;
        } else if (f.dataType === 'boolean') {
          // Cột boolean luôn so "=" — "không active" / "inactive" → false.
          // (Trước đây op lấy theo từ khoá khác trong câu, vd "từ" → ">=",
          // và "inactive" chứa "active" nên bị hiểu thành true.)
          rules.push({ field: f.field, op: '=', value: boolValue(seg) });
          break;
        } else if (f.dataType === 'date' || f.dataType === 'datetime') {
          // Cột ngày: "sau" / "trước" đứng một mình cũng là so sánh
          // (bảng VI_OPERATORS chỉ có "sau ngày" / "trước ngày")
          if (op === '=') {
            if (new RegExp(`${WB_START}sau${WB_END}`, 'iu').test(seg)) op = '>';
            else if (new RegExp(`${WB_START}trước${WB_END}`, 'iu').test(seg)) op = '<';
          }
          // 2. NEW: Use extractDate for date fields
          value = extractDate(seg);
          if (value === null) {
            // Fallback: try to extract string value
            const afterAlias = aliases.reduce((s, a) => {
              if (!a) return s;
              const idx = s.toLowerCase().indexOf(a);
              return idx !== -1 ? s.slice(idx + a.length) : s;
            }, seg);
            value = afterAlias
              .replace(/lớn hơn|nhỏ hơn|bằng|chứa|là|hoặc bằng|tối thiểu|tối đa|trên|dưới|từ|sau|trước|ngày/gi, '')
              .trim();
            if (!value) continue;
          }
        } else {
          // Extract value after operator keywords
          const afterAlias = aliases.reduce((s, a) => {
            if (!a) return s;
            const idx = s.toLowerCase().indexOf(a);
            return idx !== -1 ? s.slice(idx + a.length) : s;
          }, seg);

          // Remove operator words
          value = afterAlias
            .replace(/lớn hơn|nhỏ hơn|bằng|chứa|là|hoặc bằng|tối thiểu|tối đa|trên|dưới|từ|sau|trước/gi, '')
            .trim();

          if (!value) continue;
        }

        rules.push({ field: f.field, op, value });
        break;
      }
    });

    // Mọi "hoặc" đều đã được gộp thành anyof trong cùng 1 rule → các rule
    // còn lại nối với nhau bằng AND
    if (logic === 'or' && orMergedIntoAnyof && !segParts.some((p, i) => i > 0 && p.conn === 'or' && mentionsField(p.text.toLowerCase()))) {
      logic = 'and';
    }

    // Heuristic: detect active/inactive, level keywords
    if (!rules.length) {
      for (const f of fields) {
        if (f.dataType !== 'string' && f.dataType !== 'enum') continue;
        const fieldLow = f.field.toLowerCase();
        const words = text.match(/\b[a-zA-ZÀ-ỹ]+\b/g) || [];
        for (const word of words) {
          if (['và','hoặc','the','có','là','trong','của'].includes(word)) continue;
          if (word.length > 2) {
            rules.push({ field: f.field, op: 'contains', value: word });
            break;
          }
        }
        if (rules.length) break;
      }
    }

    return { logic, rules };
  }

  /**
   * Suggest example prompts based on field definitions
   * 7. NEW: Thêm ví dụ cho between, date, anyof
   */
  getSuggestions() {
    const examples = [];
    const fields = this.opts.fields;

    fields.forEach(f => {
      const label = f.label || f.field;
      
      if (f.dataType === 'number' || f.dataType === 'currency') {
        examples.push(`${label} trên 1 triệu`);
        examples.push(`${label} từ 5 triệu đến 10 triệu`);
        examples.push(`${label} trong khoảng 10-50 triệu`);
      }
      if (f.dataType === 'string') {
        examples.push(`${label} chứa "..."`);
        examples.push(`${label} bắt đầu với "A"`);
        examples.push(`${label} là Engineering hoặc Sales`);
      }
      if (f.dataType === 'date' || f.dataType === 'datetime') {
        examples.push(`${label} sau 01/01/2023`);
        examples.push(`${label} từ 01/01/2023 đến 31/12/2023`);
        examples.push(`${label} hôm nay`);
        examples.push(`${label} hôm qua`);
        examples.push(`${label} tháng trước`);
      }
      if (f.dataType === 'boolean') {
        examples.push(`${label} có / không có`);
      }
      if (f.dataType === 'enum') {
        examples.push(`${label} là value1 hoặc value2`);
      }
    });

    // Add general examples
    examples.push('tất cả nhân viên active');
    examples.push('không chứa "test"');
    examples.push('từ 10 triệu đến 20 triệu và phòng Engineering');

    // Remove duplicates and limit
    return [...new Set(examples)].slice(0, 15);
  }
}

// ═══════════════════════════════════════════════════════════
// AI SEARCH BAR WIDGET
// ═══════════════════════════════════════════════════════════
/**
 * Renders an AI-powered search bar that parses natural language and
 * applies it as filter to a target grid or QueryBuilder.
 */
class AISearchBar {
  constructor(container, opts = {}) {
    this.el = typeof container === 'string' ? document.querySelector(container) : container;
    this.opts = {
      parser:     opts.parser     || null,  // AIParser instance
      onFilter:   opts.onFilter   || null,  // (filterGroup) => void
      placeholder:opts.placeholder|| '🤖 Tìm kiếm bằng ngôn ngữ tự nhiên... (VD: "lương > 30tr và senior")',
      useAPI:     opts.useAPI     || false,
      ...opts,
    };

    this._parser = this.opts.parser || new AIParser({
      fields:  opts.fields  || [],
      useAPI:  opts.useAPI  || false,
      apiUrl:  opts.apiUrl  || null,
      headers: opts.headers || {},
      ...(opts.model ? { model: opts.model } : {}),
    });

    this._build();
  }

  _build() {
    this.el.innerHTML = `
      <div class="apx-ai-bar">
        <div class="apx-ai-icon" title="AI Search">🤖</div>
        <input class="apx-ai-input" type="text" placeholder="${esc(this.opts.placeholder)}" autocomplete="off" spellcheck="false">
        <button class="apx-ai-parse-btn" title="Parse (Enter)">→</button>
        <div class="apx-ai-status" style="display:none">
          <div class="apx-ai-spinner"></div>
          <span>Đang phân tích...</span>
        </div>
      </div>
      <div class="apx-ai-result" style="display:none"></div>
    `;

    this._$input  = this.el.querySelector('.apx-ai-input');
    this._$btn    = this.el.querySelector('.apx-ai-parse-btn');
    this._$status = this.el.querySelector('.apx-ai-status');
    this._$result = this.el.querySelector('.apx-ai-result');

    const parse = () => this._doParse();
    this._$btn.addEventListener('click', parse);
    this._$input.addEventListener('keydown', e => { if (e.key === 'Enter') parse(); });
  }

  async _doParse() {
    const prompt = this._$input.value.trim();
    if (!prompt) return;

    this._$btn.disabled    = true;
    this._$status.style.display = 'flex';
    this._$result.style.display = 'none';

    try {
      const filter = await this._parser.parse(prompt);
      this._$result.style.display = 'block';
      this._$result.innerHTML = `
        <div class="apx-ai-parsed-label">Đã hiểu:</div>
        <code class="apx-ai-parsed-json">${esc(JSON.stringify(filter, null, 2))}</code>
        <button class="apx-ai-apply-btn">✓ Áp dụng filter này</button>
        <button class="apx-ai-clear-btn">✕</button>
      `;
      this._$result.querySelector('.apx-ai-apply-btn').addEventListener('click', () => {
        this.opts.onFilter?.(filter);
        this._$result.style.display = 'none';
      });
      this._$result.querySelector('.apx-ai-clear-btn').addEventListener('click', () => {
        this._$result.style.display = 'none';
      });
    } catch (err) {
      this._$result.style.display = 'block';
      this._$result.innerHTML = `<div class="apx-ai-error">✕ Không thể phân tích: ${esc(err.message)}</div>`;
    } finally {
      this._$btn.disabled    = false;
      this._$status.style.display = 'none';
    }
  }

  clear() {
    this._$input.value = '';
    this._$result.style.display = 'none';
  }
}

// ── ChartPanel.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ChartPanel.js
 */
/**
 * ApexGrid v2.0 — ChartPanel.js
 * Micro-charts thuần SVG: Sparkline (line/area/bar), Donut, Progress Bar.
 * Dùng inline trong grid cells (cellTemplate) hoặc standalone.
 * Zero dependency — tất cả bằng SVG thuần.
 */


// ── Tiny palette ─────────────────────────────────────────────
var PALETTE = [
  '#2563eb','#7c3aed','#db2777','#dc2626',
  '#d97706','#16a34a','#0891b2','#9333ea',
];

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  return el;
}

function minMax(data) {
  const nums = data.filter(v => v != null && !isNaN(v));
  return { min: Math.min(...nums), max: Math.max(...nums) };
}

function scaleY(val, min, max, h, pad = 3) {
  if (max === min) return h / 2;
  return pad + ((1 - (val - min) / (max - min)) * (h - pad * 2));
}

// ═══════════════════════════════════════════════════════════
// SPARKLINE  (line / area / bar)
// ═══════════════════════════════════════════════════════════
class Sparkline {
  /**
   * @param {HTMLElement|string} container
   * @param {object} opts
   *   opts.data       number[]
   *   opts.type       'line' | 'area' | 'bar'
   *   opts.color      hex string
   *   opts.width      number (px)
   *   opts.height     number (px)
   *   opts.lineWidth  number
   *   opts.showDots   boolean
   *   opts.showTooltip boolean
   *   opts.animate    boolean
   */
  constructor(container, opts = {}) {
    this.el = typeof container === 'string' ? document.querySelector(container) : container;
    this.opts = {
      data:        opts.data        || [],
      type:        opts.type        || 'line',
      color:       opts.color       || PALETTE[0],
      width:       opts.width       || 120,
      height:      opts.height      || 36,
      lineWidth:   opts.lineWidth   || 2,
      showDots:    opts.showDots    !== false,
      showTooltip: opts.showTooltip !== false,
      animate:     opts.animate     !== false,
      fillOpacity: opts.fillOpacity || 0.15,
    };
    this._render();
  }

  _render() {
    const { data, type, color, width, height, lineWidth, showDots, animate, fillOpacity } = this.opts;
    if (!data.length) { this.el.innerHTML = ''; return; }

    const { min, max } = minMax(data);
    const n    = data.length;
    const step = width / Math.max(n - 1, 1);
    const pad  = 3;

    const svg = svgEl('svg', { width, height, style: 'display:block;overflow:visible' });

    if (type === 'bar') {
      const bw = Math.max(1, step * 0.6);
      data.forEach((v, i) => {
        if (v == null) return;
        const barH = Math.max(2, ((v - min) / (Math.max(max - min, 1))) * (height - pad * 2));
        const x    = i * step - bw / 2;
        const y    = height - pad - barH;
        const rect = svgEl('rect', {
          x, y, width: bw, height: barH,
          fill: color, rx: 1,
          opacity: animate ? 0 : 1,
        });
        if (animate) {
          rect.style.transition = `opacity .3s ease ${i * 20}ms, height .4s ease ${i * 20}ms`;
          requestAnimationFrame(() => requestAnimationFrame(() => { rect.setAttribute('opacity', 1); }));
        }
        svg.appendChild(rect);
      });
    } else {
      // Compute points
      const pts = data.map((v, i) => ({
        x: i * step,
        y: v != null ? scaleY(v, min, max, height, pad) : null,
      }));

      const valid = pts.filter(p => p.y != null);
      if (!valid.length) { this.el.innerHTML = ''; return; }

      // Line path
      const d = valid.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

      if (type === 'area') {
        const areaD = `${d} L ${valid[valid.length - 1].x} ${height - pad} L ${valid[0].x} ${height - pad} Z`;
        svg.appendChild(svgEl('path', {
          d: areaD,
          fill: color,
          'fill-opacity': fillOpacity,
          stroke: 'none',
        }));
      }

      const line = svgEl('path', {
        d,
        fill: 'none',
        stroke: color,
        'stroke-width': lineWidth,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      });

      if (animate) {
        const len = line.getTotalLength?.() || 500;
        line.style.strokeDasharray = len;
        line.style.strokeDashoffset = len;
        line.style.transition = 'stroke-dashoffset .6s ease';
        requestAnimationFrame(() => requestAnimationFrame(() => { line.style.strokeDashoffset = 0; }));
      }
      svg.appendChild(line);

      // Last value dot
      if (showDots && valid.length) {
        const last = valid[valid.length - 1];
        svg.appendChild(svgEl('circle', {
          cx: last.x, cy: last.y, r: 3,
          fill: color, stroke: '#fff', 'stroke-width': 1.5,
        }));
      }
    }

    this.el.innerHTML = '';
    this.el.appendChild(svg);

    // Tooltip
    if (this.opts.showTooltip) this._bindTooltip(svg, data, min, max, width, height);
  }

  _bindTooltip(svg, data, min, max, w, h) {
    const n    = data.length;
    const step = w / Math.max(n - 1, 1);
    const tip  = document.createElement('div');
    tip.style.cssText = 'position:fixed;padding:4px 8px;background:#1e293b;color:#f1f5f9;border-radius:5px;font-size:11px;font-family:"DM Sans",system-ui;pointer-events:none;opacity:0;transition:opacity .12s;z-index:9999;white-space:nowrap';
    document.body.appendChild(tip);

    svg.addEventListener('mousemove', (e) => {
      const rect = svg.getBoundingClientRect();
      const x    = e.clientX - rect.left;
      const idx  = Math.round(x / step);
      if (idx >= 0 && idx < n && data[idx] != null) {
        tip.textContent = typeof data[idx] === 'number'
          ? data[idx].toLocaleString('vi-VN')
          : data[idx];
        tip.style.left    = (e.clientX + 10) + 'px';
        tip.style.top     = (e.clientY - 28) + 'px';
        tip.style.opacity = '1';
      }
    });
    svg.addEventListener('mouseleave', () => { tip.style.opacity = '0'; });
  }

  setData(data) {
    this.opts.data = data;
    this._render();
  }

  /** Factory for grid cellTemplate */
  static cellTemplate(field, opts = {}) {
    return (val, row) => {
      const div = document.createElement('div');
      div.style.cssText = 'display:inline-block;vertical-align:middle';
      const sp = new Sparkline(div, { ...opts, data: Array.isArray(val) ? val : [val] });
      return div.outerHTML;
    };
  }
}

// ═══════════════════════════════════════════════════════════
// DONUT CHART
// ═══════════════════════════════════════════════════════════
class DonutChart {
  /**
   * @param {HTMLElement|string} container
   * @param {object} opts
   *   opts.data       [{ label, value, color? }]
   *   opts.size       number (px) — diameter
   *   opts.thickness  number (px) — ring thickness
   *   opts.showLegend boolean
   *   opts.centerText string | null
   *   opts.animate    boolean
   */
  constructor(container, opts = {}) {
    this.el = typeof container === 'string' ? document.querySelector(container) : container;
    this.opts = {
      data:        opts.data        || [],
      size:        opts.size        || 140,
      thickness:   opts.thickness   || 28,
      showLegend:  opts.showLegend  !== false,
      centerText:  opts.centerText  || null,
      centerSub:   opts.centerSub   || '',
      animate:     opts.animate     !== false,
      gap:         opts.gap         || 2,
    };
    this._render();
  }

  _render() {
    const { data, size, thickness, showLegend, centerText, centerSub, animate, gap } = this.opts;
    if (!data.length) { this.el.innerHTML = ''; return; }

    const total  = data.reduce((s, d) => s + (d.value || 0), 0);
    if (!total)  { this.el.innerHTML = ''; return; }

    const r      = (size - thickness) / 2;
    const cx     = size / 2;
    const cy     = size / 2;
    const circ   = 2 * Math.PI * r;

    const wrap   = document.createElement('div');
    wrap.style.cssText = `display:flex;align-items:center;gap:16px;flex-wrap:wrap;font-family:'DM Sans',system-ui,sans-serif`;

    const svg    = svgEl('svg', { width: size, height: size, viewBox: `0 0 ${size} ${size}` });

    // Background ring
    svg.appendChild(svgEl('circle', {
      cx, cy, r,
      fill: 'none',
      stroke: '#f1f5f9',
      'stroke-width': thickness,
    }));

    let offset = -Math.PI / 2; // start from top
    const gapRad = gap / r;

    data.forEach((seg, i) => {
      const color = seg.color || PALETTE[i % PALETTE.length];
      const frac  = (seg.value || 0) / total;
      const arc   = frac * 2 * Math.PI - (data.length > 1 ? gapRad : 0);
      const dash  = arc * r;
      const start = offset + (data.length > 1 ? gapRad / 2 : 0);

      const arc_el = svgEl('circle', {
        cx, cy, r,
        fill: 'none',
        stroke: color,
        'stroke-width': thickness,
        'stroke-dasharray': `${dash} ${circ}`,
        'stroke-dashoffset': -start * r,
        'stroke-linecap': 'round',
      });

      if (animate) {
        arc_el.style.strokeDasharray = `0 ${circ}`;
        arc_el.style.transition = `stroke-dasharray .6s ease ${i * 80}ms`;
        requestAnimationFrame(() => requestAnimationFrame(() => {
          arc_el.style.strokeDasharray = `${dash} ${circ}`;
        }));
      }

      // Hover
      arc_el.style.cursor = 'pointer';
      arc_el.addEventListener('mouseenter', () => { arc_el.style.opacity = '.75'; arc_el.style.strokeWidth = thickness + 4; });
      arc_el.addEventListener('mouseleave', () => { arc_el.style.opacity = '1';   arc_el.style.strokeWidth = thickness; });

      svg.appendChild(arc_el);
      offset += arc + (data.length > 1 ? gapRad : 0);
    });

    // Center text
    if (centerText !== null) {
      const textEl = svgEl('text', { x: cx, y: cy - 4, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-family': "'DM Sans',system-ui", 'font-size': size / 7, 'font-weight': '800', fill: '#0f172a' });
      textEl.textContent = centerText;
      svg.appendChild(textEl);
      if (centerSub) {
        const sub = svgEl('text', { x: cx, y: cy + size / 8, 'text-anchor': 'middle', 'font-family': "'DM Sans',system-ui", 'font-size': size / 10, fill: '#94a3b8' });
        sub.textContent = centerSub;
        svg.appendChild(sub);
      }
    }

    wrap.appendChild(svg);

    // Legend
    if (showLegend) {
      const legend = document.createElement('div');
      legend.style.cssText = 'display:flex;flex-direction:column;gap:6px;font-size:12px';
      data.forEach((seg, i) => {
        const color = seg.color || PALETTE[i % PALETTE.length];
        const pct   = ((seg.value / total) * 100).toFixed(1);
        const row   = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;gap:7px';
        row.innerHTML = `
          <span style="width:10px;height:10px;border-radius:50%;background:${color};flex-shrink:0"></span>
          <span style="color:#374151;font-weight:600;white-space:nowrap">${esc(seg.label)}</span>
          <span style="color:#94a3b8;margin-left:auto;padding-left:12px;font-variant-numeric:tabular-nums">${pct}%</span>`;
        legend.appendChild(row);
      });
      wrap.appendChild(legend);
    }

    this.el.innerHTML = '';
    this.el.appendChild(wrap);
  }

  setData(data) { this.opts.data = data; this._render(); }
}

// ═══════════════════════════════════════════════════════════
// MINI BAR CHART (grouped/stacked)
// ═══════════════════════════════════════════════════════════
class MiniBarChart {
  constructor(container, opts = {}) {
    this.el = typeof container === 'string' ? document.querySelector(container) : container;
    this.opts = {
      data:       opts.data       || [],  // [{ label, values: [n, n, ...] }] or [{ label, value }]
      colors:     opts.colors     || PALETTE,
      width:      opts.width      || 260,
      height:     opts.height     || 140,
      barPad:     opts.barPad     || 0.2,
      showLabels: opts.showLabels !== false,
      showValues: opts.showValues !== false,
      horizontal: opts.horizontal || false,
      animate:    opts.animate    !== false,
    };
    this._render();
  }

  _render() {
    const { data, colors, width, height, barPad, showLabels, showValues, animate } = this.opts;
    if (!data.length) { this.el.innerHTML = ''; return; }

    const padL = 8, padR = 8, padT = 16, padB = showLabels ? 28 : 12;
    const innerW = width  - padL - padR;
    const innerH = height - padT - padB;

    // Normalize: support both {label, value} and {label, values:[]}
    const normalized = data.map(d => ({
      label:  d.label || '',
      values: Array.isArray(d.values) ? d.values : [d.value || 0],
    }));

    const seriesCount = Math.max(...normalized.map(d => d.values.length));
    const allVals     = normalized.flatMap(d => d.values).filter(v => v != null);
    const maxVal      = Math.max(...allVals, 1);
    const groupW      = innerW / normalized.length;
    const barW        = (groupW * (1 - barPad)) / seriesCount;

    const svg = svgEl('svg', { width, height, style: 'overflow:visible;display:block' });
    const g   = svgEl('g',   { transform: `translate(${padL},${padT})` });

    // Grid lines
    [0.25, 0.5, 0.75, 1].forEach(f => {
      const y = innerH * (1 - f);
      const line = svgEl('line', { x1: 0, x2: innerW, y1: y, y2: y, stroke: '#f1f5f9', 'stroke-width': 1 });
      g.appendChild(line);
    });

    normalized.forEach((group, gi) => {
      const groupX = gi * groupW + groupW * barPad / 2;

      group.values.forEach((val, si) => {
        if (val == null) return;
        const barH  = Math.max(2, (val / maxVal) * innerH);
        const x     = groupX + si * barW;
        const y     = innerH - barH;
        const color = colors[si % colors.length];

        const rect  = svgEl('rect', {
          x, y: animate ? innerH : y,
          width: barW - 1, height: animate ? 0 : barH,
          fill: color, rx: 2,
        });

        if (animate) {
          rect.style.transition = `y .45s ease ${(gi * seriesCount + si) * 40}ms, height .45s ease ${(gi * seriesCount + si) * 40}ms`;
          requestAnimationFrame(() => requestAnimationFrame(() => {
            rect.setAttribute('y', y);
            rect.setAttribute('height', barH);
          }));
        }
        g.appendChild(rect);

        // Value label on top
        if (showValues && barH > 14) {
          const vt = svgEl('text', {
            x: x + (barW - 1) / 2, y: y - 3,
            'text-anchor': 'middle',
            'font-size': 9,
            'font-family': "'DM Sans',system-ui",
            fill: '#64748b',
          });
          vt.textContent = val >= 1000
            ? (val / 1000000 >= 1 ? (val/1000000).toFixed(1) + 'M' : (val/1000).toFixed(0) + 'K')
            : val;
          g.appendChild(vt);
        }
      });

      // X label
      if (showLabels) {
        const lbl = svgEl('text', {
          x: groupX + (groupW * (1 - barPad)) / 2, y: innerH + 14,
          'text-anchor': 'middle',
          'font-size': 10,
          'font-family': "'DM Sans',system-ui",
          fill: '#94a3b8',
        });
        lbl.textContent = group.label.length > 8 ? group.label.slice(0, 7) + '…' : group.label;
        g.appendChild(lbl);
      }
    });

    svg.appendChild(g);
    this.el.innerHTML = '';
    this.el.appendChild(svg);
  }

  setData(data) { this.opts.data = data; this._render(); }
}

// ═══════════════════════════════════════════════════════════
// CHART PANEL  (full summary panel with multiple charts)
// ═══════════════════════════════════════════════════════════
class ChartPanel {
  /**
   * Render a stats + chart panel above/below a grid.
   * @param {HTMLElement|string} container
   * @param {object} opts
   *   opts.title    string
   *   opts.metrics  [{ label, value, change, color, sparkData, sparkType }]
   *   opts.charts   [{ type:'donut'|'bar', title, ... }]
   */
  constructor(container, opts = {}) {
    this.el = typeof container === 'string' ? document.querySelector(container) : container;
    this.opts = { title: '', metrics: [], charts: [], ...opts };
    this._render();
  }

  _render() {
    const { title, metrics, charts } = this.opts;
    this.el.innerHTML = '';
    this.el.className += ' apx-chart-panel';

    if (title) {
      const h = document.createElement('div');
      h.className = 'apx-cp-title';
      h.textContent = title;
      this.el.appendChild(h);
    }

    // Metric cards
    if (metrics.length) {
      const grid = document.createElement('div');
      grid.className = 'apx-cp-metrics';
      metrics.forEach(m => {
        const card = document.createElement('div');
        card.className = 'apx-cp-metric';
        const isPos  = typeof m.change === 'number' ? m.change >= 0 : true;
        const chgStr = m.change != null ? `${isPos ? '▲' : '▼'} ${Math.abs(m.change)}%` : '';
        card.innerHTML = `
          <div class="apx-cp-metric-label">${esc(m.label)}</div>
          <div class="apx-cp-metric-value" style="color:${esc(m.color || '#0f172a')}">${esc(m.value)}</div>
          ${chgStr ? `<div class="apx-cp-metric-change ${isPos ? 'pos' : 'neg'}">${chgStr}</div>` : ''}
          <div class="apx-cp-metric-spark" id="sp_${Math.random().toString(36).slice(2,8)}"></div>
        `;
        grid.appendChild(card);

        if (m.sparkData?.length) {
          const spEl = card.querySelector('.apx-cp-metric-spark');
          new Sparkline(spEl, {
            data:   m.sparkData,
            type:   m.sparkType || 'area',
            color:  m.color || PALETTE[0],
            width:  120,
            height: 32,
            showDots: false,
          });
        }
      });
      this.el.appendChild(grid);
    }

    // Chart area
    if (charts.length) {
      const row = document.createElement('div');
      row.className = 'apx-cp-charts';
      charts.forEach(ch => {
        const card = document.createElement('div');
        card.className = 'apx-cp-chart-card';
        if (ch.title) {
          const t = document.createElement('div');
          t.className = 'apx-cp-chart-title';
          t.textContent = ch.title;
          card.appendChild(t);
        }
        const wrap = document.createElement('div');
        card.appendChild(wrap);
        row.appendChild(card);

        if (ch.type === 'donut') {
          new DonutChart(wrap, ch);
        } else if (ch.type === 'bar' || ch.type === 'minbar') {
          new MiniBarChart(wrap, ch);
        } else if (ch.type === 'sparkline') {
          new Sparkline(wrap, ch);
        }
      });
      this.el.appendChild(row);
    }
  }

  update(opts) {
    Object.assign(this.opts, opts);
    this._render();
  }
}

// ── ColumnChooser.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — ColumnChooser.js
 */
/**
 * ApexGrid v2.0 — ColumnChooser.js
 * Dialog cho phép người dùng bật/tắt và sắp xếp lại cột.
 * Hỗ trợ drag-drop reorder, search cột, lưu trạng thái qua StateManager.
 */
class ColumnChooser {
  /**
   * @param {ApexGrid} grid - instance of ApexGrid
   * @param {object}   opts
   *   opts.title     string
   *   opts.onApply   fn(visibleFields[])
   */
  constructor(grid, opts = {}) {
    this.grid = grid;
    this.opts = {
      title:   opts.title   || 'Chọn cột hiển thị',
      onApply: opts.onApply || null,
      ...opts,
    };
    this._el     = null;
    this._state  = null; // working copy
    
    // Store original columns on first open
    if (!grid._originalColumns) {
      grid._originalColumns = JSON.parse(JSON.stringify(grid.opts.columns || []));
    }
  }

  // ── Open ────────────────────────────────────────────────
  open() {
    if (this._el) { this.close(); return; }

    // Get full column list from stored original (includes all columns, even hidden ones)
    const allCols = this.grid._originalColumns || this.grid.opts.columns || [];
    
    // Get currently visible columns (from grid._cols)
    const visibleCols = this.grid._cols || [];
    const visibleSet = new Set(visibleCols.map(c => c.field));

    // Build state from full column list, marking which are currently visible
    this._state = allCols.map(c => ({
      field:   c.field,
      caption: c.caption || c.field,
      visible: visibleSet.has(c.field),  // true if currently in grid._cols
    }));

    this._build();
  }

  close() {
    this._el?.remove();
    this._el    = null;
    document.removeEventListener('keydown', this._escHandler);
  }

  // ── Build DOM ────────────────────────────────────────────
  _build() {
    const backdrop = document.createElement('div');
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:8000;background:rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;backdrop-filter:blur(2px);animation:apx-fade-in .15s ease';
    this._el = backdrop;

    backdrop.innerHTML = `
      <div class="apx-cc-dialog" style="background:#fff;border-radius:14px;width:380px;max-width:95vw;max-height:80vh;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.2);font-family:'DM Sans','Segoe UI',system-ui,sans-serif;overflow:hidden;animation:apx-dialog-in .2s cubic-bezier(.34,1.56,.64,1)">
        <div style="padding:16px 20px 12px;border-bottom:1px solid #f1f5f9;display:flex;align-items:center;justify-content:space-between">
          <div style="font-size:15px;font-weight:700;color:#0f172a">${this.opts.title}</div>
          <button class="apx-cc-close" style="background:transparent;border:none;font-size:18px;color:#94a3b8;cursor:pointer;line-height:1;padding:0">&times;</button>
        </div>
        <div style="padding:10px 16px;border-bottom:1px solid #f4f4f5">
          <div style="position:relative">
            <span style="position:absolute;left:9px;top:50%;transform:translateY(-50%);font-size:13px;color:#94a3b8">🔍</span>
            <input class="apx-cc-search" type="text" placeholder="Tìm cột..." style="width:100%;padding:7px 10px 7px 30px;border:1.5px solid #e2e8f0;border-radius:7px;font-family:inherit;font-size:13px;outline:none;box-sizing:border-box" autocomplete="off">
          </div>
        </div>
        <div class="apx-cc-hint" style="padding:6px 16px 2px;font-size:11px;color:#94a3b8">Kéo để sắp xếp · Tích để ẩn/hiện</div>
        <div class="apx-cc-list" style="flex:1;overflow-y:auto;padding:6px 8px"></div>
        <div style="padding:12px 16px;border-top:1px solid #f1f5f9;display:flex;gap:8px;justify-content:flex-end;background:#fafafa">
          <button class="apx-cc-reset" style="padding:7px 14px;border-radius:7px;border:1.5px solid #e2e8f0;background:#fff;font-family:inherit;font-size:13px;font-weight:600;color:#64748b;cursor:pointer">↺ Reset</button>
          <button class="apx-cc-cancel" style="padding:7px 14px;border-radius:7px;border:1.5px solid #e2e8f0;background:#fff;font-family:inherit;font-size:13px;font-weight:600;color:#64748b;cursor:pointer">Hủy</button>
          <button class="apx-cc-apply" style="padding:7px 18px;border-radius:7px;border:1.5px solid #2563eb;background:#2563eb;font-family:inherit;font-size:13px;font-weight:700;color:#fff;cursor:pointer">✓ Áp dụng</button>
        </div>
      </div>`;

    document.body.appendChild(backdrop);

    const listEl   = backdrop.querySelector('.apx-cc-list');
    const searchEl = backdrop.querySelector('.apx-cc-search');

    this._renderList(listEl, '');

    searchEl.addEventListener('input', () => this._renderList(listEl, searchEl.value.trim()));
    backdrop.querySelector('.apx-cc-close').addEventListener('click',  () => this.close());
    backdrop.querySelector('.apx-cc-cancel').addEventListener('click', () => this.close());
    backdrop.querySelector('.apx-cc-reset').addEventListener('click',  () => {
      this._state.forEach(c => { c.visible = true; });
      this._renderList(listEl, searchEl.value);
    });
    backdrop.querySelector('.apx-cc-apply').addEventListener('click',  () => this._apply());
    backdrop.addEventListener('click', e => { if (e.target === backdrop) this.close(); });

    this._escHandler = (e) => { if (e.key === 'Escape') this.close(); };
    document.addEventListener('keydown', this._escHandler);

    // Ensure animation keyframes exist
    if (!document.querySelector('#apx-anim-style')) {
      const s = document.createElement('style');
      s.id = 'apx-anim-style';
      s.textContent = `@keyframes apx-fade-in{from{opacity:0}to{opacity:1}}@keyframes apx-dialog-in{from{transform:scale(.85) translateY(20px);opacity:0}to{transform:scale(1) translateY(0);opacity:1}}`;
      document.head.appendChild(s);
    }

    setTimeout(() => searchEl.focus(), 50);
  }

  _renderList(listEl, search) {
    listEl.innerHTML = '';
    const filtered = search
      ? this._state.filter(c => c.caption.toLowerCase().includes(search.toLowerCase()) || c.field.toLowerCase().includes(search.toLowerCase()))
      : this._state;

    filtered.forEach((col, idx) => {
      const item = document.createElement('div');
      item.className = 'apx-cc-item';
      item.draggable = true;
      item.dataset.field = col.field;
      item.style.cssText = `display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:7px;cursor:grab;transition:background .12s;user-select:none;${col.visible ? '' : 'opacity:.55'}`;

      item.innerHTML = `
        <span style="color:#cbd5e1;font-size:15px;line-height:1;flex-shrink:0">⠿</span>
        <input type="checkbox" ${col.visible ? 'checked' : ''} style="width:15px;height:15px;accent-color:#2563eb;flex-shrink:0;cursor:pointer">
        <span style="flex:1;font-size:13.5px;font-weight:500;color:#1e293b">${col.caption}</span>
        <span style="font-size:11px;color:#94a3b8;font-family:'DM Mono',monospace">${col.field}</span>`;

      item.querySelector('input').addEventListener('change', e => {
        const c = this._state.find(s => s.field === col.field);
        if (c) c.visible = e.target.checked;
        item.style.opacity = e.target.checked ? '1' : '.55';
      });

      // Hover
      item.addEventListener('mouseenter', () => { if (!item.classList.contains('dragging')) item.style.background = '#f8fafc'; });
      item.addEventListener('mouseleave', () => { item.style.background = ''; });

      // Drag-drop reorder
      item.addEventListener('dragstart', e => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', col.field);
        item.classList.add('dragging');
        item.style.opacity = '.4';
      });
      item.addEventListener('dragend', () => {
        item.classList.remove('dragging');
        listEl.querySelectorAll('.apx-cc-item').forEach(el => { el.style.opacity = this._state.find(s => s.field === el.dataset.field)?.visible ? '1' : '.55'; el.style.borderTop = ''; });
      });
      item.addEventListener('dragover', e => {
        e.preventDefault();
        listEl.querySelectorAll('.apx-cc-item').forEach(el => el.style.borderTop = '');
        item.style.borderTop = '2px solid #2563eb';
      });
      item.addEventListener('drop', e => {
        e.preventDefault();
        const srcField = e.dataTransfer.getData('text/plain');
        const srcIdx   = this._state.findIndex(c => c.field === srcField);
        const dstIdx   = this._state.findIndex(c => c.field === col.field);
        if (srcIdx !== -1 && dstIdx !== -1 && srcIdx !== dstIdx) {
          const [moved] = this._state.splice(srcIdx, 1);
          this._state.splice(dstIdx, 0, moved);
          this._renderList(listEl, search);
        }
      });

      listEl.appendChild(item);
    });

    if (!filtered.length) {
      listEl.innerHTML = `<div style="text-align:center;padding:20px;color:#94a3b8;font-size:13px">Không tìm thấy cột nào</div>`;
    }
  }

  _apply() {
    const visible = this._state.filter(c => c.visible).map(c => c.field);

    // Rebuild grid columns - use _originalColumns to preserve full column config
    const allOpts = this.grid._originalColumns || this.grid.opts.columns || [];
    const colMap  = {};
    allOpts.forEach(c => { colMap[c.field] = c; });

    const newCols = this._state
      .filter(c => c.visible)
      .map(c => colMap[c.field] || { field: c.field, caption: c.caption });

    this.grid.opts.columns = newCols;
    this.grid._cols = newCols;
    this.grid._colsReady = true;
    
    // Re-render grid
    if (typeof this.grid._renderHeaders === 'function') {
      this.grid._renderHeaders();
    }
    if (typeof this.grid._renderBody === 'function') {
      this.grid._renderBody();
    }
    if (typeof this.grid.render === 'function') {
      this.grid.render();
    }

    // Persist
    if (this.grid._stateMgr?.saveHiddenColumns) {
      this.grid._stateMgr.saveHiddenColumns(
        this._state.filter(c => !c.visible).map(c => c.field)
      );
    }

    this.opts.onApply?.(visible);
    this.close();
  }

  /** Static helper: add "Columns" button to an ApexGrid toolbar */
  static attachToGrid(grid, buttonLabel = '⊞ Cột') {
    const chooser = new ColumnChooser(grid);
    const btn     = document.createElement('button');
    btn.className = 'apx-btn apx-btn-ghost';
    btn.textContent = buttonLabel;
    btn.addEventListener('click', () => chooser.open());
    grid._$toolbar?.querySelector('.apx-toolbar-left')?.appendChild(btn);
    return chooser;
  }
}

// ── MasterDetail.js ──────────────────────────────────
/**
 * ApexGrid v2.0 — MasterDetail.js
 */
/**
 * ApexGrid v2.0 — MasterDetail.js
 * Expandable detail rows: click expand → sub-grid, form, or custom HTML.
 * Tích hợp với ApexGrid qua plugin pattern.
 */
class MasterDetail {
  /**
   * @param {ApexGrid} grid
   * @param {object}   opts
   *   opts.detailTemplate  fn(row, detailEl) — render nội dung detail
   *   opts.detailHeight    number | 'auto'   — fixed height or auto
   *   opts.expandIcon      string   (HTML)
   *   opts.collapseIcon    string   (HTML)
   *   opts.expandOnRowClick boolean
   *   opts.singleExpand    boolean  — collapse others when one opens
   *   opts.animDuration    number   (ms)
   *   opts.onExpand        fn(row)
   *   opts.onCollapse      fn(row)
   */
  constructor(grid, opts = {}) {
    this.grid = grid;
    this.opts = {
      detailTemplate:    opts.detailTemplate    || ((row, el) => { el.textContent = JSON.stringify(row); }),
      detailHeight:      opts.detailHeight      || 'auto',
      expandIcon:        opts.expandIcon        || '▶',
      collapseIcon:      opts.collapseIcon      || '▼',
      expandOnRowClick:  opts.expandOnRowClick  || false,
      singleExpand:      opts.singleExpand      !== false,
      animDuration:      opts.animDuration      || 220,
      onExpand:          opts.onExpand          || null,
      onCollapse:        opts.onCollapse        || null,
    };

    this._expanded = new Set(); // Set of row keys
    this._install();
  }

  _install() {
    const grid = this.grid;

    // Inject expand column at front
    const expandCol = {
      field:          '__expand__',
      caption:        '',
      width:          36,
      allowSort:      false,
      allowFilter:    false,
      allowFilterPopup: false,
      allowEdit:      false,
      align:          'center',
      cellTemplate:   (val, row) => {
        const key  = String(this._getKey(row));
        const open = this._expanded.has(key);
        return `<button class="apx-md-toggle" data-key="${key}" style="background:transparent;border:none;cursor:pointer;font-size:13px;color:#94a3b8;transition:transform .15s;transform:rotate(${open ? 90 : 0}deg)">${this.opts.expandIcon}</button>`;
      },
    };

    if (!grid._cols.find(c => c.field === '__expand__')) {
      grid._cols.unshift(expandCol);
      if (grid.opts.columns) grid.opts.columns.unshift(expandCol);
    }

    // Override _renderBody
    const originalRenderBody = grid._renderBody.bind(grid);
    grid._renderBody = () => {
      originalRenderBody();
      // After render, inject detail rows for expanded keys
      this._injectDetails();
    };

    // Bind click events on tbody
    grid._$tbody.addEventListener('click', (e) => {
      const btn = e.target.closest('.apx-md-toggle');
      if (btn) {
        e.stopPropagation();
        this.toggle(btn.dataset.key);
        return;
      }
      if (this.opts.expandOnRowClick) {
        const row = e.target.closest('.apx-row[data-key]');
        if (row && !e.target.closest('.apx-act-btn')) {
          this.toggle(row.dataset.key);
        }
      }
    });
  }

  _getKey(row) {
    return String(row[this.grid.opts.keyField] ?? '');
  }

  toggle(key) {
    if (this._expanded.has(key)) {
      this.collapse(key);
    } else {
      if (this.opts.singleExpand) {
        [...this._expanded].forEach(k => this.collapse(k));
      }
      this.expand(key);
    }
  }

  expand(key) {
    if (this._expanded.has(key)) return;
    this._expanded.add(key);

    const rowEl = this.grid._$tbody.querySelector(`[data-key="${CSS.escape(key)}"]`);
    if (!rowEl) return;

    const row    = this.grid._findRow(key);
    const colLen = this.grid._cols.length + (this.grid.opts.allowEditing || this.grid.opts.allowDeleting ? 1 : 0);

    const detailTr = document.createElement('tr');
    detailTr.className = 'apx-md-detail-row';
    detailTr.dataset.detailKey = key;
    detailTr.style.cssText = 'background:#f8fafc';

    const td = document.createElement('td');
    td.setAttribute('colspan', colLen);
    td.style.cssText = 'padding:0;border-bottom:1px solid #e2e8f0';

    const inner = document.createElement('div');
    inner.className = 'apx-md-detail-inner';
    inner.style.cssText = `overflow:hidden;transition:max-height ${this.opts.animDuration}ms ease,opacity ${this.opts.animDuration}ms ease;max-height:0;opacity:0;padding:0 16px`;

    // Render detail content
    const content = document.createElement('div');
    content.style.cssText = 'padding:14px 0';
    this.opts.detailTemplate(row, content);

    inner.appendChild(content);
    td.appendChild(inner);
    detailTr.appendChild(td);
    rowEl.after(detailTr);

    // Animate open
    const targetH = this.opts.detailHeight === 'auto'
      ? (content.scrollHeight + 28) + 'px'
      : this.opts.detailHeight + 'px';

    requestAnimationFrame(() => requestAnimationFrame(() => {
      inner.style.maxHeight = targetH;
      inner.style.opacity   = '1';
      inner.style.padding   = '0 16px';
    }));

    // Update toggle icon
    const btn = rowEl.querySelector('.apx-md-toggle');
    if (btn) btn.style.transform = 'rotate(90deg)';

    this.opts.onExpand?.(row);
  }

  collapse(key) {
    if (!this._expanded.has(key)) return;
    this._expanded.delete(key);

    const detailTr = this.grid._$tbody.querySelector(`[data-detail-key="${CSS.escape(key)}"]`);
    const rowEl    = this.grid._$tbody.querySelector(`[data-key="${CSS.escape(key)}"]`);

    if (detailTr) {
      const inner = detailTr.querySelector('.apx-md-detail-inner');
      if (inner) {
        inner.style.maxHeight = '0';
        inner.style.opacity   = '0';
        setTimeout(() => detailTr.remove(), this.opts.animDuration);
      } else {
        detailTr.remove();
      }
    }

    const btn = rowEl?.querySelector('.apx-md-toggle');
    if (btn) btn.style.transform = 'rotate(0deg)';

    const row = this.grid._findRow(key);
    this.opts.onCollapse?.(row);
  }

  /** Re-inject details after grid re-render */
  _injectDetails() {
    this._expanded.forEach(key => {
      const existing = this.grid._$tbody.querySelector(`[data-detail-key="${CSS.escape(key)}"]`);
      if (!existing) this.expand(key);
    });
  }

  expandAll() {
    this.grid._state.displayData.forEach(row => this.expand(String(this._getKey(row))));
  }

  collapseAll() {
    [...this._expanded].forEach(k => this.collapse(k));
  }

  isExpanded(key) { return this._expanded.has(String(key)); }
  getExpandedKeys() { return [...this._expanded]; }
}

// ── Public API (tự sinh từ index.js — KHÔNG sửa tay, sửa index.js) ──
return {
  version: '2.0.0',
  DataSource, CustomStore, TypeSystem, FieldTypes, StateManager, ValidationEngine, ApexGrid, TreeList, ApexForm, ApexPopup, ApexTabPanel, QueryBuilder, VirtualScroll, Toast, ConfirmDialog, ProgressBar, Tooltip, Badge, ContextMenu, ExcelExporter, AIParser, AISearchBar, ChartPanel, Sparkline, DonutChart, MiniBarChart, ColumnChooser, MasterDetail, Lookup, ValidationSummary, ScrollView, ApexChart, CircularGauge, LinearGauge, BarGauge, ApexMap, BaseEditor, TextBox, NumberBox, ComboBox, AutoComplete, TagBox, DateBox, CheckBox, Switch, MultiSwitch, TextArea, RadioGroup, RangeSlider, DropDownBox,
};
});