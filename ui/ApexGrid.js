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
import { DataSource }      from '../core/DataSource.js';
import { TypeSystem, FieldTypes } from '../core/TypeSystem.js';
import { StateManager }    from '../core/StateManager.js';
import { VirtualScroll }   from '../ui/VirtualScroll.js';
import { esc, uid, debounce, mixin } from './_gridUtils.js';
import { ApexGridRenderingMixin }     from './ApexGrid.rendering.js';
import { ApexGridEventsMixin }        from './ApexGrid.events.js';
import { ApexGridEditingMixin }       from './ApexGrid.editing.js';
import { ApexGridSelectionMixin }     from './ApexGrid.selection.js';
import { ApexGridImportExportMixin }  from './ApexGrid.importExport.js';
import { ApexGridModesMixin }         from './ApexGrid.modes.js';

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
export class ApexGrid {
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
      // true → khi cập nhật, chỉ gửi cột ĐÃ ĐỔI (+ khoá) cho API: editAjax
      // (PUT body), CustomStore.update(key, values), onRowSaved / onRowsSaved
      // (khi chúng là nơi gọi API). Grid vẫn giữ dòng đầy đủ. Không cột nào
      // đổi → không gọi API. Giống DevExpress (onRowUpdating.newData).
      sendOnlyChangedFields: false,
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
        advancedFilter: 'Bộ lọc',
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
      advFilter:        null,   // FilterGroup { logic, rules } từ applyFilter()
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
        if (saved.columnWidths) this._savedColWidths = saved.columnWidths;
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
        // Độ rộng người dùng đã kéo (lưu qua stateStoreKey) ưu tiên hơn khai báo
        width:           this._savedColWidths?.[c.field] || c.width || null,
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

    // 1b. Bộ lọc nâng cao (applyFilter — QueryBuilder / AIParser)
    if (s.advFilter) {
      data = data.filter(row => this._matchFilterGroup(row, s.advFilter));
    }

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
  /**
   * Áp dụng FilterGroup { logic: 'and'|'or', rules: [{ field, op, value, value2? }
   * | nhóm lồng nhau] } — định dạng của QueryBuilder.getValue() và
   * AIParser.parse(). Kết hợp (AND) với ô lọc / tìm kiếm / filter popup.
   * Remote ops: gửi lên server trong tham số filter như 1 nhóm lồng.
   * Truyền null hoặc nhóm rỗng để bỏ.
   */
  applyFilter(group) {
    const valid = group && Array.isArray(group.rules) && this._countFilterRules(group) > 0;
    this._state.advFilter = valid ? JSON.parse(JSON.stringify(group)) : null;
    this._state.page = 1;
    const r = this._requery();
    this._renderFilterChips();
    return r;
  }

  clearAdvancedFilter() { return this.applyFilter(null); }

  /** FilterGroup đang áp dụng qua applyFilter() (hoặc null) */
  getFilter() { return this._state.advFilter ? JSON.parse(JSON.stringify(this._state.advFilter)) : null; }

  _countFilterRules(g) {
    return (g?.rules || []).reduce((n, r) => n + (Array.isArray(r?.rules) ? this._countFilterRules(r) : 1), 0);
  }

  _matchFilterGroup(row, g) {
    const rules = g.rules || [];
    if (!rules.length) return true;
    const test = r => {
      if (Array.isArray(r.rules)) return this._matchFilterGroup(row, r);
      const col = this._cols.find(c => c.field === r.field);
      return TypeSystem.applyOperator(this._getField(row, r.field), r.op,
        Array.isArray(r.value) && r.op === 'between' ? r.value[0] : r.value,
        Array.isArray(r.value) && r.op === 'between' ? r.value[1] : r.value2,
        col?.dataType);
    };
    return String(g.logic).toLowerCase() === 'or' ? rules.some(test) : rules.every(test);
  }

  /** Mô tả ngắn FilterGroup cho chip, vd "Lương > 30000000 và Hoạt động = true" */
  _describeFilter(g) {
    const sep = String(g.logic).toLowerCase() === 'or' ? ' hoặc ' : ' và ';
    return (g.rules || []).map(r => {
      if (Array.isArray(r.rules)) return `(${this._describeFilter(r)})`;
      const cap = this._cols.find(c => c.field === r.field)?.caption || r.field;
      const v = Array.isArray(r.value) ? r.value.join(r.op === 'between' ? ' – ' : ', ') : (r.value ?? '');
      return `${cap} ${r.op}${v === '' ? '' : ' ' + v}`;
    }).join(sep);
  }

  clearFilters() {
    this._state.colFilters = {};
    this._state.colCheckFilters = {};
    this._state.advFilter = null;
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
    this._state.advFilter = null;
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
