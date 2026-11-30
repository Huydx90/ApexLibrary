/**
 * ApexGrid v2.0 — Build Script
 * Đóng gói tất cả module files thành 1 bundle file
 * 
 * Cách dùng:
 *   node build.js          → Tạo apexgrid-v2.bundle.js
 *   node build.js --watch  → Theo dõi thay đổi và tự động build
 */

const fs = require('fs');
const path = require('path');

// ══════════════════════════════════════════════════════════════
// CONFIGURATION
// ══════════════════════════════════════════════════════════════

const CONFIG = {
  // Thứ tự import các module (QUAN TRỌNG - phải đúng thứ tự dependency)
  modules: [
    // Core modules (không có dependency)
    'core/TypeSystem.js',
    'core/CustomStore.js',
    'core/DataSource.js',
    'core/StateManager.js',
    'core/ValidationEngine.js',
    
    // UI components (có thể depend vào core)
    'ui/VirtualScroll.js',
    'editors/Editors.js',
    'editors/FormEditors.js',
    'editors/RangeSlider.js',
    'editors/DropDownBox.js',
    'ui/QueryBuilder.js',
    'ui/ApexForm.js',
    'ui/ApexPopup.js',
    'ui/ApexTabPanel.js',
    'ui/Lookup.js',
    'ui/ValidationSummary.js',
    'ui/ScrollView.js',
    'ui/ApexChart.js',
    'ui/ApexGauge.js',
    'ui/ApexMap.js',
    
    // Grid utils (phải trước ApexGrid)
    'ui/_gridUtils.js',
    
    // ApexGrid split modules (phải theo đúng thứ tự dependency)
    'ui/ApexGrid.rendering.js',
    'ui/ApexGrid.events.js',
    'ui/ApexGrid.editing.js',
    'ui/ApexGrid.selection.js',
    'ui/ApexGrid.importExport.js',
    'ui/ApexGrid.modes.js',
    
    // Main ApexGrid (depends on Grid modules)
    'ui/ApexGrid.js',
    'ui/TreeList.js',
    
    // Other UI components
    'ui/NotificationManager.js',
    'ui/ContextMenu.js',
    'ui/ExcelExporter.js',
    'ui/AIParser.js',
    'ui/ChartPanel.js',
    'ui/ColumnChooser.js',
    'ui/MasterDetail.js',
  ],
  
  // File đầu ra
  output: 'apexgrid-v2.bundle.js',
  
  // CSS files để đóng gói (optional)
  cssFiles: [
    'css/theme.css',
    'css/form.css',
  ],
  
  // Header của bundle
  header: `/**
 * ApexGrid v2.0.0 — Complete Bundle
 * All modules · Single file · UMD compatible · ~500KB unminified
 * License: MIT
 *
 * Usage:
 *   <script src="apexgrid-v2.bundle.js"></script>
 *   const { ApexGrid, ApexForm, Toast, QueryBuilder,
 *           ExcelExporter, AIParser, ChartPanel,
 *           ColumnChooser, MasterDetail, ContextMenu } = ApexGridV2;
 */
(function(global, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    global.ApexGridV2 = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function() {
'use strict';`,
  // Footer KHÔNG còn khai báo tay ở đây — xem generateFooter(), tự sinh
  // từ danh sách export trong index.js để tránh 2 nơi khai báo tách rời.
};

// ══════════════════════════════════════════════════════════════
// BUILD FUNCTIONS
// ══════════════════════════════════════════════════════════════

/**
 * Đọc nội dung file và loại bỏ IIFE wrapper, import/export statements
 */
function extractModuleContent(filePath) {
  const fullPath = path.resolve(__dirname, filePath);
  
  if (!fs.existsSync(fullPath)) {
    console.warn(`⚠️  File not found: ${filePath}`);
    return `// ── ${filePath} (NOT FOUND) ──────────────────────────────────`;
  }
  
  let content = fs.readFileSync(fullPath, 'utf8');
  const fileName = path.basename(filePath);
  
  // Loại bỏ IIFE wrapper nếu có
  // Pattern: (function() { ... })();
  content = content.replace(/^\s*\(function\s*\(\)\s*\{/, '');
  content = content.replace(/\}\s*\)\s*\(\)\s*;?\s*$/, '');
  
  // Loại bỏ 'use strict'; nếu đã có ở đầu file
  content = content.replace(/^['"]use strict['"];\s*\n?/, '');
  
  // Loại bỏ import statements (ES6 modules)
  // Pattern: import { X, Y } from './file.js';
  // Pattern: import X from './file.js';
  // Dùng flag 's' (dotAll) để '.' khớp cả xuống dòng — import nhiều dòng
  // kiểu `import {\n  X,\n  Y,\n} from '...'` từng bị bỏ sót vì '.' mặc định
  // không khớp '\n', khiến statement còn sót nguyên trong bundle và ném
  // "SyntaxError: Cannot use import statement outside a module" lúc chạy
  // (node --check KHÔNG phát hiện được lỗi này — phải test bằng cách thực
  // thi thật, ví dụ new Function(code), mới lộ ra).
  content = content.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '');
  
  // Loại bỏ export statements
  // Pattern: export { X, Y };
  // Pattern: export default X;
  // Pattern: export class/function/const/let/var
  content = content.replace(/^export\s+default\s+.*;?\s*$/gm, '');
  content = content.replace(/^export\s+(class|function|const|let|var)\s+/gm, '$1 ');
  content = content.replace(/^export\s*\{[^}]*\}\s*;?\s*$/gm, '');
  
  // Đổi const/let thành var cho biến cục bộ (tránh lỗi redeclaration)
  // Đổi export class thành class để expose ra ngoài global scope
  content = content.replace(/^const\s+/gm, 'var ');
  content = content.replace(/^let\s+/gm, 'var ');
  content = content.replace(/^export\s+class\s+/gm, 'class ');
  
  // Thêm comment đánh dấu module
  return `\n// ── ${fileName} ──────────────────────────────────\n/**\n * ApexGrid v2.0 — ${fileName}\n */\n${content.trim()}`;
}

/**
 * Đọc index.js, parse ra danh sách { names: [...], file } từ mỗi dòng
 * `export { A, B } from './path.js';` — ĐÂY LÀ NGUỒN DUY NHẤT khai báo
 * "class nào thuộc public API". build() dùng lại danh sách này để tự
 * sinh object export UMD ở footer bundle, thay vì gõ tay lần 2 — trước
 * đây 2 chỗ (index.js và footer trong CONFIG.footer) tách rời nhau,
 * là nguồn gốc của lỗi "X is not a constructor": thêm class mới vào
 * index.js mà quên thêm vào footer thì bundle build "thành công" (không
 * lỗi build-time) nhưng biến X không tồn tại trong global ApexGridV2 lúc
 * chạy trong trình duyệt — lỗi CHỈ lộ ra khi người dùng thực sự gọi `new
 * ApexGridV2.X(...)`, rất dễ bị bỏ sót nếu không tự tay test từng class.
 * Từ nay chỉ cần sửa index.js — footer tự đồng bộ theo mỗi lần build.
 */
function parseIndexExports() {
  const indexPath = path.resolve(__dirname, 'index.js');
  const content = fs.readFileSync(indexPath, 'utf8');
  const re = /^export\s*\{([^}]+)\}\s*from\s*['"](\.[^'"]+)['"]\s*;?\s*$/gm;
  const entries = [];
  let m;
  while ((m = re.exec(content)) !== null) {
    const names = m[1].split(',').map(s => s.trim()).filter(Boolean);
    names.forEach(n => {
      if (n.includes(' as ')) {
        // Bundler nối file bằng cách xoá nguyên dòng import/export — alias
        // "as" sẽ KHÔNG tồn tại trong bundle (giống lỗi "SimpleDateBox is
        // not defined" từng gặp khi ApexForm.js import alias từ
        // FormEditors.js). Cảnh báo ngay tại build-time thay vì để lộ ra
        // runtime.
        console.warn(`⚠️  index.js export "${n}" dùng "as" alias — bundler KHÔNG hỗ trợ, tên alias sẽ undefined trong bundle. Đổi tên trực tiếp trong file gốc thay vì alias ở export.`);
      }
      entries.push({ name: n.split(' as ').pop().trim(), file: m[2].replace(/^\.\//, '') });
    });
  }
  return entries;
}

/**
 * Đối chiếu danh sách file mà index.js export ra với CONFIG.modules —
 * nếu index.js khai báo export từ 1 file chưa có trong CONFIG.modules,
 * build FAIL NGAY (thay vì âm thầm sinh ra bundle thiếu class đó).
 * Chiều ngược lại (file có trong CONFIG.modules nhưng không file nào
 * export ra index.js) KHÔNG coi là lỗi — nhiều file trong CONFIG.modules
 * là file nội bộ (vd ApexGrid.rendering.js/.editing.js...) không tự
 * export riêng qua index.js, được gộp vào class ApexGrid ở file khác.
 */
function validateModuleCoverage(indexEntries) {
  const moduleSet = new Set(CONFIG.modules.map(f => f.replace(/^\.\//, '')));
  const missing = indexEntries.filter(e => !moduleSet.has(e.file));
  if (missing.length) {
    const lines = missing.map(e => `   - "${e.name}" (từ ${e.file})`).join('\n');
    throw new Error(
      `\n❌ index.js export những class sau nhưng file nguồn CHƯA có trong CONFIG.modules của build.js:\n${lines}\n` +
      `   → Class này sẽ bị thiếu trong bundle, "new ApexGridV2.${missing[0].name}(...)" sẽ ném "is not a constructor" lúc chạy.\n` +
      `   → Thêm "${missing[0].file}" vào mảng CONFIG.modules (đúng thứ tự dependency) rồi build lại.\n`
    );
  }
}

/**
 * Sinh object public API ở footer bundle TỰ ĐỘNG từ danh sách export của
 * index.js — không còn gõ tay danh sách lần 2.
 */
function generateFooter(indexEntries) {
  const names = indexEntries.map(e => e.name);
  const uniqueNames = [...new Set(names)];
  return `
// ── Public API (tự sinh từ index.js — KHÔNG sửa tay, sửa index.js) ──
return {
  version: '2.0.0',
  ${uniqueNames.join(', ')},
};
});`;
}

/**
 * Soft-check: quét bundle tìm mọi top-level "class X" đã được viết ra,
 * đối chiếu với danh sách export của index.js — class nào lọt lưới (có
 * trong bundle nhưng không export public) chỉ CẢNH BÁO, không fail build,
 * vì có thể là helper nội bộ cố ý không public.
 */
function warnUnexportedClasses(bundleBody, indexEntries) {
  const exportedNames = new Set(indexEntries.map(e => e.name));
  const classNames = [...bundleBody.matchAll(/^class\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]);
  const unexported = [...new Set(classNames)].filter(n => !exportedNames.has(n));
  if (unexported.length) {
    console.warn(`⚠️  Các class sau có trong bundle nhưng KHÔNG export qua index.js (có thể là helper nội bộ, cố ý — chỉ cảnh báo tham khảo): ${unexported.join(', ')}`);
  }
}


function build() {
  console.log('🔨 Building ApexGrid v2.0 bundle...\n');

  // Đọc danh sách export từ index.js — nguồn duy nhất cho "public API"
  const indexEntries = parseIndexExports();
  validateModuleCoverage(indexEntries); // fail sớm nếu thiếu file trong CONFIG.modules

  const parts = [CONFIG.header];

  // Thêm từng module
  CONFIG.modules.forEach(modulePath => {
    console.log(`  📦 ${modulePath}`);
    parts.push(extractModuleContent(modulePath));
  });

  const bundleBody = parts.join('\n');
  warnUnexportedClasses(bundleBody, indexEntries); // cảnh báo tham khảo, không fail

  // Footer tự sinh từ index.js — không dùng CONFIG.footer viết tay nữa
  const bundle = bundleBody + '\n' + generateFooter(indexEntries);

  // Ghi file
  fs.writeFileSync(path.resolve(__dirname, CONFIG.output), bundle, 'utf8');

  const sizeKB = (Buffer.byteLength(bundle, 'utf8') / 1024).toFixed(1);
  console.log(`\n✅ Bundle created: ${CONFIG.output} (${sizeKB} KB)`);
  console.log(`   Public API: ${new Set(indexEntries.map(e => e.name)).size} exports (tự sinh từ index.js)`);
}

/**
 * Watch mode - theo dõi thay đổi và tự động build
 */
function watch() {
  console.log('👀 Watch mode enabled. Press Ctrl+C to stop.\n');
  
  // Build lần đầu
  build();
  
  // Theo dõi thay đổi
  const watchFiles = [...CONFIG.modules, ...CONFIG.cssFiles];
  const watchPaths = watchFiles.map(f => path.resolve(__dirname, f));
  
  // Debounce để tránh build nhiều lần
  let timeout = null;
  
  watchPaths.forEach(filePath => {
    if (fs.existsSync(filePath)) {
      fs.watchFile(filePath, { interval: 500 }, () => {
        if (timeout) clearTimeout(timeout);
        timeout = setTimeout(() => {
          console.log(`\n📝 File changed: ${path.basename(filePath)}`);
          build();
        }, 300);
      });
    }
  });
  
  // Xử lý Ctrl+C
  process.on('SIGINT', () => {
    console.log('\n\n👋 Stopping watch mode...');
    watchPaths.forEach(p => fs.unwatchFile(p));
    process.exit(0);
  });
}

// ══════════════════════════════════════════════════════════════
// MAIN
// ══════════════════════════════════════════════════════════════

const args = process.argv.slice(2);

if (args.includes('--watch') || args.includes('-w')) {
  watch();
} else {
  build();
}