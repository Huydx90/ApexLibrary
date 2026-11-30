/**
 * ApexGrid v2.0 — ValidationEngine.js
 * Engine kiểm tra hợp lệ dữ liệu: required, pattern, range, email, custom async.
 */
export class ValidationEngine {
  constructor(schema = {}) {
    this.schema = schema;
    this._customRules = {};
  }

  /** Thêm rule tùy chỉnh có thể tái sử dụng */
  registerRule(name, fn) {
    this._customRules[name] = fn;
  }

  /** Validate toàn bộ model theo schema */
  async validate(model) {
    const errors = {};
    for (const field in this.schema) {
      const rules = this.schema[field];
      const value = this._getField(model, field);
      const fieldErrors = await this._validateField(field, value, rules, model);
      if (fieldErrors.length) errors[field] = fieldErrors;
    }
    return { isValid: Object.keys(errors).length === 0, errors };
  }

  /** Validate một field đơn lẻ */
  async validateField(field, value, model = {}) {
    const rules = this.schema[field] || [];
    const errors = await this._validateField(field, value, rules, model);
    return { isValid: errors.length === 0, errors };
  }

  async _validateField(field, value, rules, model) {
    const errors = [];
    for (const rule of rules) {
      const { isValid, message } = await this._checkRule(rule, value, model, field);
      if (!isValid) errors.push(message);
    }
    return errors;
  }

  async _checkRule(rule, value, model, field) {
    const FAIL = (msg) => ({ isValid: false, message: msg });
    const OK   = () => ({ isValid: true });
    const label = rule.label || field || 'Trường này';
    const msg   = rule.message;

    switch (rule.type) {
      case 'required':
        return (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length))
          ? FAIL(msg || `${label} là bắt buộc`)
          : OK();

      case 'minLength':
        if (value === null || value === undefined || value === '') return OK();
        return String(value).length < rule.min
          ? FAIL(msg || `${label} tối thiểu ${rule.min} ký tự`)
          : OK();

      case 'maxLength':
        if (value === null || value === undefined || value === '') return OK();
        return String(value).length > rule.max
          ? FAIL(msg || `${label} tối đa ${rule.max} ký tự`)
          : OK();

      case 'min':
        if (value === null || value === undefined || value === '') return OK();
        return Number(value) < rule.min
          ? FAIL(msg || `${label} không được nhỏ hơn ${rule.min}`)
          : OK();

      case 'max':
        if (value === null || value === undefined || value === '') return OK();
        return Number(value) > rule.max
          ? FAIL(msg || `${label} không được lớn hơn ${rule.max}`)
          : OK();

      case 'pattern':
        return !(rule.regex instanceof RegExp ? rule.regex : new RegExp(rule.regex)).test(String(value ?? ''))
          ? FAIL(msg || `${label} không đúng định dạng`)
          : OK();

      case 'email': {
        const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return !re.test(String(value ?? ''))
          ? FAIL(msg || `${label} không đúng định dạng email`)
          : OK();
      }

      case 'phone': {
        const re = /^(\+84|0)[0-9]{8,10}$/;
        return !re.test(String(value ?? '').replace(/[\s-]/g, ''))
          ? FAIL(msg || `${label} không đúng định dạng số điện thoại`)
          : OK();
      }

      case 'compare': {
        const otherVal = this._getField(model, rule.field);
        let passed;
        switch (rule.op || '=') {
          case '=':  passed = value === otherVal; break;
          case '!=': passed = value !== otherVal; break;
          case '>':  passed = value > otherVal;   break;
          case '<':  passed = value < otherVal;   break;
          default:   passed = true;
        }
        return !passed ? FAIL(msg || `${label} không khớp`) : OK();
      }

      case 'custom': {
        try {
          const fn   = rule.validator || this._customRules[rule.name];
          if (!fn) return OK();
          const res  = await Promise.resolve(fn(value, model));
          const pass = res === true || res === null || res === undefined;
          const errMsg = typeof res === 'string' ? res : (msg || `${label} không hợp lệ`);
          return pass ? OK() : FAIL(errMsg);
        } catch (e) {
          return FAIL(msg || `${label}: lỗi validation`);
        }
      }

      default:
        return OK();
    }
  }

  _getField(obj, path) {
    if (!path) return undefined;
    return path.split('.').reduce((o, k) => o?.[k], obj);
  }
}
