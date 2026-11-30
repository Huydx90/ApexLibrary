/**
 * ApexGrid v2.0 — _gridUtils.js
 * Helper nội bộ dùng chung giữa ApexGrid.js và các module
 * ApexGrid.*.js sau khi tách (rendering/events/editing/selection/importExport).
 * Không export ra Public API của bundle.
 */

/** Escape HTML để chống XSS khi build chuỗi HTML từ dữ liệu */
export const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');

/** Escape giá trị dùng trong CSS selector (fallback khi không có CSS.escape) */
export const cssEsc = s => (typeof CSS !== 'undefined' && CSS.escape)
  ? CSS.escape(String(s))
  : String(s).replace(/["\\\]\[]/g, '\\$&');

/** Sinh id duy nhất, dùng cho DOM id tạm (vd input trong editor) */
export const uid = (() => { let n = 0; return () => `apxg_${++n}`; })();

/** Debounce 1 hàm theo ms */
export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

/**
 * Copy toàn bộ method từ prototype của 1 "mixin class" sang prototype đích.
 * Dùng class (thay vì object literal) để viết method tự nhiên, không cần
 * dấu phẩy giữa các method — nhưng class methods là non-enumerable nên
 * Object.assign thông thường sẽ bỏ qua, do đó cần copy thủ công bằng
 * Object.getOwnPropertyNames.
 */
export function mixin(targetProto, sourceProto) {
  for (const name of Object.getOwnPropertyNames(sourceProto)) {
    if (name === 'constructor') continue;
    targetProto[name] = sourceProto[name];
  }
}
