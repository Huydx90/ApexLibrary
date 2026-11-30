/**
 * ApexGrid v2.0 — ValidationSummary.js
 * Danh sách lỗi validate tổng hợp, DÙNG ĐỘC LẬP — không cần bọc trong
 * ApexForm (ApexForm đã có tóm tắt lỗi riêng khi `showValidationSummary:
 * true`; component này dành cho khi bạn tự dựng layout editor rời rạc,
 * không qua ApexForm — ví dụ 1 hàng đang edit trong ApexGrid, hoặc 1
 * nhóm field tự tay đặt trong popup). Thay dxValidationSummary.
 *
 * Cách dùng — cách 1: đăng ký editor, tự gọi validate():
 *   const summary = new ValidationSummary('#summary');
 *   summary.registerEditor('username', usernameEditor);
 *   summary.registerEditor('email', emailEditor);
 *   ...
 *   const isValid = summary.validateAll();   // gọi .validate() từng editor + hiển thị
 *
 * Cách dùng — cách 2: tự đẩy lỗi vào (không cần editor instance):
 *   summary.setErrors({ username: ['Bắt buộc'], email: ['Email không hợp lệ'] });
 *
 * DevExpress → Apex:
 *   $(sel).dxValidationSummary({ validationGroup: 'g1' })
 *     → new ValidationSummary(sel)  rồi summary.registerEditor(field, editorInstance)
 *       cho từng editor liên quan (không có khái niệm "validationGroup" toàn cục
 *       qua tên chuỗi — đăng ký tường minh thay vì ngầm định qua nhóm)
 */

const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

export class ValidationSummary {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      title: '⚠ Vui lòng kiểm tra các lỗi sau:',
      labels: {},          // field → nhãn hiển thị đẹp, mặc định dùng luôn tên field
      showWhenEmpty: false,
      onErrorClick: null,  // (field) => void — bấm vào 1 dòng lỗi, hữu ích để focus editor tương ứng
      ...opts,
    };
    this._editors = {};    // field → editor instance (phải có .validate()/.getErrors())
    this._errors  = {};    // field → [msg, ...] — nguồn "đẩy tay" qua setErrors()
    this._build();
  }

  _build() {
    this.el.innerHTML = `<div class="apx-form-summary" style="display:${this.opts.showWhenEmpty ? 'block' : 'none'}"></div>`;
    this._$box = this.el.querySelector('.apx-form-summary');
  }

  /** Gắn 1 editor (TextBox/ComboBox/DateBox/.../hoặc bất kỳ object có validate()+getErrors()) */
  registerEditor(field, editorInstance, label) {
    this._editors[field] = editorInstance;
    if (label) this.opts.labels[field] = label;
    return this;
  }

  unregisterEditor(field) {
    delete this._editors[field];
    delete this._errors[field];
    return this;
  }

  /** Chạy validate() trên toàn bộ editor đã đăng ký, hiển thị kết quả, trả về isValid */
  validateAll() {
    const errors = {};
    let isValid = true;
    for (const [field, editor] of Object.entries(this._editors)) {
      const errs = editor.validate?.() ?? editor.getErrors?.() ?? [];
      if (errs.length) { errors[field] = errs; isValid = false; }
    }
    this._errors = errors;
    this._render();
    return isValid;
  }

  /** Đẩy lỗi tay (không qua editor instance) — ví dụ lỗi trả về từ server sau khi submit */
  setErrors(errorsByField) {
    this._errors = { ...errorsByField };
    this._render();
    return Object.keys(this._errors).length === 0;
  }

  clear() {
    this._errors = {};
    this._render();
  }

  _render() {
    const entries = Object.entries(this._errors).filter(([, errs]) => errs && errs.length);
    if (!entries.length) {
      this._$box.style.display = this.opts.showWhenEmpty ? 'block' : 'none';
      this._$box.innerHTML = this.opts.showWhenEmpty ? `<div class="apx-summary-empty">Không có lỗi</div>` : '';
      return;
    }
    this._$box.style.display = 'block';
    this._$box.innerHTML = `
      <div class="apx-summary-title">${esc(this.opts.title)}</div>
      <ul>${entries.map(([field, errs]) => {
        const label = this.opts.labels[field] || field;
        return `<li data-field="${esc(field)}"><strong>${esc(label)}</strong>: ${esc(errs[0])}</li>`;
      }).join('')}</ul>`;

    if (this.opts.onErrorClick) {
      this._$box.querySelectorAll('li[data-field]').forEach(li => {
        li.style.cursor = 'pointer';
        li.addEventListener('click', () => this.opts.onErrorClick(li.dataset.field, this._editors[li.dataset.field]));
      });
    }
  }

  isValid() { return Object.values(this._errors).every(errs => !errs || !errs.length); }
  getErrors() { return { ...this._errors }; }
  destroy() { this.el.innerHTML = ''; }
}

export default ValidationSummary;
