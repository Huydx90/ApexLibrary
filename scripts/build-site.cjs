#!/usr/bin/env node
/**
 * Gom các file cần publish lên GitHub Pages vào thư mục _site/
 * (dùng bởi .github/workflows/pages.yml — chạy được ở máy local để thử):
 *
 *   node build.js                  → build lại apexgrid-v2.bundle.js
 *   node scripts/build-site.cjs    → tạo _site/
 *
 * _site/ gồm: trang HTML, bundle, CSS, mã nguồn module (core/ ui/ editors/
 * index.js — để import dạng ES module), docs/. Không gồm test, node_modules.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT  = path.join(ROOT, '_site');

const FILES = ['index.html', 'demo.html', 'apexgrid-demo.html', 'apexgrid-v2.bundle.js', 'index.js', 'README.md'];
const DIRS  = ['css', 'core', 'ui', 'editors', 'docs'];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

let count = 0;
const copy = (rel) => {
  const src = path.join(ROOT, rel);
  const dst = path.join(OUT, rel);
  if (!fs.existsSync(src)) throw new Error(`Thiếu file cần publish: ${rel}`);
  if (fs.statSync(src).isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const name of fs.readdirSync(src)) copy(path.join(rel, name));
  } else {
    fs.copyFileSync(src, dst);
    count++;
  }
};
[...FILES, ...DIRS].forEach(copy);
// Pages deploy bằng Actions không chạy Jekyll, nhưng giữ .nojekyll cho chắc
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');

console.log(`✓ _site/: ${count} file`);
