// @vitest-environment jsdom
/**
 * Test DOM cho ApexGrid (chạy trên jsdom — không cần trình duyệt).
 * Virtual scroll / kéo-thả bằng chuột cần layout thật nên không test ở đây.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ApexGrid } from '../ui/ApexGrid.js';
import { Toast, ConfirmDialog } from '../ui/NotificationManager.js';
import { QueryBuilder } from '../ui/QueryBuilder.js';

const tick = (ms = 10) => new Promise(r => setTimeout(r, ms));
let host, pending;

beforeEach(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  document.body.innerHTML = '<div id="g"></div>';
  host = document.getElementById('g');
  pending = [];
  vi.stubGlobal('fetch', vi.fn(url => new Promise(resolve => pending.push({ url: String(url), resolve }))));
});
afterEach(() => vi.unstubAllGlobals());

const respond = (req, body) => req.resolve({ ok: true, json: () => Promise.resolve(body) });

describe('remoteOperations', () => {
  const make = () => new ApexGrid(host, {
    dataSource: { url: '/api', dataField: 'items', totalField: 'total' },
    remoteOperations: true, pageSize: 2,
    columns: [{ field: 'id' }, { field: 'name' }],
  });

  it('dùng totalCount của server và gọi server khi đổi trang / sort', async () => {
    const g = make();
    await tick();
    expect(pending[0].url).toMatch(/skip=0&take=2/);
    respond(pending.shift(), { items: [{ id: 1, name: 'a' }, { id: 2, name: 'b' }], total: 100 });
    await tick();
    expect(g._state.totalRows).toBe(100);

    g.goToPage(2);
    await tick();
    expect(pending[0].url).toMatch(/skip=2&take=2/);
    respond(pending.shift(), { items: [{ id: 3, name: 'c' }], total: 100 });
    await tick();
    expect(g._state.displayData.map(r => r.id)).toEqual([3]);

    g._onSort('name');
    await tick();
    expect(decodeURIComponent(pending[0].url)).toContain('"field":"name"');
  });

  it('bỏ qua response cũ về muộn', async () => {
    const g = make();
    await tick();
    respond(pending.shift(), { items: [], total: 0 });
    await tick();
    g.setFilter('x');
    g.setFilter('xy');
    await tick();
    expect(pending.length).toBe(2);
    respond(pending[1], { items: [{ id: 9, name: 'new' }], total: 1 });
    await tick();
    respond(pending[0], { items: [{ id: 8, name: 'old' }], total: 50 });
    await tick();
    expect(g._state.displayData.map(r => r.name)).toEqual(['new']);
    expect(g._state.totalRows).toBe(1);
  });
});

describe('local grid', () => {
  const data = () => [
    { id: 1, name: 'A & B', dept: 2 }, { id: 2, name: 'Ánh', dept: 1 },
    { id: 3, name: 'Bình', dept: 2 }, { id: 4, name: 'Zed', dept: 1 },
  ];
  const cols = [
    { field: 'id', dataType: 'number' }, { field: 'name' },
    { field: 'dept', lookup: { dataSource: [{ id: 1, name: 'Sales' }, { id: 2, name: 'Accounting' }], valueExpr: 'id', displayExpr: 'name' } },
  ];

  it('sort tiếng Việt, cột lookup sort/tìm theo text hiển thị', async () => {
    const g = new ApexGrid(host, { dataSource: data(), columns: cols });
    await tick();
    g._onSort('name');
    expect(g._state.displayData.map(r => r.name)).toEqual(['A & B', 'Ánh', 'Bình', 'Zed']);
    g._state.sort = [];
    g._onSort('dept');
    expect(g._state.displayData.map(r => r.dept)).toEqual([2, 2, 1, 1]);   // Accounting trước Sales
    g.setFilter('sales');
    expect(g._state.displayData.length).toBe(2);
  });

  it('filter popup không escape 2 lần', async () => {
    const g = new ApexGrid(host, { dataSource: data(), columns: cols });
    await tick();
    await g._filterMgr.open(document.body, g._cols[1]);
    const labels = [...document.querySelectorAll('.apx-fp-item-label')].map(e => e.textContent);
    expect(labels).toContain('A & B');
    g._filterMgr.close();
  });

  it('filterValues khai báo sẵn', async () => {
    const g = new ApexGrid(host, { dataSource: data(), columns: [{ field: 'id' }, { field: 'name', filterValues: async () => [{ value: 'Zed', text: 'Z!' }] }] });
    await tick();
    await g._filterMgr.open(document.body, g._cols[1]);
    expect([...document.querySelectorAll('.apx-fp-item-label')].map(e => e.textContent)).toEqual(['Z!']);
    g._filterMgr.close();
  });

  it('onCellClick nhận đúng dòng / field', async () => {
    const onCellClick = vi.fn();
    new ApexGrid(host, { dataSource: data(), columns: cols, onCellClick });
    await tick();
    host.querySelector('tr[data-key="3"] td[data-field="name"]').click();
    expect(onCellClick).toHaveBeenCalledTimes(1);
    expect(onCellClick.mock.calls[0][0]).toMatchObject({ key: '3', field: 'name', value: 'Bình' });
  });

  it('moveRow + onRowReordered', async () => {
    const onRowReordered = vi.fn();
    const g = new ApexGrid(host, { dataSource: data(), columns: cols, allowRowDrag: true, onRowReordered });
    await tick();
    expect(host.querySelectorAll('tr[draggable="true"]').length).toBe(4);
    g.moveRow(1, 4, 'after');
    expect(g.getData().map(r => r.id)).toEqual([2, 3, 4, 1]);
    expect(onRowReordered.mock.calls[0][0].data.map(r => r.id)).toEqual([2, 3, 4, 1]);
  });
});

describe('editMode', () => {
  const rows = () => [{ id: 1, name: 'A' }, { id: 2, name: 'B' }];
  const cols = [{ field: 'id', allowEdit: false }, { field: 'name' }];
  const edit = (g, key, value) => {
    host.querySelector(`tr[data-key="${key}"] td[data-field="name"]`).click();
    const input = host.querySelector('.apx-row-editing [data-field="name"]');
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  };

  it("'cell': chỉ ô được bấm có editor, Enter lưu ngay", async () => {
    const onRowSaved = vi.fn();
    const g = new ApexGrid(host, { dataSource: rows(), columns: cols, editMode: 'cell', onRowSaved });
    await tick();
    host.querySelector('tr[data-key="1"] td[data-field="name"]').click();
    expect([...host.querySelectorAll('.apx-row-editing .apx-editor')].map(e => e.dataset.field)).toEqual(['name']);
    const input = host.querySelector('.apx-row-editing [data-field="name"]');
    input.value = 'AA';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(onRowSaved).toHaveBeenCalledWith({ id: 1, name: 'AA' }, 'update');
    expect(g._state.editingKey).toBeNull();
  });

  it("'batch': gom thay đổi, saveChanges gọi onRowsSaved 1 lần, cancelChanges khôi phục", async () => {
    const onRowsSaved = vi.fn(() => Promise.resolve());
    const g = new ApexGrid(host, { dataSource: rows(), columns: cols, editMode: 'batch', onRowsSaved });
    await tick();
    edit(g, 1, 'X');
    edit(g, 2, 'Y');
    expect(onRowsSaved).not.toHaveBeenCalled();
    expect(g.getChanges().length).toBe(2);
    expect(host.querySelectorAll('.apx-row-modified').length).toBe(2);
    await g.saveChanges();
    expect(onRowsSaved).toHaveBeenCalledTimes(1);
    expect(onRowsSaved.mock.calls[0][0].map(r => r.name)).toEqual(['X', 'Y']);
    expect(g.hasChanges()).toBe(false);

    edit(g, 1, 'Q');
    g.cancelChanges();
    expect(g.getData().map(r => r.name)).toEqual(['X', 'Y']);
  });
});

describe('escape HTML', () => {
  it('Toast escape mặc định, html:true cho phép HTML', () => {
    Toast.show({ message: '<img id="pwn">' });
    Toast.show({ message: '<b id="ok">x</b>', html: true });
    expect(document.getElementById('pwn')).toBeNull();
    expect(document.getElementById('ok')).not.toBeNull();
  });

  it('ConfirmDialog escape title', async () => {
    const p = ConfirmDialog.show({ title: '<i id="t">x</i>' });
    expect(document.getElementById('t')).toBeNull();
    document.querySelector('.apx-dlg-cancel').click();
    await new Promise(r => setTimeout(r, 250));
    await expect(p).resolves.toBe(false);
  });

  it('QueryBuilder escape giá trị rule', () => {
    new QueryBuilder(host, {
      fields: [{ field: 'name', label: 'Tên', dataType: 'string' }],
      value: { logic: 'and', rules: [{ field: 'name', op: '=', value: '"><img id="qb">' }] },
    });
    expect(document.getElementById('qb')).toBeNull();
  });
});

describe('applyFilter (FilterGroup từ QueryBuilder / AIParser)', () => {
  const rows = () => [
    { id: 1, name: 'An',   salary: 40e6, active: true,  joinDate: '2023-05-01' },
    { id: 2, name: 'Bình', salary: 25e6, active: true,  joinDate: '2021-01-10' },
    { id: 3, name: 'Chi',  salary: 50e6, active: false, joinDate: '2024-02-02' },
  ];
  const cols = [
    { field: 'id', dataType: 'number' }, { field: 'name', caption: 'Tên' },
    { field: 'salary', caption: 'Lương', dataType: 'number' },
    { field: 'active', dataType: 'boolean' }, { field: 'joinDate', dataType: 'date' },
  ];

  it('lọc local theo đúng kiểu dữ liệu, hiện chip, xoá được', async () => {
    const g = new ApexGrid(host, { dataSource: rows(), columns: cols });
    await tick();
    g.applyFilter({ logic: 'and', rules: [
      { field: 'salary', op: '>', value: 30e6 },
      { field: 'active', op: '=', value: true },
    ] });
    expect(g._state.displayData.map(r => r.id)).toEqual([1]);
    expect(host.querySelector('.apx-chip-adv').textContent).toContain('Lương > 30000000');
    host.querySelector('.apx-chip-adv .apx-chip-remove').click();
    expect(g.getFilter()).toBeNull();
    expect(g._state.displayData.length).toBe(3);
  });

  it('or / between / nhóm lồng / ngày', async () => {
    const g = new ApexGrid(host, { dataSource: rows(), columns: cols });
    await tick();
    g.applyFilter({ logic: 'or', rules: [
      { field: 'salary', op: 'between', value: [20e6, 30e6] },
      { logic: 'and', rules: [{ field: 'joinDate', op: '>', value: '2024-01-01' }, { field: 'active', op: '=', value: false }] },
    ] });
    expect(g._state.displayData.map(r => r.id)).toEqual([2, 3]);
    g.clearFilters();
    expect(g._state.displayData.length).toBe(3);
  });

  it('remoteOperations: gửi FilterGroup lên server như nhóm lồng', async () => {
    const g = new ApexGrid(host, {
      dataSource: { url: '/api', dataField: 'items', totalField: 'total' },
      remoteOperations: true, columns: cols,
    });
    await tick();
    respond(pending.shift(), { items: [], total: 0 });
    await tick();
    g.applyFilter({ logic: 'or', rules: [{ field: 'salary', op: '>', value: 1 }] });
    await tick();
    const filter = JSON.parse(new URL(pending[0].url, 'http://x').searchParams.get('filter'));
    expect(filter).toEqual([{ logic: 'or', rules: [{ field: 'salary', op: '>', value: 1 }] }]);
  });
});

describe('sendOnlyChangedFields', () => {
  const rows = () => [
    { id: 1, name: 'An', dept: 1, salary: 100, note: 'x' },
    { id: 2, name: 'Bình', dept: 2, salary: 200, note: 'y' },
  ];
  const cols = [
    { field: 'id', allowEdit: false }, { field: 'name' }, { field: 'salary', dataType: 'number' },
    { field: 'dept', lookup: { dataSource: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }], valueExpr: 'id', displayExpr: 'name' } },
  ];
  /** Sửa dòng `key` inline: đặt giá trị cho các field rồi bấm Lưu */
  const editInline = (key, values) => {
    host.querySelector(`tr[data-key="${key}"] [data-action="edit"]`).click();
    for (const [field, v] of Object.entries(values)) {
      const ed = host.querySelector(`.apx-row-editing [data-field="${field}"]`);
      ed.value = v;
      ed.dispatchEvent(new Event(ed.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    }
    host.querySelector('.apx-row-editing [data-action="save-edit"]').click();
  };

  it('tắt (mặc định): gửi cả dòng', async () => {
    const onRowSaved = vi.fn();
    new ApexGrid(host, { dataSource: rows(), columns: cols, onRowSaved });
    await tick();
    editInline(1, { name: 'An 2' });
    expect(onRowSaved).toHaveBeenCalledWith({ id: 1, name: 'An 2', dept: 1, salary: 100, note: 'x' }, 'update');
  });

  it('bật: chỉ gửi cột đã đổi + khoá, grid vẫn giữ dòng đầy đủ', async () => {
    const onRowSaved = vi.fn();
    const g = new ApexGrid(host, { dataSource: rows(), columns: cols, onRowSaved, sendOnlyChangedFields: true });
    await tick();
    editInline(1, { name: 'An 2', salary: '150' });
    expect(onRowSaved).toHaveBeenCalledWith({ id: 1, name: 'An 2', salary: 150 }, 'update');
    expect(g.getRow(1)).toEqual({ id: 1, name: 'An 2', dept: 1, salary: 150, note: 'x' });
    expect(host.querySelector('tr[data-key="1"] td[data-field="dept"]').textContent).toBe('A');
  });

  it('select trả "1" cho id số 1 → không tính là đổi; không đổi gì → không gọi API', async () => {
    const onRowSaved = vi.fn();
    const g = new ApexGrid(host, { dataSource: rows(), columns: cols, onRowSaved, sendOnlyChangedFields: true });
    await tick();
    editInline(1, { dept: '1', name: 'An' });
    expect(onRowSaved).not.toHaveBeenCalled();
    expect(g._state.editingKey).toBeNull();
    editInline(1, { dept: '2' });
    expect(onRowSaved).toHaveBeenCalledWith({ id: 1, dept: '2' }, 'update');
  });

  it('CustomStore.update(key, values) nhận phần đã đổi; response gộp vào dòng', async () => {
    const update = vi.fn(async () => ({ salary: 999 }));
    const g = new ApexGrid(host, {
      dataSource: { store: { key: 'id', load: async () => rows(), update } },
      columns: cols, sendOnlyChangedFields: true,
    });
    await tick(20);
    editInline(2, { name: 'Bình 2' });
    await tick(20);
    expect(update).toHaveBeenCalledWith(2, { id: 2, name: 'Bình 2' });
    expect(g.getRow(2)).toEqual({ id: 2, name: 'Bình 2', dept: 2, salary: 999, note: 'y' });
  });

  it('editAjax: PUT body chỉ có cột đã đổi; updateUrl(fn) nhận (payload, dòng đầy đủ)', async () => {
    const updateUrl = vi.fn(p => `/api/emp/${p.id}`);
    const g = new ApexGrid(host, { dataSource: rows(), columns: cols, sendOnlyChangedFields: true, editAjax: { updateUrl } });
    await tick();
    editInline(1, { salary: '120' });
    await tick();
    expect(updateUrl).toHaveBeenCalledWith({ id: 1, salary: 120 }, expect.objectContaining({ note: 'x', salary: 120 }));
    const req = pending.find(r => r.url === '/api/emp/1');
    expect(fetch.mock.calls.find(c => c[0] === '/api/emp/1')[1].body).toBe(JSON.stringify({ id: 1, salary: 120 }));
    respond(req, null);
    await tick();
    expect(g.getRow(1)).toEqual({ id: 1, name: 'An', dept: 1, salary: 120, note: 'x' });
  });

  it('form dialog cũng chỉ gửi cột đã đổi', async () => {
    const onRowSaved = vi.fn();
    new ApexGrid(host, { dataSource: rows(), columns: cols, editType: 'form', onRowSaved, sendOnlyChangedFields: true });
    await tick();
    host.querySelector('tr[data-key="2"] [data-action="edit"]').click();
    const input = document.querySelector('.apx-edit-form-dialog [data-field="name"]');
    input.value = 'Bình 3';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelector('.apx-edit-form-dialog [data-action="save-edit-form"]').click();
    expect(onRowSaved).toHaveBeenCalledWith({ id: 2, name: 'Bình 3' }, 'update');
  });

  it('batch: getChanges().values và onRowsSaved chỉ chứa cột đã đổi', async () => {
    const onRowsSaved = vi.fn(async () => {});
    const g = new ApexGrid(host, { dataSource: rows(), columns: cols, editMode: 'batch', onRowsSaved, sendOnlyChangedFields: true });
    await tick();
    host.querySelector('tr[data-key="1"] td[data-field="name"]').click();
    const ed = host.querySelector('.apx-row-editing [data-field="name"]');
    ed.value = 'X';
    ed.dispatchEvent(new Event('input', { bubbles: true }));
    ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(g.getChanges()).toEqual([{ key: '1', data: { id: 1, name: 'X', dept: 1, salary: 100, note: 'x' }, values: { id: 1, name: 'X' } }]);
    await g.saveChanges();
    expect(onRowsSaved).toHaveBeenCalledWith([{ id: 1, name: 'X' }], 'update');
  });
});
