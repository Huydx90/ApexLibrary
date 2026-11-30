/**
 * ApexGrid v2.0 — TypeSystem.js
 * Hệ thống kiểu dữ liệu: định nghĩa FieldTypes, toán tử lọc và formatter.
 */

// ── Tiny helper: HTML escape (chống XSS) ──────────────────────
export const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');

// Collator dùng chung cho sort chuỗi: đúng thứ tự tiếng Việt ("Ánh" trước
// "Bình") và so số trong chuỗi tự nhiên ("A2" trước "A10").
const _collator = new Intl.Collator('vi', { numeric: true });

const _DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const _ISO_LIKE_RE  = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

/**
 * Parse giá trị ngày → Date (hoặc null nếu không hợp lệ).
 * Chuỗi "yyyy-MM-dd" được hiểu là ngày LOCAL (new Date('2024-05-01') mặc
 * định parse theo UTC → lệch ngày ở múi giờ âm).
 */
function _toDate(v) {
  if (v instanceof Date) return isNaN(v) ? null : v;
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'string') {
    const m = _DATE_ONLY_RE.exec(v.trim());
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  }
  const d = new Date(v);
  return isNaN(d) ? null : d;
}

const _isDateType = t => t === 'date' || t === 'datetime';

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

  /**
   * Chuyển giá trị sang dạng so sánh được cho các toán tử >, <, between...
   * - dataType date/datetime (hoặc giá trị là Date / chuỗi ISO) → timestamp
   * - còn lại → Number
   * Trước đây luôn dùng Number(), nên Number('2024-05-01') = NaN khiến mọi
   * bộ lọc ngày (> < between) luôn trả false.
   */
  static _toComparable(v, dataType) {
    if (_isDateType(dataType) || v instanceof Date ||
        (typeof v === 'string' && _ISO_LIKE_RE.test(v.trim()))) {
      const d = _toDate(v);
      return d ? d.getTime() : NaN;
    }
    return Number(v);
  }

  /** Khoá ngày "yyyy-MM-dd" (local) để so sánh = / != cho kiểu date */
  static _dayKey(v) {
    const d = _toDate(v);
    return d ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : null;
  }

  /**
   * Comparator dùng chung cho sort (grid local + DataSource):
   * số so số, Date/chuỗi ISO so theo thời gian, chuỗi so theo collator
   * tiếng Việt. null/undefined luôn xếp cuối (do caller xử lý dir).
   */
  static compare(a, b) {
    if (a === b) return 0;
    if (a === null || a === undefined || a === '') return (b === null || b === undefined || b === '') ? 0 : 1;
    if (b === null || b === undefined || b === '') return -1;
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
    if (a instanceof Date || b instanceof Date) {
      const ta = TypeSystem._toComparable(a, 'date'), tb = TypeSystem._toComparable(b, 'date');
      if (!isNaN(ta) && !isNaN(tb)) return ta - tb;
    }
    return _collator.compare(String(a), String(b));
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
        // date: so theo NGÀY ("2024-05-01" = "2024-05-01T08:30:00")
        if (dataType === 'date') {
          const a = TypeSystem._dayKey(itemVal), b = TypeSystem._dayKey(filterVal);
          return a !== null && a === b;
        }
        if (dataType === 'datetime') {
          const a = TypeSystem._toComparable(itemVal, dataType), b = TypeSystem._toComparable(filterVal, dataType);
          return !isNaN(a) && a === b;
        }
        return String(itemVal).toLowerCase() === String(filterVal).toLowerCase();
      case '!=':
        return !TypeSystem.applyOperator(itemVal, '=', filterVal, filterVal2, dataType);
      case '>':
      case '>=':
      case '<':
      case '<=': {
        const a = TypeSystem._toComparable(itemVal, dataType);
        const b = TypeSystem._toComparable(filterVal, dataType);
        if (isNaN(a) || isNaN(b)) return false;
        return op === '>' ? a > b : op === '>=' ? a >= b : op === '<' ? a < b : a <= b;
      }
      case 'contains':    return String(itemVal).toLowerCase().includes(String(filterVal).toLowerCase());
      case 'notcontains': return !String(itemVal).toLowerCase().includes(String(filterVal).toLowerCase());
      case 'startswith':  return String(itemVal).toLowerCase().startsWith(String(filterVal).toLowerCase());
      case 'endswith':    return String(itemVal).toLowerCase().endsWith(String(filterVal).toLowerCase());
      case '!startswith': return !String(itemVal).toLowerCase().startsWith(String(filterVal).toLowerCase());
      case '!endswith':   return !String(itemVal).toLowerCase().endsWith(String(filterVal).toLowerCase());
      case 'between': {
        const n  = TypeSystem._toComparable(itemVal, dataType);
        const lo = TypeSystem._toComparable(filterVal, dataType);
        let   hi = TypeSystem._toComparable(filterVal2, dataType);
        if (isNaN(n) || isNaN(lo) || isNaN(hi)) return false;
        // date: cận trên "yyyy-MM-dd" tính trọn ngày đó (tới 23:59:59.999)
        if (dataType === 'date' && typeof filterVal2 === 'string' && _DATE_ONLY_RE.test(filterVal2.trim())) {
          hi += 86400000 - 1;
        }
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
        const d = _toDate(value);
        if (!d) return esc(value);
        return options.format ? TypeSystem.formatDate(d, options.format) : d.toLocaleDateString('vi-VN');
      }

      case FieldTypes.DATETIME: {
        const d = value instanceof Date ? value : new Date(value);
        if (isNaN(d)) return esc(value);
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
