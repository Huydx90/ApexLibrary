/**
 * ApexGrid v2.0 — TypeSystem.js
 * Hệ thống kiểu dữ liệu: định nghĩa FieldTypes, toán tử lọc và formatter.
 */

// ── Tiny helper: HTML escape (chống XSS) ──────────────────────
export const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

export const FieldTypes = {
  STRING:   'string',
  NUMBER:   'number',
  DATE:     'date',
  DATETIME: 'datetime',
  BOOLEAN:  'boolean',
  ENUM:     'enum',
  CURRENCY: 'currency',
};

const OPERATOR_LABELS = {
  '=':           'Bằng',
  '!=':          'Khác',
  '>':           'Lớn hơn',
  '>=':          'Lớn hơn hoặc bằng',
  '<':           'Nhỏ hơn',
  '<=':          'Nhỏ hơn hoặc bằng',
  'contains':    'Chứa',
  'notcontains': 'Không chứa',
  'startswith':  'Bắt đầu với',
  'endswith':    'Kết thúc với',
  'between':     'Trong khoảng',
  'anyof':       'Trong danh sách',
  'noneof':      'Ngoài danh sách',
  'isblank':     'Trống',
  'isnotblank':  'Không trống',
};

export class TypeSystem {
  /** Trả về danh sách toán tử phù hợp với kiểu dữ liệu */
  static getOperators(type) {
    const map = {
      [FieldTypes.STRING]:   ['=','!=','contains','notcontains','startswith','endswith','isblank','isnotblank'],
      [FieldTypes.NUMBER]:   ['=','!=','>','>=','<','<=','between','isblank','isnotblank'],
      [FieldTypes.CURRENCY]: ['=','!=','>','>=','<','<=','between'],
      [FieldTypes.DATE]:     ['=','!=','>','<','between','isblank','isnotblank'],
      [FieldTypes.DATETIME]: ['=','!=','>','<','between'],
      [FieldTypes.BOOLEAN]:  ['=','!='],
      [FieldTypes.ENUM]:     ['=','!=','anyof','noneof'],
    };
    return (map[type] || ['=','!=']).map(op => ({ value: op, label: OPERATOR_LABELS[op] || op }));
  }

  /** Kiểm tra điều kiện lọc cho một giá trị */
  static applyOperator(itemVal, op, filterVal, filterVal2, dataType) {
    if (op === 'isblank')    return itemVal === null || itemVal === undefined || itemVal === '';
    if (op === 'isnotblank') return itemVal !== null && itemVal !== undefined && itemVal !== '';

    if (itemVal === null || itemVal === undefined) return false;

    switch (op) {
      case '=':
        // Fix: So sánh theo dataType để tránh "10" !== "10.0"
        if (dataType === 'number' || dataType === 'currency') {
          return Number(itemVal) === Number(filterVal);
        }
        return String(itemVal).toLowerCase() === String(filterVal).toLowerCase();
      case '!=':
        // Fix: So sánh theo dataType để tránh "10" !== "10.0"
        if (dataType === 'number' || dataType === 'currency') {
          return Number(itemVal) !== Number(filterVal);
        }
        return String(itemVal).toLowerCase() !== String(filterVal).toLowerCase();
      case '>':           return Number(itemVal) > Number(filterVal);
      case '>=':          return Number(itemVal) >= Number(filterVal);
      case '<':           return Number(itemVal) < Number(filterVal);
      case '<=':          return Number(itemVal) <= Number(filterVal);
      case 'contains':    return String(itemVal).toLowerCase().includes(String(filterVal).toLowerCase());
      case 'notcontains': return !String(itemVal).toLowerCase().includes(String(filterVal).toLowerCase());
      case 'startswith':  return String(itemVal).toLowerCase().startsWith(String(filterVal).toLowerCase());
      case 'endswith':    return String(itemVal).toLowerCase().endsWith(String(filterVal).toLowerCase());
      case '!startswith': return !String(itemVal).toLowerCase().startsWith(String(filterVal).toLowerCase());
      case '!endswith':   return !String(itemVal).toLowerCase().endsWith(String(filterVal).toLowerCase());
      case 'between': {
        const n = Number(itemVal), lo = Number(filterVal), hi = Number(filterVal2);
        return n >= lo && n <= hi;
      }
      case 'anyof': {
        const arr = Array.isArray(filterVal) ? filterVal : [filterVal];
        return arr.map(String).includes(String(itemVal));
      }
      case 'noneof': {
        const arr = Array.isArray(filterVal) ? filterVal : [filterVal];
        return !arr.map(String).includes(String(itemVal));
      }
      default: return true;
    }
  }

  /**
   * Format Date/chuỗi ISO theo format string kiểu .NET/DevExpress
   * ("MM/dd/yyyy HH:mm:ss", "dd-MM-yyyy", "yyyy-MM-dd"...).
   * Không truyền `format` → fallback hành vi cũ (toLocaleDateString('vi-VN')).
   * Dùng chung cho formatValue() (cột grid), DateBox, ApexChart (nhãn trục).
   */
  static formatDate(value, format) {
    const d = value instanceof Date ? value : new Date(value);
    if (isNaN(d)) return value;
    if (!format) return d.toLocaleDateString('vi-VN');
    const pad = n => String(n).padStart(2, '0');
    const tokens = {
      yyyy: d.getFullYear(),
      yy:   String(d.getFullYear()).slice(-2),
      MM:   pad(d.getMonth() + 1),
      dd:   pad(d.getDate()),
      HH:   pad(d.getHours()),
      mm:   pad(d.getMinutes()),
      ss:   pad(d.getSeconds()),
    };
    // Thứ tự token trong regex: dài trước ngắn (yyyy trước yy) để khớp đúng,
    // tránh "yyyy" bị tách nhầm thành 2 lần "yy".
    return format.replace(/yyyy|yy|MM|dd|HH|mm|ss/g, m => tokens[m]);
  }

  /** Format giá trị để hiển thị trên cell */
  static formatValue(value, type, options = {}) {
    if (value === null || value === undefined || value === '') return '';

    switch (type) {
      case FieldTypes.NUMBER:
        return new Intl.NumberFormat('vi-VN').format(value);

      case FieldTypes.CURRENCY: {
        const currency = options.currency || 'VND';
        return new Intl.NumberFormat('vi-VN', {
          style: 'currency', currency,
          maximumFractionDigits: 0,
        }).format(value);
      }

      case FieldTypes.DATE: {
        const d = value instanceof Date ? value : new Date(value);
        if (isNaN(d)) return value;
        return options.format ? TypeSystem.formatDate(d, options.format) : d.toLocaleDateString('vi-VN');
      }

      case FieldTypes.DATETIME: {
        const d = value instanceof Date ? value : new Date(value);
        if (isNaN(d)) return value;
        return options.format ? TypeSystem.formatDate(d, options.format) : d.toLocaleString('vi-VN');
      }

      case FieldTypes.BOOLEAN:
        return value
          ? '<span class="apx-bool-yes">✓</span>'
          : '<span class="apx-bool-no">✗</span>';

      default:
        return esc(value);
    }
  }

  /** Phát hiện tự động kiểu dữ liệu từ giá trị */
  static detect(value) {
    if (typeof value === 'boolean') return FieldTypes.BOOLEAN;
    if (typeof value === 'number') return FieldTypes.NUMBER;
    if (value instanceof Date) return FieldTypes.DATE;
    if (typeof value === 'string') {
      if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return FieldTypes.DATETIME;
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return FieldTypes.DATE;
    }
    return FieldTypes.STRING;
  }
}
