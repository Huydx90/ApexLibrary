#!/usr/bin/env node
/**
 * Chạy toàn bộ CI ở máy local — cùng các bước với .github/workflows/ui-tests.yml:
 *   1. Unit tests (vitest)
 *   2. Bundle khớp mã nguồn (node build.js không làm đổi apexgrid-v2.bundle.js)
 *   2b. Gom file publish GitHub Pages (scripts/build-site.cjs → _site/)
 *   3. Kiểm tra từng tính năng của thư viện (Playwright, e2e/features/)
 *   4. Test UI (Playwright) cho từng kích thước màn hình
 *
 *   npm run ci                         → chạy tất cả
 *   npm run ci -- --screens=mobile-390,desktop-1920
 *   npm run ci -- --skip-ui            → chỉ unit + bundle
 *   npm run ci -- --skip-features      → bỏ bước kiểm tra tính năng
 *
 * Cần cài trình duyệt 1 lần: npx playwright install chromium
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BUNDLE = path.join(ROOT, 'apexgrid-v2.bundle.js');
const SCREENS = ['desktop-1920', 'laptop-1366', 'tablet-768', 'mobile-390', 'mobile-360'];

const args = process.argv.slice(2);
const arg = name => args.find(a => a.startsWith(`--${name}`));
const screens = arg('screens') ? arg('screens').split('=')[1].split(',').filter(Boolean) : SCREENS;
const skipUi = !!arg('skip-ui');
const skipFeatures = skipUi || !!arg('skip-features');

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const run = (cmd, cmdArgs, env = {}) => spawnSync(cmd, cmdArgs, {
  cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32',
  env: { ...process.env, CI: '1', ...env },
});

const results = [];
const step = (name, fn) => {
  console.log(`\n━━━ ${name} ━━━`);
  const t0 = Date.now();
  let ok = false;
  try { ok = fn(); } catch (err) { console.error(err.message); }
  results.push({ name, ok, sec: ((Date.now() - t0) / 1000).toFixed(1) });
};

step('Unit tests (vitest)', () => run(npx, ['vitest', 'run']).status === 0);

step('Bundle khớp mã nguồn', () => {
  const before = fs.readFileSync(BUNDLE);
  if (run(process.execPath, ['build.js']).status !== 0) return false;
  const same = before.equals(fs.readFileSync(BUNDLE));
  if (!same) {
    console.error('✗ apexgrid-v2.bundle.js thay đổi sau khi build → chưa build lại sau khi sửa mã nguồn. File đã được build lại, hãy commit nó.');
  }
  return same;
});

step('Gom file GitHub Pages (_site/)', () => run(process.execPath, ['scripts/build-site.cjs']).status === 0);

if (!skipFeatures) {
  step('Tính năng thư viện', () => run(npx, ['playwright', 'test', '--project=features', '--reporter=line']).status === 0);
}

if (!skipUi) {
  for (const s of screens) {
    step(`UI · ${s}`, () => run(npx, ['playwright', 'test', `--project=${s}`, '--reporter=line']).status === 0);
  }
}

console.log('\n━━━ Kết quả ━━━');
for (const r of results) console.log(`${r.ok ? '✓' : '✗'} ${r.name.padEnd(26)} ${r.sec}s`);
const failed = results.filter(r => !r.ok).length;
console.log(failed ? `\n✗ ${failed}/${results.length} bước thất bại` : `\n✓ Tất cả ${results.length} bước đạt`);
if (!skipUi) console.log('Báo cáo UI: npm run test:ui:report');
process.exit(failed ? 1 : 0);
