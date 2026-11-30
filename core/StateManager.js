/**
 * ApexGrid v2.0 — StateManager.js
 * Lưu trí nhớ người dùng: độ rộng cột, thứ tự, sort, pageSize vào localStorage.
 */
export class StateManager {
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
