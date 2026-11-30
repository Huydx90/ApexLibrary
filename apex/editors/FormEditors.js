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

import { TypeSystem } from '../core/TypeSystem.js';

const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

// ══════════════════════════════════════════════════════════════
// DATEBOX — thay dxDateBox. Hỗ trợ date / datetime / time, popup
// lịch/giờ tự vẽ (không dùng <input type=date> gốc trình duyệt).
// ══════════════════════════════════════════════════════════════
const DP_WEEKDAYS = ['T2','T3','T4','T5','T6','T7','CN'];
const DP_MONTHS   = ['Tháng 1','Tháng 2','Tháng 3','Tháng 4','Tháng 5','Tháng 6','Tháng 7','Tháng 8','Tháng 9','Tháng 10','Tháng 11','Tháng 12'];
const dp2 = n => String(n).padStart(2, '0');

export class DateBox {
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
export class CheckBox {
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
export class Switch {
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
export class MultiSwitch {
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
export class TextArea {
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
export class RadioGroup {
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
