/**
 * Unit tests cho AIParser — lớp tích hợp model AI (không gọi mạng thật:
 * dùng transport giả).
 */
import { describe, it, expect, vi } from 'vitest';
import { AIParser, defaultSystemPrompt } from '../ui/AIParser.js';

const fields = [
  { field: 'name',     label: 'Họ tên',    dataType: 'string' },
  { field: 'salary',   label: 'Lương',     dataType: 'number' },
  { field: 'active',   label: 'Hoạt động', dataType: 'boolean' },
  { field: 'joinDate', label: 'Ngày vào',  dataType: 'date' },
  { field: 'level',    label: 'Cấp độ',    dataType: 'enum', values: ['junior', 'senior'] },
];

/** Parser với transport trả về `reply` (và ghi lại request đã gửi) */
const withReply = (reply, extra = {}) => {
  const transport = vi.fn(async () => reply);
  return { parser: new AIParser({ fields, transport, ...extra }), transport };
};

describe('AIParser — gửi request', () => {
  it('chưa cấu hình apiUrl/transport → ném lỗi rõ ràng', async () => {
    await expect(new AIParser({ fields }).parse('lương trên 30 triệu')).rejects.toThrow(/chưa được cấu hình/);
  });

  it('câu rỗng → filter rỗng, không gọi model', async () => {
    const { parser, transport } = withReply('{}');
    expect(await parser.parse('   ')).toEqual({ logic: 'and', rules: [] });
    expect(transport).not.toHaveBeenCalled();
  });

  it('request gồm model, system prompt dựng từ fields, câu của người dùng', async () => {
    const { parser, transport } = withReply({ logic: 'and', rules: [] });
    await parser.parse('lương trên 30 triệu');
    const req = transport.mock.calls[0][0];
    expect(req.model).toBe('claude-opus-5-5');
    expect(req.messages).toEqual([{ role: 'user', content: 'lương trên 30 triệu' }]);
    expect(req.system).toContain('"salary"');
    expect(req.system).toContain('"junior", "senior"');      // values của enum
  });

  it('systemPrompt tuỳ biến (string hoặc hàm)', () => {
    expect(new AIParser({ fields, systemPrompt: 'X' }).buildRequest('q').system).toBe('X');
    expect(new AIParser({ fields, systemPrompt: f => `n=${f.length}` }).buildRequest('q').system).toBe('n=5');
    expect(defaultSystemPrompt(fields)).toContain('Hôm nay là');
  });

  it('apiUrl: POST JSON tới backend kèm headers', async () => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ text: '{"logic":"and","rules":[]}' }) }));
    vi.stubGlobal('fetch', fetch);
    await new AIParser({ fields, apiUrl: '/api/ai', headers: { 'X-CSRF': 't' } }).parse('abc');
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('/api/ai');
    expect(init.method).toBe('POST');
    expect(init.headers['X-CSRF']).toBe('t');
    expect(JSON.parse(init.body).messages[0].content).toBe('abc');
    vi.unstubAllGlobals();
  });
});

describe('AIParser — đọc response', () => {
  const filter = { logic: 'and', rules: [{ field: 'salary', op: '>', value: 30000000 }] };
  it.each([
    ['FilterGroup trực tiếp', filter],
    ['{ text }', { text: JSON.stringify(filter) }],
    ['Message { content: [...] }', { content: [{ type: 'text', text: JSON.stringify(filter) }] }],
    ['chuỗi JSON bọc markdown', '```json\n' + JSON.stringify(filter) + '\n```'],
  ])('%s', async (_, reply) => {
    expect(await withReply(reply).parser.parse('q')).toEqual(filter);
  });

  it('response không có JSON → lỗi', async () => {
    await expect(withReply('xin lỗi, tôi không hiểu').parser.parse('q')).rejects.toThrow(/JSON/);
  });
});

describe('AIParser — kiểm tra kết quả model theo fields', () => {
  it('bỏ cột / toán tử không tồn tại, ép kiểu giá trị', async () => {
    const { parser } = withReply({
      logic: 'AND',
      rules: [
        { field: 'salary', op: '>', value: '30000000' },          // chuỗi số → số
        { field: 'active', op: '=', value: 'true' },              // → boolean
        { field: 'unknown', op: '=', value: 1 },                  // cột không có → bỏ
        { field: 'name', op: 'like', value: 'A' },                // toán tử lạ → bỏ
        { field: 'salary', op: 'between', value: ['1', '2'] },
        { field: 'level', op: 'anyof', value: 'senior' },         // → mảng
        { field: 'joinDate', op: 'isblank', value: 'x' },         // bỏ value
      ],
    });
    const r = await parser.parse('q');
    expect(r).toEqual({
      logic: 'and',
      rules: [
        { field: 'salary', op: '>', value: 30000000 },
        { field: 'active', op: '=', value: true },
        { field: 'salary', op: 'between', value: [1, 2] },
        { field: 'level', op: 'anyof', value: ['senior'] },
        { field: 'joinDate', op: 'isblank' },
      ],
    });
    expect(r.dropped.map(d => d.reason)).toEqual(['unknown field', 'unknown op']);
  });

  it('giữ nhóm lồng nhau', async () => {
    const nested = { logic: 'or', rules: [
      { field: 'active', op: '=', value: false },
      { logic: 'and', rules: [{ field: 'salary', op: '>=', value: 1 }, { field: 'name', op: 'contains', value: 'An' }] },
    ] };
    expect(await withReply(nested).parser.parse('q')).toEqual(nested);
  });
});

describe('AIParser — fallback', () => {
  it('model lỗi → gọi fallback(prompt, error), kết quả cũng được kiểm tra', async () => {
    const fallback = vi.fn(async () => ({ rules: [{ field: 'name', op: 'contains', value: 'x' }, { field: 'zzz', op: '=', value: 1 }] }));
    const parser = new AIParser({ fields, transport: async () => { throw new Error('down'); }, fallback });
    expect(await parser.parse('x')).toEqual({ logic: 'and', rules: [{ field: 'name', op: 'contains', value: 'x' }] });
    expect(fallback.mock.calls[0][0]).toBe('x');
    expect(fallback.mock.calls[0][1].message).toBe('down');
  });
});
