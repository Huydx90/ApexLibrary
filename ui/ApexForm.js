/**
 * ApexGrid v2.0 — ApexForm.js
 * Form container: grid layout, grouping, cascade combobox,
 * validation summary, label modes, all editor types.
 */
import { ValidationEngine }   from '../core/ValidationEngine.js';
import { DataSource }         from '../core/DataSource.js';
import { TextBox, NumberBox, ComboBox, AutoComplete } from '../editors/Editors.js';
import { DateBox, CheckBox, Switch, MultiSwitch, TextArea, RadioGroup } from '../editors/FormEditors.js';

const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');


// DateBox, CheckBox, Switch, MultiSwitch, TextArea, RadioGroup — đã tách ra
// editors/FormEditors.js (import ở đầu file), không định nghĩa lại ở đây.

// ═══════════════════════════════════════════════════════════════
const EDITOR_MAP = {
  TextBox:     TextBox,
  NumberBox:   NumberBox,
  ComboBox:    ComboBox,
  SelectBox:   ComboBox,
  AutoComplete: AutoComplete,
  autocomplete: AutoComplete,   // lowercase alias
  DateBox:     DateBox,
  date:        DateBox,      // lowercase alias
  datetime:    DateBox,      // datetime-local
  time:        DateBox,      // time
  CheckBox:    CheckBox,
  checkBox:    CheckBox,       // lowercase alias
  checkbox:    CheckBox,       // lowercase alias
  Switch:      Switch,
  switch:      Switch,         // lowercase alias
  MultiSwitch: MultiSwitch,    // Segmented control for multiple values
  multiSwitch: MultiSwitch,   // lowercase alias
  TextArea:    TextArea,
  textArea:    TextArea,       // lowercase alias
  textarea:    TextArea,       // lowercase alias
  RadioGroup:  RadioGroup,
  radioGroup:  RadioGroup,         // lowercase alias
  radiogroup:  RadioGroup,         // lowercase alias
};

export class ApexForm {
  constructor(container, options = {}) {
    this.container = typeof container === 'string'
      ? document.querySelector(container) : container;
    if (!this.container) throw new Error('[ApexForm] Container not found');

    this.opts = {
      items:                  [],
      colCount:               1,
      labelMode:              'top',       // 'top' | 'left' | 'floating'
      labelWidth:             160,
      labelAlign:             'left',      // 'left' | 'right'
      showRequiredMark:       true,
      showValidationSummary:  false,
      requiredMark:           ' *',
      disabled:               false,
      readOnly:               false,
      onFieldDataChanged:     null,
      onInitialized:          null,
      ...options,
    };

    this._formData  = { ...(options.formData || {}) };
    this._initialData = { ...this._formData };   // để reset() trả về đúng dữ liệu ban đầu
    this._editors   = {};    // field → editor instance
    this._validators = {};   // field → rules
    this._engine    = new ValidationEngine();

    this._build();
    this.opts.onInitialized?.({ component: this });
  }

  // ── Build ─────────────────────────────────────────────
  _build() {
    this.container.innerHTML = '';
    this.container.classList.add('apx-form', `apx-form-cols-${this.opts.colCount}`, `apx-label-${this.opts.labelMode}`);

    if (this.opts.showValidationSummary) {
      this._$summary = document.createElement('div');
      this._$summary.className = 'apx-form-summary';
      this._$summary.style.display = 'none';
      this.container.appendChild(this._$summary);
    }

    this.opts.items.forEach(item => this._renderItem(this.container, item));
  }

  _renderItem(parent, item) {
    // ── Group ──
    if (item.itemType === 'group') {
      const grpEl = document.createElement('div');
      grpEl.className = `apx-form-group apx-form-cols-${item.colCount || this.opts.colCount}`;
      grpEl.style.gridColumn = `1 / -1`;

      if (item.caption) {
        const cap = document.createElement('div');
        cap.className = 'apx-form-group-caption';
        cap.textContent = item.caption;
        grpEl.appendChild(cap);
      }

      const body = document.createElement('div');
      body.className = `apx-form-group-body apx-form-cols-${item.colCount || this.opts.colCount}`;
      (item.items || []).forEach(child => this._renderItem(body, child));
      grpEl.appendChild(body);
      parent.appendChild(grpEl);
      return;
    }

    // ── Empty spacer ──
    if (item.itemType === 'empty') {
      const sp = document.createElement('div');
      sp.style.gridColumn = `span ${item.colSpan || 1}`;
      parent.appendChild(sp);
      return;
    }

    // ── Separator ──
    if (item.itemType === 'separator') {
      const sep = document.createElement('hr');
      sep.className = 'apx-form-separator';
      sep.style.gridColumn = '1 / -1';
      parent.appendChild(sep);
      return;
    }

    // ── Button ──
    if (item.itemType === 'button') {
      const wrap = document.createElement('div');
      wrap.style.gridColumn = `span ${item.colSpan || 1}`;
      wrap.className = 'apx-form-btn-wrap';
      const btn = document.createElement('button');
      btn.className = `apx-btn ${item.buttonType === 'danger' ? 'apx-btn-danger' : item.buttonType === 'ghost' ? 'apx-btn-ghost' : 'apx-btn-add'}`;
      btn.textContent = item.text || 'Button';
      if (item.onClick) btn.addEventListener('click', () => item.onClick({ component: this }));
      wrap.appendChild(btn);
      parent.appendChild(wrap);
      return;
    }

    // ── Regular field ──
    const field      = item.dataField || item.field || '';
    const editorType = item.editorType || 'TextBox';
    const label      = item.label?.text || item.label || this._fieldCaption(field);
    const isRequired = (item.validationRules || []).some(r => r.type === 'required');
    const colSpan    = item.colSpan || 1;

    const row = document.createElement('div');
    row.className = `apx-form-item apx-form-editor-${editorType.toLowerCase()}`;
    row.style.gridColumn = `span ${colSpan}`;

    // Label (not for checkbox/switch — they have built-in label)
    if (!['CheckBox','Switch','checkBox','checkbox','switch'].includes(editorType) && this.opts.labelMode !== 'floating') {
      const lbl = document.createElement('label');
      lbl.className = `apx-form-label apx-label-align-${this.opts.labelAlign}`;
      lbl.htmlFor   = `apxf_${field}`;
      lbl.textContent = label;
      if (isRequired && this.opts.showRequiredMark) {
        const mark = document.createElement('span');
        mark.className = 'apx-required-mark';
        mark.textContent = this.opts.requiredMark;
        lbl.appendChild(mark);
      }
      if (this.opts.labelMode === 'left') lbl.style.width = this.opts.labelWidth + 'px';
      row.appendChild(lbl);
    }

    const editorWrap = document.createElement('div');
    editorWrap.className = 'apx-form-editor-wrap';
    editorWrap.id = `apxf_${field}`;
    row.appendChild(editorWrap);

    if (item.hint) {
      const hint = document.createElement('div');
      hint.className = 'apx-form-hint';
      hint.textContent = item.hint;
      row.appendChild(hint);
    }

    parent.appendChild(row);

    // Build editor options
    const edOpts = {
      value:           field ? (this._formData[field] ?? null) : null,
      label:           '',
      placeholder:     item.placeholder || '',
      disabled:        this.opts.disabled  || item.disabled  || false,
      readOnly:        this.opts.readOnly  || item.readOnly  || false,
      validationRules: item.validationRules || [],
      ...(item.editorOptions || {}),
      onValueChanged: ({ value }) => {
        if (field) {
          this._formData[field] = value;
          this.opts.onFieldDataChanged?.({ field, value, component: this });
          // Cascade: notify dependents
          if (item.onValueChanged) item.onValueChanged({ value, formData: this._formData, component: this, getEditor: f => this._editors[f] });
        }
      },
    };

    // Instantiate editor
    let EditorClass = EDITOR_MAP[editorType] || TextBox;
    
    // Set type option for date editors (lowercase aliases)
    if (['date', 'datetime', 'time'].includes(editorType)) {
      edOpts.type = editorType;
    }
    
    const editor = new EditorClass(editorWrap, edOpts);
    if (field) {
      this._editors[field]    = editor;
      this._validators[field] = item.validationRules || [];
    }
  }

  _fieldCaption(f) {
    return (f || '').replace(/_/g,' ').replace(/([A-Z])/g,' $1').replace(/^./,s=>s.toUpperCase()).trim();
  }

  // ── Public API ─────────────────────────────────────────
  getData() { return { ...this._formData }; }

  /**
   * Gán dữ liệu — GỘP vào dữ liệu hiện có (field không truyền giữ nguyên).
   * Trước đây ghi đè toàn bộ: setData({ a }) làm mất các field khác khỏi
   * getData() trong khi editor của chúng vẫn hiển thị giá trị cũ.
   */
  setData(data) {
    this._formData = { ...this._formData, ...data };
    Object.entries(this._editors).forEach(([field, editor]) => {
      if (field in data) editor.setValue(data[field], true);
    });
  }

  getEditor(field) { return this._editors[field] || null; }

  async validate() {
    const errors  = {};
    let   isValid = true;

    for (const [field, editor] of Object.entries(this._editors)) {
      const errs = editor.validate?.() || [];
      if (errs.length) { errors[field] = errs; isValid = false; }
    }

    if (this._$summary) {
      if (!isValid) {
        this._$summary.innerHTML = `
          <div class="apx-summary-title">⚠ Vui lòng kiểm tra các lỗi sau:</div>
          <ul>${Object.entries(errors).map(([f, errs]) =>
            `<li><strong>${esc(f)}</strong>: ${esc(errs[0])}</li>`
          ).join('')}</ul>`;
        this._$summary.style.display = 'block';
      } else {
        this._$summary.style.display = 'none';
      }
    }

    return { isValid, errors };
  }

  isValid() {
    return Object.values(this._editors).every(ed => ed.isValid?.() ?? true);
  }

  reset() {
    // Trả cả dữ liệu form (getData) về ban đầu, không chỉ phần hiển thị
    this._formData = { ...this._initialData };
    Object.entries(this._editors).forEach(([field, ed]) => {
      if (ed.reset) ed.reset();
      if (field in this._initialData) ed.setValue?.(this._initialData[field] ?? null, true);
    });
    if (this._$summary) this._$summary.style.display = 'none';
    this.container.querySelectorAll('.apx-editor-invalid, .apx-editor-valid')
      .forEach(el => el.classList.remove('apx-editor-invalid','apx-editor-valid'));
  }

  setDisabled(v) {
    this.opts.disabled = v;
    Object.values(this._editors).forEach(ed => ed.setDisabled?.(v));
  }

  setReadOnly(v) {
    this.opts.readOnly = v;
    Object.values(this._editors).forEach(ed => ed.setReadOnly?.(v));
  }

  /** Update a single field's datasource (useful for cascade) */
  async setFieldDataSource(field, ds) {
    const editor = this._editors[field];
    if (editor && typeof editor.setDataSource === 'function') {
      await editor.setDataSource(ds);
    }
  }

  /** Focus first invalid field */
  focusFirstInvalid() {
    for (const [, editor] of Object.entries(this._editors)) {
      if (!editor.isValid?.()) { editor.focus?.(); break; }
    }
  }

  destroy() {
    Object.values(this._editors).forEach(ed => ed.destroy?.());
    this._editors = {};
    this.container.innerHTML = '';
    this.container.classList.remove('apx-form');
  }
}
