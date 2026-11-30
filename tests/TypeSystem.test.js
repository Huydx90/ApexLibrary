/**
 * Unit tests cho TypeSystem.js
 * Chạy với Vitest hoặc Jest
 */

import { describe, it, expect } from 'vitest';
import { TypeSystem, FieldTypes, esc } from '../core/TypeSystem.js';

describe('TypeSystem.esc', () => {
  it('escape đúng các ký tự đặc biệt HTML', () => {
    expect(esc('<script>alert("XSS")</script>')).toBe('&lt;script&gt;alert(&quot;XSS&quot;)&lt;/script&gt;');
  });

  it('escape đúng ký tự &', () => {
    expect(esc('A & B')).toBe('A &amp; B');
  });

  it('xử lý null/undefined', () => {
    expect(esc(null)).toBe('');
    expect(esc(undefined)).toBe('');
  });
});

describe('TypeSystem.applyOperator - Fix so sánh số', () => {
  describe('Toán tử = với số', () => {
    it('so sánh đúng 10 và 10 (cùng kiểu)', () => {
      expect(TypeSystem.applyOperator(10, '=', 10, null, 'number')).toBe(true);
    });

    it('so sánh đúng 10 và "10" (khác kiểu)', () => {
      expect(TypeSystem.applyOperator(10, '=', '10', null, 'number')).toBe(true);
    });

    it('so sánh đúng "10" và 10 (khác kiểu)', () => {
      expect(TypeSystem.applyOperator('10', '=', 10, null, 'number')).toBe(true);
    });

    it('so sánh đúng 10 và 10.0 (số thập phân)', () => {
      expect(TypeSystem.applyOperator(10, '=', 10.0, null, 'number')).toBe(true);
    });

    it('so sánh đúng "10" và "10.0" (string số)', () => {
      expect(TypeSystem.applyOperator('10', '=', '10.0', null, 'number')).toBe(true);
    });

    it('so sánh sai 10 và 20', () => {
      expect(TypeSystem.applyOperator(10, '=', 20, null, 'number')).toBe(false);
    });
  });

  describe('Toán tử != với số', () => {
    it('so sánh đúng 10 != 20', () => {
      expect(TypeSystem.applyOperator(10, '!=', 20, null, 'number')).toBe(true);
    });

    it('so sánh sai 10 != 10', () => {
      expect(TypeSystem.applyOperator(10, '!=', 10, null, 'number')).toBe(false);
    });

    it('so sánh sai "10" != "10.0" (cùng giá trị)', () => {
      expect(TypeSystem.applyOperator('10', '!=', '10.0', null, 'number')).toBe(false);
    });
  });

  describe('Toán tử với currency', () => {
    it('so sánh đúng số tiền', () => {
      expect(TypeSystem.applyOperator(10000000, '=', 10000000, null, 'currency')).toBe(true);
      expect(TypeSystem.applyOperator('10000000', '=', 10000000, null, 'currency')).toBe(true);
    });

    it('so sánh đúng số tiền có thập phân', () => {
      expect(TypeSystem.applyOperator(10.5, '=', '10.5', null, 'currency')).toBe(true);
    });
  });

  describe('Toán tử với string (giữ nguyên hành vi cũ)', () => {
    it('so sánh case-insensitive', () => {
      expect(TypeSystem.applyOperator('ABC', '=', 'abc', null, 'string')).toBe(true);
      expect(TypeSystem.applyOperator('ABC', '!=', 'xyz', null, 'string')).toBe(true);
    });

    it('so sánh chứa ký tự đặc biệt', () => {
      expect(TypeSystem.applyOperator('Hello World', 'contains', 'world', null, 'string')).toBe(true);
      expect(TypeSystem.applyOperator('Hello World', 'notcontains', 'xyz', null, 'string')).toBe(true);
    });
  });

  describe('Toán tử > < >= <= với số', () => {
    it('toán tử > đúng', () => {
      expect(TypeSystem.applyOperator(20, '>', 10, null, 'number')).toBe(true);
      expect(TypeSystem.applyOperator('20', '>', 10, null, 'number')).toBe(true);
    });

    it('toán tử < đúng', () => {
      expect(TypeSystem.applyOperator(10, '<', 20, null, 'number')).toBe(true);
    });

    it('toán tử >= đúng', () => {
      expect(TypeSystem.applyOperator(10, '>=', 10, null, 'number')).toBe(true);
      expect(TypeSystem.applyOperator(20, '>=', 10, null, 'number')).toBe(true);
    });

    it('toán tử <= đúng', () => {
      expect(TypeSystem.applyOperator(10, '<=', 10, null, 'number')).toBe(true);
      expect(TypeSystem.applyOperator(5, '<=', 10, null, 'number')).toBe(true);
    });
  });

  describe('Toán tử between', () => {
    it('between đúng trong khoảng', () => {
      expect(TypeSystem.applyOperator(15, 'between', 10, 20, 'number')).toBe(true);
    });

    it('between đúng ở biên', () => {
      expect(TypeSystem.applyOperator(10, 'between', 10, 20, 'number')).toBe(true);
      expect(TypeSystem.applyOperator(20, 'between', 10, 20, 'number')).toBe(true);
    });

    it('between sai ngoài khoảng', () => {
      expect(TypeSystem.applyOperator(5, 'between', 10, 20, 'number')).toBe(false);
      expect(TypeSystem.applyOperator(25, 'between', 10, 20, 'number')).toBe(false);
    });
  });

  describe('Toán tử isblank/isnotblank', () => {
    it('isblank đúng với null/undefined/empty', () => {
      expect(TypeSystem.applyOperator(null, 'isblank', null, null)).toBe(true);
      expect(TypeSystem.applyOperator(undefined, 'isblank', null, null)).toBe(true);
      expect(TypeSystem.applyOperator('', 'isblank', null, null)).toBe(true);
    });

    it('isnotblank đúng với giá trị có nội dung', () => {
      expect(TypeSystem.applyOperator('abc', 'isnotblank', null, null)).toBe(true);
      expect(TypeSystem.applyOperator(0, 'isnotblank', null, null)).toBe(true);
      expect(TypeSystem.applyOperator(false, 'isnotblank', null, null)).toBe(true);
    });
  });
});

describe('TypeSystem.formatValue', () => {
  it('format số đúng', () => {
    expect(TypeSystem.formatValue(1000000, 'number')).toBe('1.000.000');
  });

  it('format currency đúng', () => {
    // Intl có thể chèn NBSP (U+00A0) trước "₫" tuỳ phiên bản ICU → chuẩn hoá khoảng trắng
    const out = TypeSystem.formatValue(10000000, 'currency', { currency: 'VND' }).replace(/\s/g, ' ');
    expect(out).toBe('10.000.000 ₫');
  });

  it('format date đúng', () => {
    const date = new Date(2024, 0, 15);
    // Không format → toLocaleDateString('vi-VN') (kết quả "15/1" hay "15/01" tuỳ ICU)
    expect(TypeSystem.formatValue(date, 'date')).toBe(date.toLocaleDateString('vi-VN'));
    expect(TypeSystem.formatValue(date, 'date', { format: 'dd/MM/yyyy' })).toBe('15/01/2024');
    // Chuỗi "yyyy-MM-dd" hiểu là ngày local, không lệch ngày theo múi giờ
    expect(TypeSystem.formatValue('2024-01-15', 'date', { format: 'dd/MM/yyyy' })).toBe('15/01/2024');
  });

  it('format boolean đúng', () => {
    expect(TypeSystem.formatValue(true, 'boolean')).toBe('<span class="apx-bool-yes">✓</span>');
    expect(TypeSystem.formatValue(false, 'boolean')).toBe('<span class="apx-bool-no">✗</span>');
  });

  it('xử lý null/undefined', () => {
    expect(TypeSystem.formatValue(null, 'string')).toBe('');
    expect(TypeSystem.formatValue(undefined, 'string')).toBe('');
    expect(TypeSystem.formatValue('', 'string')).toBe('');
  });

  it('escape HTML cho cột string mặc định (chống XSS) — regression test', () => {
    expect(TypeSystem.formatValue('<img src=x onerror=alert(1)>', 'string'))
      .toBe('&lt;img src=x onerror=alert(1)&gt;');
  });
});

describe('TypeSystem.getOperators', () => {
  it('trả về operators đúng cho string', () => {
    const ops = TypeSystem.getOperators(FieldTypes.STRING);
    expect(ops.map(o => o.value)).toEqual(['=','!=','contains','notcontains','startswith','endswith','isblank','isnotblank']);
  });

  it('trả về operators đúng cho number', () => {
    const ops = TypeSystem.getOperators(FieldTypes.NUMBER);
    expect(ops.map(o => o.value)).toEqual(['=','!=','>','>=','<','<=','between','isblank','isnotblank']);
  });

  it('trả về operators đúng cho currency', () => {
    const ops = TypeSystem.getOperators(FieldTypes.CURRENCY);
    expect(ops.map(o => o.value)).toEqual(['=','!=','>','>=','<','<=','between']);
  });
});

describe('TypeSystem.applyOperator - lọc kiểu ngày', () => {
  it('> / < với chuỗi ISO (trước đây Number() → NaN → luôn false)', () => {
    expect(TypeSystem.applyOperator('2024-05-01', '>', '2024-01-01', null, 'date')).toBe(true);
    expect(TypeSystem.applyOperator('2024-05-01', '<', '2024-01-01', null, 'date')).toBe(false);
    expect(TypeSystem.applyOperator('2024-05-01', '>', '2024-01-01')).toBe(true); // không truyền dataType
  });

  it('between tính trọn ngày cận trên', () => {
    expect(TypeSystem.applyOperator('2024-05-01', 'between', '2024-01-01', '2024-12-31', 'date')).toBe(true);
    expect(TypeSystem.applyOperator('2024-12-31T15:00:00', 'between', '2024-01-01', '2024-12-31', 'date')).toBe(true);
    expect(TypeSystem.applyOperator('2025-01-01', 'between', '2024-01-01', '2024-12-31', 'date')).toBe(false);
  });

  it('= / != so theo ngày với dataType date', () => {
    expect(TypeSystem.applyOperator('2024-05-01T08:30:00', '=', '2024-05-01', null, 'date')).toBe(true);
    expect(TypeSystem.applyOperator('2024-05-02', '!=', '2024-05-01', null, 'date')).toBe(true);
  });

  it('chuỗi không phải số / ngày → false thay vì so NaN', () => {
    expect(TypeSystem.applyOperator('abc', '>', 5, null, 'number')).toBe(false);
  });
});

describe('TypeSystem.compare', () => {
  it('sort đúng thứ tự tiếng Việt', () => {
    expect(['Zed', 'Bình', 'Ánh', 'An'].sort(TypeSystem.compare)).toEqual(['An', 'Ánh', 'Bình', 'Zed']);
  });
  it('so số trong chuỗi tự nhiên', () => {
    expect(['A10', 'A2'].sort(TypeSystem.compare)).toEqual(['A2', 'A10']);
  });
  it('số so số', () => {
    expect([10, 9, 100].sort(TypeSystem.compare)).toEqual([9, 10, 100]);
  });
});

describe('XSS escaping', () => {
  it('esc escape dấu nháy đơn', () => {
    expect(esc("a'b")).toBe('a&#39;b');
  });
  it('formatValue escape chuỗi ngày không hợp lệ', () => {
    expect(TypeSystem.formatValue('<b>x</b>', 'date')).toBe('&lt;b&gt;x&lt;/b&gt;');
    expect(TypeSystem.formatValue('<b>x</b>', 'datetime')).toBe('&lt;b&gt;x&lt;/b&gt;');
  });
});
