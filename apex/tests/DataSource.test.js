/**
 * Unit tests cho DataSource.js (không cần DOM)
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { DataSource } from '../core/DataSource.js';

const jsonRes = body => Promise.resolve({ ok: true, json: () => Promise.resolve(body) });

afterEach(() => { vi.unstubAllGlobals(); DataSource.clearLookupCache(); });

describe('DataSource.load - gọi đồng thời', () => {
  it('lần gọi thứ 2 không còn trả về mảng rỗng, có seq để bỏ kết quả cũ', async () => {
    let n = 0;
    const ds = new DataSource({
      store: { load: () => new Promise(r => setTimeout(() => r([{ id: ++n }]), 5)) },
    });
    const [r1, r2] = await Promise.all([ds.load(), ds.load()]);
    expect(r1.data.length).toBe(1);
    expect(r2.data.length).toBe(1);
    expect(r1.seq).toBe(1);
    expect(r2.seq).toBe(2);
    expect(ds.lastLoadSeq).toBe(2);
    expect(ds.isLoading()).toBe(false);
  });
});

describe('DataSource local filter / sort', () => {
  const data = [
    { n: 'Zed',  d: '2024-03-01' },
    { n: 'Ánh',  d: '2023-01-01' },
    { n: null,   d: '2025-01-01' },
    { n: 'Bình', d: '2024-06-01' },
  ];

  it('lọc ngày + sort tiếng Việt, null xếp cuối', async () => {
    const ds = new DataSource({ data });
    const r = await ds.load({ take: 0, sort: [{ field: 'n', dir: 'asc' }], filter: [{ field: 'd', op: '>', value: '2024-01-01' }] });
    expect(r.data.map(x => x.n)).toEqual(['Bình', 'Zed', null]);
  });

  it('sort desc vẫn để null cuối', async () => {
    const ds = new DataSource({ data });
    const r = await ds.load({ take: 0, sort: [{ field: 'n', dir: 'desc' }] });
    expect(r.data.map(x => x.n)).toEqual(['Zed', 'Bình', 'Ánh', null]);
  });
});

describe('DataSource.resolveLookup', () => {
  it('dataField lấy đúng đường dẫn trong response (trước đây split nhầm URL)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonRes({ result: { items: [{ id: 1, name: 'X' }] } })));
    const items = await DataSource.resolveLookup({ dataSource: '/lk', dataField: 'result.items' });
    expect(items).toEqual([{ id: 1, name: 'X' }]);
  });

  it('không cache kết quả lỗi', async () => {
    const fetch = vi.fn()
      .mockImplementationOnce(() => Promise.resolve({ ok: false, status: 500 }))
      .mockImplementationOnce(() => jsonRes([{ id: 1, name: 'a' }]));
    vi.stubGlobal('fetch', fetch);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await DataSource.resolveLookup({ dataSource: '/bad' })).toEqual([]);
    expect(await DataSource.resolveLookup({ dataSource: '/bad' })).toEqual([{ id: 1, name: 'a' }]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
