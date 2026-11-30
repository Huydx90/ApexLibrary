// @ts-check
/**
 * Test giao diện ApexGrid trên mọi kích thước màn hình khai báo trong
 * playwright.config.js (desktop → mobile). Trang thử: e2e/fixtures/grid.html
 */
const { test, expect } = require('@playwright/test');

const FIXTURE = '/e2e/fixtures/grid.html';

/** Bắt lỗi JS của trang — test nào cũng phải sạch lỗi */
test.beforeEach(async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  testInfo['pageErrors'] = errors;
});
test.afterEach(async ({}, testInfo) => {
  expect(testInfo['pageErrors'], 'lỗi JavaScript trên trang').toEqual([]);
});

/** Hộp bao của phần tử phải nằm trọn trong viewport */
async function expectInViewport(page, locator, label) {
  const box = await locator.boundingBox();
  const vp = page.viewportSize();
  expect(box, `${label}: không hiển thị`).not.toBeNull();
  expect(box.x, `${label}: tràn trái`).toBeGreaterThanOrEqual(-1);
  expect(box.y, `${label}: tràn trên`).toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width, `${label}: tràn phải`).toBeLessThanOrEqual(vp.width + 1);
  expect(box.y + box.height, `${label}: tràn dưới`).toBeLessThanOrEqual(vp.height + 1);
}

const grid = page => page.locator('#grid');
const dataRows = page => grid(page).locator('.apx-tbody tr.apx-row');

test.describe('ApexGrid — bố cục', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(FIXTURE);
    await expect(dataRows(page)).toHaveCount(10);
  });

  test('trang không bị cuộn ngang, bảng rộng thì cuộn trong khung của nó', async ({ page }) => {
    const m = await page.evaluate(() => {
      const wrap = document.querySelector('#grid .apx-table-wrap');
      const g = document.querySelector('#grid .apx-grid');
      return {
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
        gridRight: g.getBoundingClientRect().right,
        vw: window.innerWidth,
        tableWider: wrap.scrollWidth > wrap.clientWidth + 1,
        overflowX: getComputedStyle(wrap).overflowX,
      };
    });
    expect(m.pageOverflow, 'trang bị tràn ngang').toBeLessThanOrEqual(0);
    expect(m.gridRight).toBeLessThanOrEqual(m.vw + 1);
    if (m.tableWider) expect(['auto', 'scroll']).toContain(m.overflowX);
  });

  test('toolbar và footer nằm trọn trong chiều ngang màn hình', async ({ page }) => {
    const vw = page.viewportSize().width;
    for (const sel of ['.apx-toolbar', '.apx-footer', '.apx-pager']) {
      const box = await grid(page).locator(sel).first().boundingBox();
      expect(box.x + box.width, `${sel} tràn phải`).toBeLessThanOrEqual(vw + 1);
    }
    for (const btn of await grid(page).locator('.apx-toolbar .apx-btn:visible').all()) {
      const b = await btn.boundingBox();
      expect(b.x + b.width, 'nút toolbar bị cắt').toBeLessThanOrEqual(vw + 1);
    }
  });

  test('ảnh chụp toàn trang để rà soát', async ({ page }, testInfo) => {
    await testInfo.attach(`grid-${testInfo.project.name}.png`, {
      body: await page.screenshot({ fullPage: true }),
      contentType: 'image/png',
    });
  });
});

test.describe('ApexGrid — thao tác', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(FIXTURE);
    await expect(dataRows(page)).toHaveCount(10);
  });

  test('chuyển trang', async ({ page }) => {
    await grid(page).locator('.apx-pager').getByRole('button', { name: '2', exact: true }).click();
    await expect(dataRows(page).first()).toHaveAttribute('data-key', '11');
    await expect(grid(page).locator('.apx-row-info')).toContainText('11');
  });

  test('tìm kiếm toàn cục', async ({ page }) => {
    await grid(page).locator('.apx-search-input').fill('Bình');
    await expect(dataRows(page)).toHaveCount(5);   // Trần Thị Bình 2, 12, 22, 32, 42
  });

  test('sort theo cột', async ({ page }) => {
    await grid(page).locator('.apx-th.apx-sortable[data-field="salary"]').click();
    const salaries = await page.evaluate(() => window.grid._state.displayData.map(r => r.salary));
    expect(salaries).toEqual([...salaries].sort((a, b) => a - b));
  });

  test('bấm vào dòng gọi onRowClick', async ({ page }) => {
    await dataRows(page).nth(2).locator('td[data-field="name"]').click();
    await expect.poll(() => page.evaluate(() => window.events)).toContainEqual(['rowClick', 3]);
  });

  test('sửa dòng inline và lưu', async ({ page }) => {
    await dataRows(page).first().locator('[data-action="edit"]').click();
    const input = grid(page).locator('.apx-row-editing [data-field="name"]');
    await input.fill('Tên mới');
    await grid(page).locator('.apx-row-editing [data-action="save-edit"]').click();
    await expect(grid(page).locator('.apx-row-editing')).toHaveCount(0);
    await expect(dataRows(page).first().locator('td[data-field="name"]')).toHaveText('Tên mới');
    expect(await page.evaluate(() => window.events)).toContainEqual(['saved', 'update', 'Tên mới']);
  });

  test('popup lọc nằm trong màn hình và lọc đúng', async ({ page }) => {
    await grid(page).locator('.apx-th[data-field="dept"] .apx-filter-icon-btn').click();
    const popup = page.locator('.apx-filter-popup');
    await expect(popup).toBeVisible();
    await expectInViewport(page, popup, 'popup lọc');
    await popup.locator('.apx-fp-all-cb').uncheck();
    await popup.locator('.apx-fp-item[data-key="2"] input').check();
    await popup.locator('.apx-fp-ok').click();
    await expect(popup).toHaveCount(0);
    expect(await page.evaluate(() => window.grid._state.displayData.every(r => r.dept === 2))).toBe(true);
    await expect(grid(page).locator('.apx-chip')).toBeVisible();
  });

  test('hộp xác nhận xoá nằm trong màn hình', async ({ page }) => {
    await dataRows(page).first().locator('[data-action="delete"]').click();
    const dialog = grid(page).locator('.apx-backdrop .apx-dialog');
    await expect(dialog).toBeVisible();
    await expectInViewport(page, dialog, 'hộp xác nhận xoá');
    await grid(page).locator('[data-action="cancel-delete"]').click();
    await expect(dataRows(page)).toHaveCount(10);
  });

  test('form sửa dạng dialog vừa màn hình', async ({ page }) => {
    await page.evaluate(() => {
      const el = document.createElement('div');
      el.id = 'formgrid';
      document.body.prepend(el);
      window.formGrid = new ApexGridV2.ApexGrid('#formgrid', {
        dataSource: window.rows.slice(0, 5), keyField: 'id', editType: 'form',
        columns: [{ field: 'name', caption: 'Họ tên' }, { field: 'salary', caption: 'Lương', dataType: 'number' },
                  { field: 'joinDate', caption: 'Ngày vào', dataType: 'date' }, { field: 'email', caption: 'Email' }],
      });
    });
    await page.locator('#formgrid [data-action="edit"]').first().click();
    const dialog = page.locator('.apx-edit-form-dialog .apx-dialog');
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    const vw = page.viewportSize().width;
    expect(box.x).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width, 'dialog tràn ngang').toBeLessThanOrEqual(vw + 1);
    await expect(dialog.locator('[data-action="save-edit-form"]')).toBeVisible();
  });
});

test.describe('ApexGrid — virtual scroll', () => {
  test('chỉ render dòng đang thấy và cuộn tới cuối', async ({ page }) => {
    await page.goto(FIXTURE);
    const rows = page.locator('#vgrid .apx-tbody tr.apx-row');
    await expect(rows.first()).toBeVisible();
    expect(await rows.count()).toBeLessThan(60);
    await page.locator('#vgrid .apx-table-wrap').evaluate(el => { el.scrollTop = el.scrollHeight; });
    await expect(rows.last()).toHaveAttribute('data-key', '5000');
  });
});
