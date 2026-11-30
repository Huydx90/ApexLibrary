// @ts-check
/**
 * Test giao diện ApexGrid trên nhiều kích thước màn hình (Playwright).
 *   npm run test:ui                       → chạy mọi kích thước
 *   npx playwright test --project=mobile-390
 *   npx playwright test --project=features  → kiểm tra từng tính năng của thư viện
 * Test nằm trong e2e/*.e2e.js (tách khỏi unit test vitest trong tests/).
 */
const { defineConfig } = require('@playwright/test');

const PORT = Number(process.env.PORT || 4173);
const CI = !!process.env.CI;

/** Các kích thước màn hình được test — đổi/thêm ở đây */
const SCREENS = [
  { name: 'desktop-1920', viewport: { width: 1920, height: 1080 } },
  { name: 'laptop-1366',  viewport: { width: 1366, height: 768 } },
  { name: 'tablet-768',   viewport: { width: 768,  height: 1024 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: 'mobile-390',   viewport: { width: 390,  height: 844 },  isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  { name: 'mobile-360',   viewport: { width: 360,  height: 740 },  isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
];

module.exports = defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.js',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['github'], ['html', { open: 'never' }], ['list']] : [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    browserName: 'chromium',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // Bố cục & thao tác chính của grid trên từng kích thước màn hình
    ...SCREENS.map(({ name, ...use }) => ({ name, use, testIgnore: '**/features/**' })),
    // Kiểm tra từng tính năng của thư viện (1 kích thước desktop)
    { name: 'features', testMatch: 'features/**/*.e2e.js', use: { viewport: { width: 1366, height: 900 } } },
  ],
  webServer: {
    command: 'node e2e/server.cjs',
    url: `http://127.0.0.1:${PORT}/e2e/fixtures/grid.html`,
    reuseExistingServer: !CI,
    env: { PORT: String(PORT) },
  },
});
