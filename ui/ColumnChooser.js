/**
 * ApexGrid v2.0 — ColumnChooser.js
 * Dialog cho phép người dùng bật/tắt và sắp xếp lại cột.
 * Hỗ trợ drag-drop reorder, search cột, lưu trạng thái qua StateManager.
 */
export class ColumnChooser {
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
