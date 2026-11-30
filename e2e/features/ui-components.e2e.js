// @ts-check
/**
 * Component giao diện: ApexPopup, ApexTabPanel, ScrollView, VirtualScroll,
 * Toast, ConfirmDialog, ProgressBar, Badge, Tooltip, ContextMenu,
 * QueryBuilder, AISearchBar (+ AIParser), ExcelExporter (nhiều sheet),
 * StateManager.
 */
const fs = require('fs');
const { test, expect } = require('./_helpers');

test.describe('ApexPopup', () => {
  test('show/hide, tiêu đề, nội dung, toolbar, đóng bằng × / Esc / bấm ngoài', async ({ page }) => {
    await page.evaluate(() => {
      window.popup = new ApexGridV2.ApexPopup(document.createElement('div'), {
        title: 'Cấu hình AGV', width: 400, height: 300, closeOnOutsideClick: true,
        contentTemplate: el => { el.innerHTML = '<p id="pp-body">Nội dung</p>'; },
        toolbarItems: [{ toolbar: 'bottom', location: 'after', text: 'Lưu', onClick: () => log.push('save') }],
        onShown: () => log.push('shown'), onHidden: () => log.push('hidden'),
      });
    });
    const frame = page.locator('.apx-popup');
    await expect(frame).toBeHidden();
    await page.evaluate(() => popup.show());
    await expect(frame).toBeVisible();
    await expect(frame).toContainText('Cấu hình AGV');
    await expect(page.locator('#pp-body')).toHaveText('Nội dung');
    await frame.getByText('Lưu').click();
    await frame.locator('.apx-popup-close').click();
    await expect(frame).toBeHidden();
    await page.evaluate(() => popup.show());
    await page.keyboard.press('Escape');
    await expect(frame).toBeHidden();
    await page.evaluate(() => popup.show());
    await page.mouse.click(5, 5);
    await expect(frame).toBeHidden();
    expect(await page.evaluate(() => log)).toEqual(['shown', 'save', 'hidden', 'shown', 'hidden', 'shown', 'hidden']);
    await page.evaluate(() => popup.dispose());
    await expect(page.locator('.apx-popup-overlay')).toHaveCount(0);
  });
});

test.describe('ApexTabPanel', () => {
  test('chuyển tab, render nội dung lười 1 lần, onSelectionChanged', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount();
      window.renders = [];
      window.tabs = new ApexGridV2.ApexTabPanel(s, {
        items: [{ title: 'LINE FRONT' }, { title: 'BUFFER' }, { title: 'AGV' }],
        itemTemplate: (data, i, el) => { renders.push(i); el.innerHTML = `<div class="tab-body">${data.title}</div>`; },
        onSelectionChanged: e => log.push(e.addedItems[0].title),
      });
      return s;
    });
    await expect(page.locator(`${sel} .tab-body:visible`)).toHaveText('LINE FRONT');
    await page.locator(sel).getByText('BUFFER', { exact: true }).first().click();
    await expect(page.locator(`${sel} .tab-body:visible`)).toHaveText('BUFFER');
    await page.locator(sel).getByText('LINE FRONT', { exact: true }).first().click();
    await page.evaluate(() => tabs.selectTab(2));
    expect(await page.evaluate(() => tabs.getSelectedIndex())).toBe(2);
    expect(await page.evaluate(() => renders)).toEqual([0, 1, 2]);   // mỗi tab render đúng 1 lần
    // onSelectionChanged cũng được gọi 1 lần lúc khởi tạo cho tab đầu tiên
    expect(await page.evaluate(() => log)).toEqual(['LINE FRONT', 'BUFFER', 'LINE FRONT', 'AGV']);
  });
});

test.describe('ScrollView & VirtualScroll', () => {
  test('ScrollView: scrollTo, onScroll, onReachBottom', async ({ page }) => {
    await page.evaluate(() => {
      const s = mount('div', 'height:150px;overflow:auto');
      document.querySelector(s).innerHTML = '<div style="height:1000px">x</div>';
      window.sv = new ApexGridV2.ScrollView(s, { onScroll: e => log.push(['scroll', e.scrollTop]), onReachBottom: () => log.push(['bottom']) });
    });
    await page.evaluate(() => sv.scrollTo(300));
    await expect.poll(() => page.evaluate(() => log.some(l => l[0] === 'scroll' && l[1] === 300))).toBe(true);
    await page.evaluate(() => sv.scrollTo(sv.scrollHeight()));
    await expect.poll(() => page.evaluate(() => log.some(l => l[0] === 'bottom'))).toBe(true);
  });

  test('VirtualScroll độc lập: chỉ render phần đang thấy', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount('div', 'height:200px');
      window.vs = new ApexGridV2.VirtualScroll(document.querySelector(s), {
        rowHeight: 20, buffer: 2,
        renderFn: (a, b) => Array.from({ length: b - a }, (_, i) => `<div class="vrow" style="height:20px">#${a + i}</div>`).join(''),
      });
      vs.setTotal(10000);
      return s;
    });
    expect(await page.locator(`${sel} .vrow`).count()).toBeLessThan(30);
    await page.evaluate(() => vs.scrollToRow(5000));
    await expect(page.locator(`${sel} .vrow`, { hasText: /^#5000$/ })).toHaveCount(1);
  });
});

test.describe('Thông báo', () => {
  test('Toast 4 loại, nút hành động, tự đóng, dismissAll', async ({ page }) => {
    await page.evaluate(() => {
      const { Toast } = ApexGridV2;
      Toast.success('Đã lưu'); Toast.error('Lỗi'); Toast.warning('Cảnh báo');
      Toast.show({ message: 'Có bản mới', type: 'info', duration: 0, action: { label: 'Tải lại', onClick: () => log.push('reload') } });
      Toast.show({ message: 'Biến mất nhanh', duration: 300 });
    });
    for (const cls of ['success', 'error', 'warning', 'info']) await expect(page.locator(`.apx-toast-${cls}`)).toHaveCount(cls === 'info' ? 2 : 1);
    await page.getByText('Tải lại').click();
    expect(await page.evaluate(() => log)).toEqual(['reload']);
    await expect(page.getByText('Biến mất nhanh')).toHaveCount(0, { timeout: 2000 });
    await page.evaluate(() => ApexGridV2.Toast.dismissAll());
    await expect(page.locator('.apx-toast')).toHaveCount(0);
  });

  test('ConfirmDialog: Đồng ý → true, Huỷ → false, Esc → false', async ({ page }) => {
    const ask = () => page.evaluate(() => { window.answer = ApexGridV2.ConfirmDialog.show({ title: 'Xoá?', message: 'Không hoàn tác được', okText: 'Xoá', cancelText: 'Thôi' }); });
    await ask(); await page.getByRole('button', { name: 'Xoá' }).click();
    expect(await page.evaluate(() => answer)).toBe(true);
    await ask(); await page.getByRole('button', { name: 'Thôi' }).click();
    expect(await page.evaluate(() => answer)).toBe(false);
    await ask(); await page.keyboard.press('Escape');
    expect(await page.evaluate(() => answer)).toBe(false);
  });

  test('ProgressBar, Badge, Tooltip', async ({ page }) => {
    const [pb, bd, tip] = await page.evaluate(() => {
      const a = mount(), b = mount('span'), c = mount('button');
      window.pb = new ApexGridV2.ProgressBar(a, { value: 20 });
      document.querySelector(b).textContent = 'Thông báo';
      window.badge = new ApexGridV2.Badge(b, { value: 5, max: 99 });
      document.querySelector(c).textContent = 'Di chuột vào đây';
      ApexGridV2.Tooltip.attach(document.querySelector(c), 'Gợi ý!');
      return [a, b, c];
    });
    await page.evaluate(() => { pb.increment(30); });
    await expect(page.locator(`${pb} .apx-progress-label`)).toHaveText('50%');
    await page.evaluate(() => pb.complete());
    expect(await page.evaluate(() => pb.getValue())).toBe(100);
    await expect(page.locator(`${bd} .apx-badge`)).toHaveText('5');
    await page.evaluate(() => badge.setValue(150));
    await expect(page.locator(`${bd} .apx-badge`)).toHaveText('99+');
    await page.hover(tip);
    await expect(page.locator('#apx-tooltip')).toHaveText('Gợi ý!');
    await expect(page.locator('#apx-tooltip')).toHaveCSS('opacity', '1');
  });
});

test.describe('ContextMenu (độc lập)', () => {
  test('menu con, mục bị khoá, phím mũi tên + Enter', async ({ page }) => {
    await page.evaluate(() => {
      window.menu = new ApexGridV2.ContextMenu({ items: [
        { text: 'Sửa', action: ctx => log.push(['edit', ctx.id]) },
        { text: 'Khoá', disabled: true, action: () => log.push('never') },
        'divider',
        { text: 'Chia sẻ', children: [{ text: 'Email', action: () => log.push('email') }] },
      ] });
      menu.show(100, 100, { id: 7 });
    });
    const m = page.locator('.apx-ctx-menu').first();
    await expect(m).toBeVisible();
    await page.waitForTimeout(50);   // menu bắt đầu nghe phím sau 20ms kể từ khi mở
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => log)).toEqual([['edit', 7]]);
    await page.evaluate(() => menu.show(100, 100, {}));
    await page.locator('.apx-ctx-item', { hasText: 'Chia sẻ' }).hover();
    await page.locator('.apx-ctx-item', { hasText: 'Email' }).click();
    expect(await page.evaluate(() => log.at(-1))).toBe('email');
  });
});

test.describe('QueryBuilder', () => {
  test('thêm điều kiện, nhóm lồng, đổi AND/OR, undo/redo, onChange', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount();
      window.qb = new ApexGridV2.QueryBuilder(s, {
        fields: [{ field: 'name', label: 'Tên', dataType: 'string' }, { field: 'salary', label: 'Lương', dataType: 'number' }],
        onChange: g => log.push(g),
      });
      return s;
    });
    const root = page.locator(sel);
    await root.locator('.apx-qb-add-rule').first().click();
    await root.locator('.apx-qb-add-rule').first().click();
    let v = await page.evaluate(() => qb.getValue());
    expect(v.rules).toHaveLength(2);
    await root.locator('.apx-qb-field').nth(1).selectOption('salary');
    await root.locator('.apx-qb-op').nth(1).selectOption('>');
    await root.locator('.apx-qb-val').nth(1).fill('1000');
    await root.locator('.apx-qb-val').nth(1).blur();
    await root.locator('.apx-logic-btn[data-logic="or"]').first().click();
    await root.locator('.apx-qb-add-group').first().click();
    v = await page.evaluate(() => qb.getValue());
    expect(v.logic).toBe('or');
    expect(v.rules[1]).toMatchObject({ field: 'salary', op: '>' });
    expect(String(v.rules[1].value)).toBe('1000');
    expect(v.rules.some(r => Array.isArray(r.rules))).toBe(true);
    await root.locator('.apx-qb-undo').click();
    expect((await page.evaluate(() => qb.getValue())).rules.some(r => Array.isArray(r.rules))).toBe(false);
    await root.locator('.apx-qb-redo').click();
    expect((await page.evaluate(() => qb.getValue())).rules.some(r => Array.isArray(r.rules))).toBe(true);
    expect(await page.evaluate(() => log.length)).toBeGreaterThan(0);
    await page.evaluate(() => qb.setValue({ logic: 'and', rules: [{ field: 'name', op: 'contains', value: 'An' }] }));
    await expect(root.locator('.apx-qb-val')).toHaveValue('An');
  });
});

test.describe('AISearchBar + AIParser', () => {
  test('gọi backend (giả lập), hiện filter, áp dụng vào grid', async ({ page }) => {
    await page.route('**/api/ai-filter', route => {
      const body = route.request().postDataJSON();
      log_ = body;
      route.fulfill({ json: { text: '{"logic":"and","rules":[{"field":"salary","op":">","value":30000000},{"field":"x","op":"=","value":1}]}' } });
    });
    var log_;
    const [barSel, gridSel] = await page.evaluate(() => {
      const g = mount(), b = mount();
      window.grid = new ApexGridV2.ApexGrid(g, { keyField: 'id', columns: [{ field: 'name' }, { field: 'salary', dataType: 'number' }],
        dataSource: [{ id: 1, name: 'An', salary: 25e6 }, { id: 2, name: 'Bình', salary: 35e6 }] });
      new ApexGridV2.AISearchBar(b, {
        fields: [{ field: 'name', label: 'Tên', dataType: 'string' }, { field: 'salary', label: 'Lương', dataType: 'number' }],
        apiUrl: '/api/ai-filter',
        onFilter: f => grid.applyFilter(f),
      });
      return [b, g];
    });
    await page.locator(`${barSel} .apx-ai-input`).fill('lương trên 30 triệu');
    await page.locator(`${barSel} .apx-ai-input`).press('Enter');
    const json = page.locator(`${barSel} .apx-ai-parsed-json`);
    await expect(json).toContainText('30000000');
    await expect(json).not.toContainText('"x"');   // cột không tồn tại bị bỏ
    await page.locator(`${barSel} .apx-ai-apply-btn`).click();
    await expect(page.locator(`${gridSel} .apx-tbody tr.apx-row`)).toHaveCount(1);
    await expect(page.locator(`${gridSel} .apx-chip-adv`)).toBeVisible();
  });

  test('AIParser chưa cấu hình → thông báo lỗi trên thanh tìm kiếm', async ({ page }) => {
    const sel = await page.evaluate(() => { const s = mount(); new ApexGridV2.AISearchBar(s, { fields: [] }); return s; });
    await page.locator(`${sel} .apx-ai-input`).fill('abc');
    await page.locator(`${sel} .apx-ai-parse-btn`).click();
    await expect(page.locator(`${sel} .apx-ai-error`)).toContainText('chưa được cấu hình');
  });
});

test.describe('ExcelExporter & StateManager', () => {
  test('xuất nhiều sheet', async ({ page }) => {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.evaluate(() => ApexGridV2.ExcelExporter.export({
        filename: 'bao-cao.xlsx',
        sheets: [
          { name: 'Nhân viên', columns: [{ header: 'Tên', field: 'name' }, { header: 'Lương', field: 'salary', dataType: 'number' }], rows: [{ name: 'An', salary: 1 }] },
          { name: 'Phòng ban', columns: [{ header: 'Mã', field: 'id' }], rows: [{ id: 'KT' }, { id: 'KD' }] },
        ],
      })),
    ]);
    const buf = fs.readFileSync(await download.path());
    expect(buf.subarray(0, 2).toString()).toBe('PK');
    expect(buf.includes(Buffer.from('xl/worksheets/sheet2.xml'))).toBe(true);
    expect(buf.includes(Buffer.from('Phòng ban'))).toBe(true);
  });

  test('StateManager lưu / đọc / xoá trong localStorage', async ({ page }) => {
    const r = await page.evaluate(() => {
      const sm = new ApexGridV2.StateManager('demo');
      sm.saveSort([{ field: 'a', dir: 'asc' }]); sm.savePageSize(50); sm.saveColumnWidths({ a: 120 });
      const got = { sort: sm.getSort(), size: sm.getPageSize(), widths: sm.getColumnWidths() };
      sm.clear();
      return { got, after: sm.load() };
    });
    expect(r.got).toEqual({ sort: [{ field: 'a', dir: 'asc' }], size: 50, widths: { a: 120 } });
    expect(r.after).toBeNull();
  });
});
