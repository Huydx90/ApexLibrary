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

export class DropDownBox {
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

export default DropDownBox;
