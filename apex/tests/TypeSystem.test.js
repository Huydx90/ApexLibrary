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
    expect(TypeSystem.formatValue(10000000, 'currency', { currency: 'VND' })).toBe('10.000.000 ₫');
  });

  it('format date đúng', () => {
    const date = new Date('2024-01-15');
    expect(TypeSystem.formatValue(date, 'date')).toBe('15/01/2024');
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
