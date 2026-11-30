/**
 * ApexGrid v2.0 — MasterDetail.js
 * Expandable detail rows: click expand → sub-grid, form, or custom HTML.
 * Tích hợp với ApexGrid qua plugin pattern.
 */
export class MasterDetail {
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

    // Gắn MasterDetail SAU khi grid đã render (vd tạo grid rồi mới bật
    // detail) → vẽ lại để hiện cột nút mở rộng; trước đây cột chỉ xuất hiện
    // ở lần render kế tiếp.
    if (grid._colsReady) {
      grid._renderHeaders();
      grid._renderBody();
    }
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
