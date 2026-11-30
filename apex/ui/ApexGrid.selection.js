/**
 * ApexGrid v2.0 — ApexGrid.selection.js
 * Mixin: chọn nhiều dòng bằng checkbox (select/deselect/clear, header tri-state).
 * Được gắn vào ApexGrid.prototype bởi ApexGrid.js (xem mixin() trong _gridUtils.js).
 */

export class ApexGridSelectionMixin {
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
