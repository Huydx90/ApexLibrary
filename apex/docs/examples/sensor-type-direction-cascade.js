/**
 * Ví dụ: cột sensor_type (single-select) và sensor_direction (multi-select)
 * trong ApexGrid, với dataSource của sensor_direction phụ thuộc sensor_type.
 *
 * Yêu cầu (Đỗ Xuân Huy, 09-09-2026):
 * - sensor_type = 'all'  → sensor_direction có 7 lựa chọn (nhóm thermal_ và ultrasonic_).
 *   Cho phép multi-select nhưng mỗi loại (thermal/ultrasonic) chỉ giữ 1 hướng —
 *   nếu chọn nhiều hơn thì tự động chỉ giữ phần tử ĐẦU TIÊN của mỗi loại
 *   (sửa NGAY khi tick, không cần đợi submit).
 * - sensor_type khác 'all' → sensor_direction chỉ còn 4 lựa chọn (up/mid/down
 *   + rỗng). Nếu người dùng chọn nhiều hơn 1: khi bấm Lưu mới báo toast
 *   "chỉ được chọn 1" và tự lấy firstOrDefault.
 *
 * Yêu cầu bản thân thư viện (đã patch trong ApexGrid.editing.js):
 *   - col.lookup.dataSource  có thể là hàm (rowData) => [...] — được gọi lại
 *     mỗi khi mở form VÀ mỗi khi field cascadeFrom đổi giá trị.
 *   - col.lookup.cascadeFrom = '<field>' — khi field đó đổi giá trị, cột này
 *     tự reset value + tính lại dataSource.
 *   - col.lookup.onSelectionChange(values, rowData) → { value, message } —
 *     chạy LIVE mỗi lần người dùng thay đổi lựa chọn (dùng cho case 'all').
 *   - col.lookup.onSubmitNormalize(values, rowData) → { value, message } —
 *     chạy 1 LẦN lúc bấm Lưu (dùng cho case khác 'all', có toast).
 */

const DIRECTION_OPTIONS_ALL = [
  { value: '',                name: '(Chưa chọn)' },
  { value: 'thermal_up',      name: 'Thermal Up' },
  { value: 'thermal_mid',     name: 'Thermal Mid' },
  { value: 'thermal_down',    name: 'Thermal Down' },
  { value: 'ultrasonic_up',   name: 'Ultrasonic Up' },
  { value: 'ultrasonic_mid',  name: 'Ultrasonic Mid' },
  { value: 'ultrasonic_down', name: 'Ultrasonic Down' },
];

const DIRECTION_OPTIONS_SINGLE = [
  { value: '',     name: '(Chưa chọn)' },
  { value: 'up',   name: 'Up' },
  { value: 'mid',  name: 'Mid' },
  { value: 'down', name: 'Down' },
];

// Dùng khi resolveLookup() gọi hàm lúc KHỞI TẠO grid (chưa có rowData) —
// trả về union của cả 2 tập để getLookupDisplay() luôn map đúng chữ hiển
// thị cho cell read-only, bất kể sensor_type của dòng đó là gì.
const DIRECTION_OPTIONS_UNION = [
  ...DIRECTION_OPTIONS_ALL,
  ...DIRECTION_OPTIONS_SINGLE.filter(o => o.value !== ''),
];

function getDirectionOptions(rowData) {
  if (!rowData) return DIRECTION_OPTIONS_UNION;             // lúc grid init / hiển thị
  return rowData.sensor_type === 'all'
    ? DIRECTION_OPTIONS_ALL
    : DIRECTION_OPTIONS_SINGLE;
}

// case sensor_type === 'all': mỗi loại (thermal_/ultrasonic_) chỉ giữ 1
function pruneAllTypeSelection(values) {
  const seenPrefix = new Set();
  const kept = [];
  for (const v of values) {
    if (!v) continue;
    const prefix = String(v).split('_')[0]; // 'thermal' | 'ultrasonic'
    if (seenPrefix.has(prefix)) continue;
    seenPrefix.add(prefix);
    kept.push(v);
  }
  return kept;
}

const columns = [
  {
    field: 'sensor_type',
    caption: 'Loại cảm biến',
    lookup: {
      dataSource: [
        { value: 'all',        name: 'All' },
        { value: 'thermal',    name: 'Thermal' },
        { value: 'ultrasonic', name: 'Ultrasonic' },
      ],
      valueExpr: 'value',
      displayExpr: 'name',
    },
  },
  {
    field: 'sensor_direction',
    caption: 'Hướng cảm biến',
    lookup: {
      multiSelect: true,
      cascadeFrom: 'sensor_type',        // reset + tính lại dataSource khi sensor_type đổi
      dataSource: getDirectionOptions,   // (rowData) => options[]
      valueExpr: 'value',
      displayExpr: 'name',

      // Live, im lặng — dùng cho case 'all'
      onSelectionChange: (values, rowData) => {
        if (rowData?.sensor_type !== 'all') return { value: values };
        const kept = pruneAllTypeSelection(values);
        return { value: kept }; // không cần message — tự sửa im lặng
      },

      // Chạy lúc bấm Lưu — dùng cho case khác 'all'
      onSubmitNormalize: (values, rowData) => {
        if (rowData?.sensor_type === 'all') return {}; // đã xử lý ở onSelectionChange
        const arr = Array.isArray(values) ? values.filter(Boolean) : [];
        if (arr.length > 1) {
          return {
            value: [arr[0]],
            message: 'Hướng cảm biến chỉ được chọn 1 khi loại cảm biến khác "All"',
          };
        }
        return {};
      },
    },
  },
];

module.exports = { columns, getDirectionOptions, pruneAllTypeSelection };
