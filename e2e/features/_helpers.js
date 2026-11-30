// @ts-check
/** Helper dùng chung cho các test tính năng (e2e/features/*.e2e.js) */
const { test: base, expect } = require('@playwright/test');

const FIXTURE = '/e2e/fixtures/features.html';

/** test đã mở sẵn trang fixture và bắt lỗi JS: mọi test phải sạch lỗi */
const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(FIXTURE);
    await page.waitForFunction(() => !!window.ApexGridV2);
    await use(page);
    expect(errors, 'lỗi JavaScript trên trang').toEqual([]);
  },
});

module.exports = { test, expect };
