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

const ICONS = {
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
let _zCounter = 100000;

export class ApexPopup {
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

export default ApexPopup;
