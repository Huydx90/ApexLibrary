/**
 * Mọi export public trong index.js phải có ít nhất 1 test nhắc tới (unit
 * test trong tests/ hoặc test tính năng trong e2e/). Thêm component mới mà
 * quên viết test → test này fail và chỉ ra tên còn thiếu.
 */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..');
// Không cần test riêng: lớp trừu tượng (được test qua các lớp con) và hằng số phiên bản
const EXEMPT = new Set(['BaseEditor', 'version']);

const listFiles = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(d =>
  d.isDirectory() ? listFiles(path.join(dir, d.name)) : [path.join(dir, d.name)]);

describe('độ phủ test', () => {
  it('mọi export trong index.js đều có test', () => {
    const index = fs.readFileSync(path.join(ROOT, 'index.js'), 'utf8');
    const exported = [...index.matchAll(/^export\s*\{([^}]+)\}/gm)]
      .flatMap(m => m[1].split(',').map(s => s.trim()).filter(Boolean));
    expect(exported.length).toBeGreaterThan(40);

    const testSources = [...listFiles(path.join(ROOT, 'tests')), ...listFiles(path.join(ROOT, 'e2e'))]
      .filter(f => /\.(test|e2e)\.js$/.test(f) && !f.endsWith('coverage.test.js'))
      .map(f => fs.readFileSync(f, 'utf8'))
      .join('\n');

    const missing = exported.filter(name => !EXEMPT.has(name) && !new RegExp(`\\b${name}\\b`).test(testSources));
    expect(missing, `Các export chưa có test: ${missing.join(', ')}`).toEqual([]);
  });
});
