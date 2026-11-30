/**
 * ApexGrid v2.0 — ContextMenu.js
 * Right-click context menu: hierarchical items, icons, dividers, keyboard nav.
 * Can be used standalone or attached to ApexGrid rows/headers.
 */

let _activeMenu = null;

export class ContextMenu {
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
      // Menu con được gắn vào <body> (ngoài menu chính) — bấm vào nó không
      // phải "bấm ra ngoài". Trước đây mousedown trên menu con đóng cả menu
      // trước khi click tới nơi → không bao giờ chọn được mục trong menu con.
      if (this._subMenu?.contains(e.target)) return;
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

  /** @param {number} level 0 = menu chính, 1 = menu con */
  _buildMenu(items, x, y, level = 0) {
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
          // Chỉ mục của MENU CHÍNH mới mở/đóng menu con. Trước đây mục trong
          // menu con cũng chạy nhánh "không có children → đóng menu con",
          // nên chuột vừa đi vào menu con là nó tự đóng → không chọn được.
          if (level > 0) return;
          // Show submenu
          if (item.children?.length) {
            this._subMenu?.remove();
            const rect   = el.getBoundingClientRect();
            this._subMenu = this._buildMenu(item.children, rect.right + 2, rect.top - 5, 1);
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
