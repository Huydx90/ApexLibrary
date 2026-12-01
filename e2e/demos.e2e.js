// @ts-check
/**
 * Smoke test các trang demo trên mọi kích thước màn hình: tải không lỗi JS,
 * các grid được render. (Bố cục của chính trang demo chưa tối ưu cho
 * mobile nên không kiểm tra tràn ngang ở đây — xem grid.e2e.js cho phần
 * bố cục của thư viện.)
 */
const { test, expect } = require('@playwright/test');

for (const page_ of ['index.html', 'demo.html', 'apexgrid-demo.html']) {
  test(`${page_} tải không lỗi và render grid`, async ({ page }, testInfo) => {
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(`/${page_}`, { waitUntil: 'load' });
    await expect(page.locator('.apx-grid').first()).toBeVisible();
    await expect(page.locator('.apx-grid .apx-tbody tr.apx-row').first()).toBeVisible();
    await testInfo.attach(`${page_}-${testInfo.project.name}.png`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    expect(errors, 'lỗi JavaScript trên trang').toEqual([]);
  });
}
