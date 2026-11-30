// @ts-check
/**
 * ApexGrid — các tính năng nâng cao: thêm / xoá / chọn nhiều dòng, xuất
 * CSV, nhập từ clipboard, lọc theo cột, sort nhiều cột, cột cố định,
 * định dạng dòng/ô, lưu trạng thái, đổi độ rộng cột, ColumnChooser,
 * MasterDetail, TreeList, ContextMenu, CustomStore, remote API.
 */
const fs = require('fs');
const { test, expect } = require('./_helpers');

/** Tạo grid với dữ liệu nhân viên mẫu; trả selector của grid */
async function makeGrid(page, opts = {}) {
  return page.evaluate(opts => {
    const s = mount();
    const depts = [{ id: 1, name: 'Kỹ thuật' }, { id: 2, name: 'Kinh doanh' }];
    window.rows = [
      { id: 1, name: 'An',   dept: 1, salary: 30000000, active: true,  joinDate: '2021-05-01' },
      { id: 2, name: 'Bình', dept: 2, salary: 25000000, active: false, joinDate: '2022-01-10' },
      { id: 3, name: 'Chi',  dept: 1, salary: 40000000, active: true,  joinDate: '2020-11-20' },
      { id: 4, name: 'Dũng', dept: 2, salary: 25000000, active: true,  joinDate: '2023-03-03' },
    ];
    window.grid = new ApexGridV2.ApexGrid(s, {
      dataSource: window.rows, keyField: 'id', pageSize: 10,
      columns: [
        { field: 'name', caption: 'Tên' },
        { field: 'dept', caption: 'Phòng', lookup: { dataSource: depts, valueExpr: 'id', displayExpr: 'name' } },
        { field: 'salary', caption: 'Lương', dataType: 'currency' },
        { field: 'active', caption: 'Đang làm', dataType: 'boolean' },
        { field: 'joinDate', caption: 'Ngày vào', dataType: 'date', format: 'dd/MM/yyyy' },
      ],
      onRowSaved: (r, a) => log.push(['saved', a, r]),
      onRowDeleted: r => log.push(['deleted', r.id]),
      onSelectionChanged: rs => log.push(['selection', rs.map(r => r.id)]),
      ...Object.fromEntries(Object.entries(opts).map(([k, v]) => [k, typeof v === 'string' && v.startsWith('fn:') ? eval(v.slice(3)) : v])),
    });
    return s;
  }, opts);
}
const rowKeys = (page, sel) => page.locator(`${sel} .apx-tbody tr.apx-row[data-key]`).evaluateAll(trs => trs.map(t => t.dataset.key));

test.describe('Định dạng ô', () => {
  test('lookup, tiền tệ, boolean, ngày theo format', async ({ page }) => {
    const sel = await makeGrid(page);
    const r1 = page.locator(`${sel} tr[data-key="1"]`);
    await expect(r1.locator('td[data-field="dept"]')).toHaveText('Kỹ thuật');
    await expect(r1.locator('td[data-field="salary"]')).toContainText('30.000.000');
    await expect(r1.locator('td[data-field="active"] input[type="checkbox"]')).toBeChecked();   // boolean → checkbox
    await expect(page.locator(`${sel} tr[data-key="2"] td[data-field="active"] input[type="checkbox"]`)).not.toBeChecked();
    await expect(r1.locator('td[data-field="joinDate"]')).toHaveText('01/05/2021');
  });

  test('cellTemplate, rowClassName, rowStyle', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount();
      new ApexGridV2.ApexGrid(s, {
        keyField: 'id',
        dataSource: [{ id: 1, name: 'An', salary: 30000000 }, { id: 2, name: 'Bình', salary: 25000000 }, { id: 3, name: 'Chi', salary: 40000000 }],
        columns: [{ field: 'name', cellTemplate: (v) => `<b class="tpl">${v}!</b>` }, { field: 'salary', dataType: 'number' }],
        rowClassName: row => (row.salary > 28000000 ? 'high' : ''),
        rowStyle: row => (row.id === 2 ? { backgroundColor: 'rgb(255, 0, 0)' } : null),
      });
      return s;
    });
    await expect(page.locator(`${sel} tr[data-key="1"] b.tpl`)).toHaveText('An!');
    await expect(page.locator(`${sel} tr.high`)).toHaveCount(2);
    await expect(page.locator(`${sel} tr[data-key="2"]`)).toHaveCSS('background-color', 'rgb(255, 0, 0)');
  });
});

test.describe('Thêm / xoá / chọn nhiều', () => {
  test('thêm dòng mới', async ({ page }) => {
    const sel = await makeGrid(page);
    await page.click(`${sel} [data-action="add"]`);
    const newRow = page.locator(`${sel} .apx-row-new`);
    await expect(newRow).toBeVisible();
    await newRow.locator('[data-field="name"]').fill('Em');
    await newRow.locator('[data-field="salary"]').fill('12000000');
    await newRow.locator('[data-action="save-new"]').click();
    await expect(newRow).toHaveCount(0);
    const saved = await page.evaluate(() => log.find(l => l[0] === 'saved'));
    expect(saved[1]).toBe('create');
    expect(saved[2]).toMatchObject({ name: 'Em', salary: 12000000 });
    await expect(page.locator(`${sel} .apx-tbody`)).toContainText('Em');
  });

  test('xoá dòng qua hộp xác nhận', async ({ page }) => {
    const sel = await makeGrid(page);
    await page.click(`${sel} tr[data-key="2"] [data-action="delete"]`);
    await page.click(`${sel} [data-action="confirm-delete"]`);
    expect(await rowKeys(page, sel)).toEqual(['1', '3', '4']);
    expect(await page.evaluate(() => log)).toContainEqual(['deleted', 2]);
  });

  test('chọn nhiều, chọn tất cả, xoá các dòng đã chọn', async ({ page }) => {
    const sel = await makeGrid(page, { allowSelection: true, allowSelectedDeleting: true, onRowSelectedDeleted: 'fn:(rs) => log.push(["bulkDeleted", rs.map(r => r.id)])' });
    await page.check(`${sel} .apx-sel-row[data-key="1"]`);
    await page.check(`${sel} .apx-sel-row[data-key="3"]`);
    expect((await page.evaluate(() => grid.getSelectedRows())).map(r => r.id)).toEqual([1, 3]);
    expect(await page.evaluate(() => log.filter(l => l[0] === 'selection').at(-1))).toEqual(['selection', [1, 3]]);
    await expect(page.locator(`${sel} [data-action="delete-selected"]`)).toBeVisible();
    await page.click(`${sel} [data-action="delete-selected"]`);
    await page.click(`${sel} [data-action="confirm-delete"]`);
    expect(await rowKeys(page, sel)).toEqual(['2', '4']);
    expect(await page.evaluate(() => log)).toContainEqual(['bulkDeleted', [1, 3]]);
    await page.check(`${sel} .apx-sel-all`);
    expect(await page.evaluate(() => grid.getSelectedRows().length)).toBe(2);
    await page.evaluate(() => grid.clearSelection());
    expect(await page.evaluate(() => grid.getSelectedRows().length)).toBe(0);
  });
});

test.describe('Lọc, sort, API dữ liệu', () => {
  test('ô lọc theo cột', async ({ page }) => {
    const sel = await makeGrid(page);
    await page.locator(`${sel} .apx-col-filter[data-field="name"]`).fill('n');
    await expect.poll(() => rowKeys(page, sel)).toEqual(['1', '2', '4']);   // An, Bình, Dũng
  });

  test('sort nhiều cột (Shift+click)', async ({ page }) => {
    const sel = await makeGrid(page);
    await page.click(`${sel} .apx-th[data-field="salary"]`);
    await page.click(`${sel} .apx-th[data-field="name"]`, { modifiers: ['Shift'] });
    await page.click(`${sel} .apx-th[data-field="name"]`, { modifiers: ['Shift'] });   // name desc
    expect(await rowKeys(page, sel)).toEqual(['4', '2', '1', '3']);   // 25tr: Dũng > Bình; 30tr; 40tr
  });

  test('getRow, updateData, setData, refresh, clearFilters', async ({ page }) => {
    const sel = await makeGrid(page);
    expect(await page.evaluate(() => grid.getRow(3).name)).toBe('Chi');
    await page.evaluate(() => grid.updateData([{ id: 3, name: 'Chi (mới)' }]));
    await expect(page.locator(`${sel} tr[data-key="3"] td[data-field="name"]`)).toHaveText('Chi (mới)');
    await page.evaluate(() => grid.setFilter('Bình'));
    expect(await rowKeys(page, sel)).toEqual(['2']);
    await page.evaluate(() => grid.clearFilters());
    expect(await rowKeys(page, sel)).toHaveLength(4);
    await page.evaluate(() => grid.setData([{ id: 9, name: 'Mới', dept: 1, salary: 1, active: true }]));
    expect(await rowKeys(page, sel)).toEqual(['9']);
  });
});

test.describe('Xuất / nhập', () => {
  test('xuất CSV đúng tiêu đề và dữ liệu', async ({ page }) => {
    const sel = await makeGrid(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click(`${sel} [data-action="export"]`)]);
    const csv = fs.readFileSync(await download.path(), 'utf8');
    expect(csv).toContain('Tên');
    expect(csv).toContain('Bình');
    expect(csv.trim().split(/\r?\n/)).toHaveLength(5);   // tiêu đề + 4 dòng
  });

  test('ExcelExporter.exportGrid tạo file .xlsx hợp lệ', async ({ page }) => {
    await makeGrid(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => ApexGridV2.ExcelExporter.exportGrid(grid, { filename: 'nv.xlsx' }))]);
    expect(download.suggestedFilename()).toBe('nv.xlsx');
    const buf = fs.readFileSync(await download.path());
    expect(buf.subarray(0, 2).toString()).toBe('PK');   // file zip (xlsx)
    expect(buf.includes(Buffer.from('xl/worksheets/sheet1.xml'))).toBe(true);
  });

  test('nhập từ clipboard (dán dữ liệu Excel)', async ({ page }) => {
    const sel = await makeGrid(page, { importClipboard: true, onRowsSaved: 'fn:(rows, a) => log.push(["import", a, rows])' });
    await page.click(`${sel} [data-action="import-clipboard"]`);
    const ta = page.locator('[data-role="import-textarea"]');
    await ta.fill('Gia\t1\t15000000\ttrue\t2024-01-01\nHà\t2\t18000000\tfalse\t2024-02-01');
    const submit = page.locator('[data-action="import-submit"]');
    await expect(submit).toBeEnabled();
    await expect(submit).toContainText('2');
    await submit.click();
    const imp = await page.evaluate(() => log.find(l => l[0] === 'import'));
    expect(imp[1]).toBe('create');
    expect(imp[2]).toHaveLength(2);
    expect(imp[2][0]).toMatchObject({ name: 'Gia', salary: 15000000, active: true });
  });
});

test.describe('Cột: cố định, đổi độ rộng, chọn cột, lưu trạng thái', () => {
  test('cột freeze dính bên trái khi cuộn ngang', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount('div', 'width:500px');
      window.grid = new ApexGridV2.ApexGrid(s, {
        dataSource: [{ id: 1, code: 'A1', a: 'x'.repeat(40), b: 'y'.repeat(40), c: 'z'.repeat(40), d: 'w'.repeat(40) }], keyField: 'id', allowEditing: false, allowDeleting: false,
        columns: [{ field: 'code', freeze: true, width: 100 }, ...['a', 'b', 'c', 'd'].map(f => ({ field: f, width: 250 }))],
      });
      return s;
    });
    const cell = page.locator(`${sel} tr[data-key="1"] td[data-field="code"]`);
    const x0 = (await cell.boundingBox()).x;
    const wrap = page.locator(`${sel} .apx-table-wrap`);
    expect(await wrap.evaluate(w => w.scrollWidth > w.clientWidth + 300), 'bảng phải tràn ngang để thử').toBe(true);
    await wrap.evaluate(w => { w.scrollLeft = 400; });
    await page.waitForTimeout(100);
    expect(Math.abs((await cell.boundingBox()).x - x0)).toBeLessThan(2);
    const other = page.locator(`${sel} tr[data-key="1"] td[data-field="a"]`);
    expect((await other.boundingBox()).x).toBeLessThan(x0);   // cột thường đã trôi đi
  });

  test('kéo đổi độ rộng cột và lưu vào state', async ({ page }) => {
    const sel = await makeGrid(page, { stateStoreKey: 'test_resize' });
    const th = page.locator(`${sel} .apx-th[data-field="name"]`);
    const w0 = (await th.boundingBox()).width;
    const handle = th.locator('.apx-col-resizer');
    const b = await handle.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + 80, b.y + b.height / 2, { steps: 4 });
    await page.mouse.up();
    expect((await th.boundingBox()).width).toBeGreaterThan(w0 + 50);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('apx_state_test_resize')));
    expect(saved.columnWidths.name).toBeGreaterThan(w0 + 50);
    expect(await page.evaluate(() => grid._state.sort), 'kéo cột không được sort').toEqual([]);
    // Tạo lại grid cùng stateStoreKey → độ rộng đã kéo được áp dụng lại
    const sel2 = await makeGrid(page, { stateStoreKey: 'test_resize' });
    await expect.poll(async () => (await page.locator(`${sel2} .apx-th[data-field="name"]`).boundingBox()).width).toBeGreaterThan(w0 + 50);
  });

  test('stateStoreKey: sort được nhớ khi tạo lại grid', async ({ page }) => {
    const sel = await makeGrid(page, { stateStoreKey: 'test_sort' });
    await page.click(`${sel} .apx-th[data-field="salary"]`);
    await page.click(`${sel} .apx-th[data-field="salary"]`);   // desc
    const sel2 = await makeGrid(page, { stateStoreKey: 'test_sort' });
    await expect.poll(() => rowKeys(page, sel2)).toEqual(['3', '1', '2', '4']);
  });

  test('ColumnChooser ẩn cột', async ({ page }) => {
    const sel = await makeGrid(page);
    await page.evaluate(() => { window.cc = new ApexGridV2.ColumnChooser(grid, { onApply: f => log.push(['cc', f]) }); cc.open(); });
    const dlg = page.locator('.apx-cc-dialog');
    await expect(dlg).toBeVisible();
    await dlg.locator('.apx-cc-item[data-field="salary"] input[type="checkbox"]').uncheck();
    await dlg.locator('.apx-cc-apply').click();
    await expect(page.locator(`${sel} .apx-th[data-field="salary"]`)).toHaveCount(0);
    await expect(page.locator(`${sel} .apx-th[data-field="name"]`)).toHaveCount(1);
  });
});

test.describe('MasterDetail, TreeList, ContextMenu', () => {
  test('MasterDetail mở/đóng dòng chi tiết, singleExpand', async ({ page }) => {
    const sel = await makeGrid(page);
    await page.evaluate(() => {
      window.md = new ApexGridV2.MasterDetail(grid, {
        singleExpand: true, animDuration: 0,
        detailTemplate: (row, el) => { el.innerHTML = `<div class="detail">Chi tiết ${row.name}</div>`; },
        onExpand: r => log.push(['expand', r.id]),
      });
    });
    await page.locator(`${sel} tr[data-key="1"] .apx-md-toggle`).click();
    await expect(page.locator(`${sel} .detail`)).toHaveText('Chi tiết An');
    await page.locator(`${sel} tr[data-key="2"] .apx-md-toggle`).click();
    await expect(page.locator(`${sel} .detail:visible`)).toHaveText(['Chi tiết Bình']);
    expect(await page.evaluate(() => md.getExpandedKeys())).toEqual(['2']);
    await page.evaluate(() => md.collapseAll());
    expect(await page.evaluate(() => md.getExpandedKeys())).toEqual([]);
  });

  test('TreeList dựng cây, đóng/mở node', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount();
      window.tree = new ApexGridV2.TreeList(s, {
        dataSource: [
          { id: 1, parentId: null, name: 'Zone A' }, { id: 2, parentId: 1, name: 'Line A1' },
          { id: 3, parentId: 2, name: 'Buffer A1' }, { id: 4, parentId: null, name: 'Zone B' },
        ],
        keyField: 'id', parentIdField: 'parentId', autoExpandAll: true, allowEditing: false, allowDeleting: false,
        columns: [{ field: 'name', caption: 'Tên' }],
      });
      return s;
    });
    expect(await rowKeys(page, sel)).toEqual(['1', '2', '3', '4']);
    await page.evaluate(() => tree.collapseAll());
    expect(await rowKeys(page, sel)).toEqual(['1', '4']);
    await page.evaluate(() => tree.expandRow(1));
    expect(await rowKeys(page, sel)).toEqual(['1', '2', '4']);
    expect(await page.evaluate(() => tree.isRowExpanded(2))).toBe(false);
  });

  test('ContextMenu.bindToGrid: chuột phải vào dòng → menu → hành động', async ({ page }) => {
    const sel = await makeGrid(page);
    await page.evaluate(() => {
      ApexGridV2.ContextMenu.bindToGrid(grid, row => [
        { text: 'Xem', action: ctx => log.push(['view', ctx.row.id]) },
        'divider',
        { text: 'Khoá', disabled: true, action: () => log.push(['never']) },
      ]);
    });
    await page.click(`${sel} tr[data-key="3"] td[data-field="name"]`, { button: 'right' });
    const menu = page.locator('.apx-ctx-menu, [class*="apx-ctx"]').filter({ hasText: 'Xem' }).first();
    await expect(menu).toBeVisible();
    await menu.getByText('Khoá').click({ force: true });
    await menu.getByText('Xem').click();
    expect(await page.evaluate(() => log)).toEqual([['view', 3]]);
  });
});

test.describe('Nguồn dữ liệu', () => {
  test('CustomStore: load / insert / update / remove', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount();
      let data = [{ id: 1, name: 'An' }, { id: 2, name: 'Bình' }];
      window.calls = [];
      window.grid = new ApexGridV2.ApexGrid(s, {
        keyField: 'id', columns: [{ field: 'name' }],
        dataSource: { store: new ApexGridV2.CustomStore({
          key: 'id',
          load: async () => { calls.push('load'); return { data, totalCount: data.length }; },
          insert: async v => { calls.push(['insert', v.name]); const r = { ...v, id: 3 }; data = [...data, r]; return r; },
          update: async (k, v) => { calls.push(['update', k, v.name]); },
          remove: async k => { calls.push(['remove', k]); },
        }) },
      });
      return s;
    });
    await expect.poll(() => rowKeys(page, sel)).toEqual(['1', '2']);
    await page.click(`${sel} tr[data-key="1"] [data-action="edit"]`);
    await page.locator(`${sel} .apx-row-editing [data-field="name"]`).fill('An 2');
    await page.click(`${sel} [data-action="save-edit"]`);
    await page.click(`${sel} [data-action="add"]`);
    await page.locator(`${sel} .apx-row-new [data-field="name"]`).fill('Chi');
    await page.click(`${sel} [data-action="save-new"]`);
    await page.click(`${sel} tr[data-key="2"] [data-action="delete"]`);
    await page.click(`${sel} [data-action="confirm-delete"]`);
    await expect.poll(() => page.evaluate(() => calls)).toEqual(['load', ['update', 1, 'An 2'], ['insert', 'Chi'], ['remove', 2]]);
    await expect.poll(() => rowKeys(page, sel).then(k => k.sort())).toEqual(['1', '3']);   // dòng mới được chèn lên đầu
  });

  test('remote URL + remoteOperations: phân trang & sort qua server', async ({ page }) => {
    const all = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `NV ${String(i + 1).padStart(2, '0')}` }));
    await page.route('**/api/employees*', route => {
      const u = new URL(route.request().url());
      const skip = +u.searchParams.get('skip'), take = +u.searchParams.get('take');
      const sort = JSON.parse(u.searchParams.get('sort') || '[]');
      let rows = [...all];
      if (sort[0]?.dir === 'desc') rows.reverse();
      route.fulfill({ json: { items: rows.slice(skip, skip + take), total: rows.length } });
    });
    const sel = await page.evaluate(() => {
      const s = mount();
      window.grid = new ApexGridV2.ApexGrid(s, {
        dataSource: { url: '/api/employees', dataField: 'items', totalField: 'total' },
        remoteOperations: true, keyField: 'id', pageSize: 10, columns: [{ field: 'id' }, { field: 'name' }],
      });
      return s;
    });
    await expect.poll(() => rowKeys(page, sel)).toHaveLength(10);
    await expect(page.locator(`${sel} .apx-row-info`)).toContainText('25');
    await page.locator(`${sel} .apx-pager`).getByRole('button', { name: '3', exact: true }).click();
    await expect.poll(() => rowKeys(page, sel)).toEqual(['21', '22', '23', '24', '25']);
    await page.click(`${sel} .apx-th[data-field="name"]`);
    await page.click(`${sel} .apx-th[data-field="name"]`);
    await expect.poll(() => rowKeys(page, sel).then(k => k[0])).toBe('25');
  });
});
