/**
 * Unit tests cho keyword parser của AIParser (không gọi API)
 */
import { describe, it, expect } from 'vitest';
import { AIParser } from '../ui/AIParser.js';

const parser = new AIParser({
  fields: [
    { field: 'name',     label: 'Họ tên',    dataType: 'string' },
    { field: 'salary',   label: 'Lương',     dataType: 'number' },
    { field: 'dept',     label: 'Phòng ban', dataType: 'string' },
    { field: 'active',   label: 'Hoạt động', dataType: 'boolean' },
    { field: 'score',    label: 'Điểm',      dataType: 'number' },
    { field: 'joinDate', label: 'Ngày vào',  dataType: 'date' },
  ],
});
const parse = q => parser.parse(q);

describe('AIParser keyword - tách điều kiện bằng "và"', () => {
  it('"lương trên 30 triệu và active" → 2 rule (trước đây mất điều kiện active)', async () => {
    expect(await parse('lương trên 30 triệu và active')).toEqual({
      logic: 'and',
      rules: [
        { field: 'salary', op: '>', value: 30000000 },
        { field: 'active', op: '=', value: true },
      ],
    });
  });

  it('"lương tối thiểu 15 triệu và điểm tối đa 70"', async () => {
    expect((await parse('lương tối thiểu 15 triệu và điểm tối đa 70')).rules).toEqual([
      { field: 'salary', op: '>=', value: 15000000 },
      { field: 'score', op: '<=', value: 70 },
    ]);
  });
});

describe('AIParser keyword - cột boolean', () => {
  it.each([
    ['lương trên 30 triệu và không active', false],
    ['lương trên 30 triệu và inactive', false],
    ['không hoạt động', false],
    ['đang hoạt động', true],
    ['active', true],
  ])('%s → active = %s', async (q, expected) => {
    const rule = (await parse(q)).rules.find(r => r.field === 'active');
    expect(rule).toEqual({ field: 'active', op: '=', value: expected });
  });

  it('boolean luôn dùng "=" kể cả khi câu có "từ...đến"', async () => {
    const r = await parse('lương từ 20 triệu đến 50 triệu và active');
    expect(r.rules).toContainEqual({ field: 'active', op: '=', value: true });
    expect(r.rules).toContainEqual({ field: 'salary', op: 'between', value: [20000000, 50000000] });
  });
});

describe('AIParser keyword - "hoặc"', () => {
  it('"lớn hơn hoặc bằng" là toán tử, không phải OR', async () => {
    expect(await parse('điểm lớn hơn hoặc bằng 80 và đang hoạt động')).toEqual({
      logic: 'and',
      rules: [
        { field: 'score', op: '>=', value: 80 },
        { field: 'active', op: '=', value: true },
      ],
    });
  });

  it('nhiều giá trị cùng cột → anyof', async () => {
    expect(await parse('phòng ban Kinh doanh hoặc Kỹ thuật và active')).toEqual({
      logic: 'and',
      rules: [
        { field: 'dept', op: 'anyof', value: ['Kinh doanh', 'Kỹ thuật'] },
        { field: 'active', op: '=', value: true },
      ],
    });
  });

  it('hai cột khác nhau nối bằng "hoặc" → logic or', async () => {
    expect(await parse('lương dưới 10 triệu hoặc không active')).toEqual({
      logic: 'or',
      rules: [
        { field: 'salary', op: '<', value: 10000000 },
        { field: 'active', op: '=', value: false },
      ],
    });
  });
});

describe('AIParser keyword - cột ngày', () => {
  it('"sau" / "trước" đứng một mình', async () => {
    expect((await parse('ngày vào sau 01/01/2023')).rules).toEqual([{ field: 'joinDate', op: '>', value: '2023-01-01' }]);
    expect((await parse('ngày vào trước 31/12/2022')).rules).toEqual([{ field: 'joinDate', op: '<', value: '2022-12-31' }]);
  });
});
