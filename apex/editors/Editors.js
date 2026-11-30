/**
 * ApexGrid v2.0 — Editors.js
 * BaseEditor, TextBox, NumberBox, DateBox, ComboBox (với lookup async)
 * Dùng cho inline editing trong grid và ApexForm.
 */
import { DataSource } from '../core/DataSource.js';

// ── Shared utilities ──────────────────────────────────────────
let _uidCtr = 0;
const uid = () => `apx_ed_${++_uidCtr}`;
const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

function debounce(fn, ms) {
  let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// ══════════════════════════════════════════════════════════════
// BASE EDITOR
// ══════════════════════════════════════════════════════════════
export class BaseEditor {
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
export class TextBox extends BaseEditor {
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
export class NumberBox extends BaseEditor {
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
export class ComboBox extends BaseEditor {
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
export class AutoComplete extends BaseEditor {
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
export class TagBox extends ComboBox {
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
