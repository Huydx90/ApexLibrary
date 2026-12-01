/**
 * Static server tối giản cho test UI (không phụ thuộc package nào).
 * Phục vụ thư mục gốc repo tại http://127.0.0.1:<PORT>/
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon',
};

// Thư viện ngoài mà ApexChart / ApexMap cần (bình thường nạp từ CDN) —
// phục vụ từ node_modules để test chạy không cần mạng.
const VENDOR = {
  '/vendor/chart.umd.js': 'node_modules/chart.js/dist/chart.umd.js',
  '/vendor/leaflet.js':   'node_modules/leaflet/dist/leaflet.js',
  '/vendor/leaflet.css':  'node_modules/leaflet/dist/leaflet.css',
};

http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (VENDOR[urlPath]) {
    fs.readFile(path.join(ROOT, VENDOR[urlPath]), (err, data) => {
      if (err) { res.writeHead(404); res.end('vendor not installed — npm install'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(urlPath)] });
      res.end(data);
    });
    return;
  }
  const file = path.normalize(path.join(ROOT, urlPath === '/' ? '/index.html' : urlPath));
  if (!file.startsWith(ROOT + path.sep) || file.includes(`${path.sep}node_modules${path.sep}`)) {
    res.writeHead(403); res.end('forbidden'); return;
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`static server on http://127.0.0.1:${PORT}`));
