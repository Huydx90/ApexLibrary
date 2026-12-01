# ApexGrid v2.0

**Enterprise DataGrid Library** — Vanilla JavaScript, Zero Dependency

Một thư viện DataGrid chuyên nghiệp lấy cảm hứng từ DevExpress, hỗ trợ virtual scroll, filter popup, lookup API, QueryBuilder, ApexForm, state persistence và dark mode.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Version](https://img.shields.io/badge/version-2.0.0-green.svg)
![Size](https://img.shields.io/badge/size-500KB_unminified-informational.svg)

---

Tài liệu khác: [Hướng dẫn sử dụng chi tiết](docs/APEX_LIBRARY_USAGE_GUIDE.md) · [Chuyển từ DevExpress sang Apex](docs/MIGRATION_GUIDE_DEVEXPRESS_TO_APEX.md) · [Ví dụ](docs/examples/)

## 📑 Mục lục

- [Cài đặt](#-cài-đặt)
- [ApexGrid](#-apexgrid)
- [ApexForm](#-apexform)
- [QueryBuilder](#-querybuilder)
- [Toast](#-toast)
- [ConfirmDialog](#-confirmdialog)
- [ProgressBar](#-progressbar)
- [ContextMenu](#-contextmenu)
- [ExcelExporter](#-excelexporter)
- [AIParser & AISearchBar](#-aiparser--aisearchbar)
- [Charts](#-charts)
- [ColumnChooser](#-columnchooser)
- [MasterDetail](#-masterdetail)
- [Editors](#-editors)
- [Build & Development](#-build--development)

---

## 🚀 Cài đặt

### Cách 1: Sử dụng Bundle (Khuyên dùng)

```html
<!-- CSS -->
<link rel="stylesheet" href="css/theme.css">
<link rel="stylesheet" href="css/form.css">

<!-- JavaScript - Chỉ cần 1 file -->
<script src="apexgrid-v2.bundle.js"></script>

<script>
  const { 
    ApexGrid, ApexForm, Toast, QueryBuilder,
    ExcelExporter, AIParser, ChartPanel 
  } = ApexGridV2;
</script>
```

### Cách 2: Nạp từ GitHub Pages hoặc CDN

Sau khi bật GitHub Pages (xem [Publish demo lên GitHub Pages](#publish-demo-lên-github-pages)), thư viện được build và publish lại mỗi lần push lên `main`:

```html
<link rel="stylesheet" href="https://huydx90.github.io/ApexLibrary/css/theme.css">
<link rel="stylesheet" href="https://huydx90.github.io/ApexLibrary/css/form.css">
<script src="https://huydx90.github.io/ApexLibrary/apexgrid-v2.bundle.js"></script>
```

Cố định phiên bản qua jsDelivr (khuyên dùng cho môi trường thật — bản cập nhật sau không ảnh hưởng trang đang chạy). Cần tạo tag `v2.0.0` trên GitHub:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/Huydx90/ApexLibrary@v2.0.0/css/theme.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/Huydx90/ApexLibrary@v2.0.0/css/form.css">
<script src="https://cdn.jsdelivr.net/gh/Huydx90/ApexLibrary@v2.0.0/apexgrid-v2.bundle.js"></script>
```

> GitHub Pages (tài khoản miễn phí) và jsDelivr chỉ hoạt động với repo **công khai**. Repo riêng tư: tiếp tục copy file bằng `build-apexgrid.cmd`, hoặc `npm install github:Huydx90/ApexLibrary#v2.0.0` (máy cài cần quyền đọc repo).

### Publish demo lên GitHub Pages

Workflow `.github/workflows/pages.yml` tự chạy **mỗi lần push lên `main`**:
1. Build lại `apexgrid-v2.bundle.js` từ mã nguồn (`node build.js`).
2. Chạy unit test (`npm test`); nếu lỗi thì **không** deploy.
3. Gom file cần publish vào `_site/` (`scripts/build-site.cjs`): các trang HTML, bundle, CSS, mã nguồn module, docs.
4. Deploy lên GitHub Pages.

Nhờ vậy, trên Pages luôn là bundle build từ mã nguồn mới nhất, kể cả khi quên chạy `node build.js` trước khi commit. Trường hợp đó workflow sẽ hiện cảnh báo, vì link jsDelivr và `build-apexgrid.cmd` vẫn dùng file bundle trong repo.

Cài đặt một lần trên GitHub:
1. **Settings → General → Default branch:** chọn `main`.
2. **Settings → General → Danger Zone → Change visibility → Public** (hoặc dùng gói GitHub trả phí để giữ repo riêng tư).
3. **Settings → Pages → Build and deployment → Source:** chọn **GitHub Actions**.
4. Chạy lần đầu: push lên `main`, hoặc vào tab **Actions → Deploy GitHub Pages → Run workflow**. Tiến trình và link trang xem ở tab Actions.

Sau khi deploy xong:
- Trang chủ: `https://huydx90.github.io/ApexLibrary/` (`index.html` — có grid chạy thử và đoạn code nhúng)
- `https://huydx90.github.io/ApexLibrary/demo.html`
- `https://huydx90.github.io/ApexLibrary/apexgrid-demo.html`
- Thư viện: `https://huydx90.github.io/ApexLibrary/apexgrid-v2.bundle.js`; dạng ES module: `import { ApexGrid } from 'https://huydx90.github.io/ApexLibrary/index.js'`

Thử ở máy local: `node build.js && node scripts/build-site.cjs`, rồi mở `_site/` bằng một static server bất kỳ.

> Workflow cần GitHub Actions chạy được. Với repo công khai thì Actions miễn phí; nếu tài khoản đang lỗi thanh toán, job sẽ không được khởi động cho tới khi xử lý xong phần Billing.

---

## 📊 ApexGrid

DataGrid chuyên nghiệp với virtual scroll, filter popup, inline editing.

### Khởi tạo cơ bản

```javascript
const { ApexGrid } = ApexGridV2;

const grid = new ApexGrid('#gridContainer', {
  // Dữ liệu
  dataSource: [
    { id: 1, name: 'Nguyễn Văn An', dept: 1, salary: 65000000, hireDate: '2020-05-01' },
    { id: 2, name: 'Trần Thị Bình', dept: 2, salary: 58000000, hireDate: '2021-03-15' },
  ],
  keyField: 'id',
  
  // Layout
  height: '400px',
  showRowNumbers: true,
  pageSize: 20,
  
  // Features
  allowEditing: true,
  allowAdding: true,
  allowDeleting: true,
  allowSorting: true,
  allowFiltering: true,
  allowFilterPopup: true,
  allowSearch: true,
  allowExport: true,
  
  // State persistence
  stateStoreKey: 'my_grid_state',
  
  // Định nghĩa cột
  columns: [
    { field: 'id', caption: 'ID', width: 60, allowEdit: false },
    { field: 'name', caption: 'Họ tên', width: 200 },
    { 
      field: 'dept', 
      caption: 'Phòng ban',
      lookup: {
        dataSource: [
          { id: 1, name: 'Engineering' },
          { id: 2, name: 'Product' },
          { id: 3, name: 'Design' }
        ],
        valueExpr: 'id',
        displayExpr: 'name'
      }
    },
    { field: 'salary', caption: 'Lương', dataType: 'currency', width: 150 },
    { field: 'hireDate', caption: 'Ngày vào', dataType: 'date', width: 120 }
  ],
  
  // Events
  onRowSaved: (row, action) => {
    console.log(`${action === 'create' ? 'Thêm' : 'Cập nhật'}:`, row);
  },
  onRowDeleted: (row) => {
    console.log('Đã xóa:', row);
  },
  onRowClick: (row, event) => {
    console.log('Click:', row);
  }
});
```

### Tùy chọn cấu hình

| Option | Type | Default | Mô tả |
|--------|------|---------|-------|
| `dataSource` | Array \| string | `[]` | Dữ liệu (array hoặc URL API) |
| `keyField` | string | `'id'` | Khóa chính |
| `columns` | Array | `[]` | Định nghĩa cột |
| `height` | string | `null` | Chiều cao vùng dữ liệu (vd `'400px'`), cuộn bên trong |
| `pageSize` | number | `20` | Số dòng/trang |
| `pageSizeOptions` | Array | `[10,20,50,100]` | Các lựa chọn pageSize |
| `allowEditing` | boolean | `true` | Cho phép sửa |
| `allowAdding` | boolean | `true` | Cho phép thêm mới |
| `allowDeleting` | boolean | `true` | Cho phép xóa |
| `allowSorting` | boolean | `true` | Cho phép sort |
| `allowSelection` | boolean | `false` | Bật cột checkbox chọn nhiều dòng |
| `allowFiltering` | boolean | `true` | Cho phép filter text |
| `allowFilterPopup` | boolean | `true` | Filter popup DevExpress-style |
| `allowSearch` | boolean | `true` | Tìm kiếm toàn cục |
| `allowExport` | boolean | `true` | Xuất CSV |
| `allowRefresh` | boolean | `true` | Nút làm mới |
| `allowColumnResize` | boolean | `true` | Thay đổi độ rộng cột |
| `showRowNumbers` | boolean | `false` | Hiển thị số thứ tự |
| `rowAlternate` | boolean | `true` | Màu xen kẽ dòng |
| `density` | string | `'normal'` | Mật độ: compact, normal, comfortable |
| `stateStoreKey` | string | `null` | Key lưu state vào localStorage |
| `editMode` | string | `'row'` | Chế độ sửa: `row`, `cell`, `batch` — xem [Chế độ nâng cao](#chế-độ-nâng-cao) |
| `sendOnlyChangedFields` | boolean | `false` | Khi cập nhật, chỉ gửi cột đã đổi (+ khoá) cho API — xem [Chỉ gửi cột đã đổi](#chỉ-gửi-cột-đã-đổi--sendonlychangedfields) |
| `remoteOperations` | boolean | `false` | Server xử lý paging/sort/filter — xem [Remote DataSource](#remote-datasource) |
| `virtualScrolling` | boolean | `false` | Chỉ render dòng trong vùng nhìn thấy (local data, cần `height`) |
| `virtualBuffer` | number | `10` | Số dòng đệm trên/dưới khi `virtualScrolling` |
| `allowRowDrag` | boolean | `false` | Kéo-thả để sắp xếp dòng (local data, khi không sort) |
| `onCellClick` | function | `null` | `({ row, key, field, value, column, event }) => {}` |
| `onRowReordered` | function | `null` | `({ row, fromIndex, toIndex, data }) => {}` — sau khi kéo-thả dòng |

### Cấu hình cột (Column Options)

```javascript
columns: [
  {
    field: 'salary',           // Tên trường dữ liệu
    caption: 'Lương',          // Tiêu đề cột
    width: 150,                // Độ rộng (px)
    minWidth: 80,              // Độ rộng tối thiểu
    dataType: 'currency',      // Kiểu: string, number, currency, date, datetime, boolean
    align: 'right',            // Căn lề: left, center, right
    allowSort: true,           // Cho phép sort
    allowFilter: true,         // Cho phép filter
    allowFilterPopup: true,    // Cho phép filter popup
    allowEdit: true,           // Cho phép sửa
    visible: true,             // Hiển thị cột
    fixed: false,              // Cố định cột
    
    // Lookup - hiển thị text từ ID
    lookup: {
      dataSource: [...],       // Array hoặc URL
      valueExpr: 'id',          // Trường giá trị
      displayExpr: 'name'      // Trường hiển thị
    },
    
    // Format số/tiền
    format: {
      currency: 'VND',
      decimals: 0
    },
    
    // Cell template tùy chỉnh
    cellTemplate: (value, row) => {
      return `<strong>${value}</strong>`;
    },
    
    // Editor khi sửa
    editorType: 'number',
    editorOptions: {
      min: 0,
      step: 1000000
    },
    
    // CSS class tùy chỉnh
    cssClass: 'salary-cell',

    // Danh sách giá trị cho filter popup (mặc định lấy từ dữ liệu đang có).
    // Mảng giá trị, mảng { value, text }, hoặc hàm (có thể async).
    // Nên khai báo khi remoteOperations = true (grid chỉ giữ trang hiện tại);
    // cột lookup khi đó tự dùng toàn bộ danh sách lookup.
    filterValues: async ({ field }) => (await fetch(`/api/distinct/${field}`)).json()
  }
]
```

### Chế độ nâng cao

#### Virtual scrolling

```javascript
new ApexGrid('#grid', {
  dataSource: bigArray,          // vd 100.000 dòng
  height: '500px',               // bắt buộc
  virtualScrolling: true,        // không phân trang, chỉ render dòng đang thấy
});
grid.scrollToRow(key);           // cuộn tới dòng theo key
```

Chỉ áp dụng cho dữ liệu local (với `remoteOperations: true` grid vẫn phân trang). Khi đang sửa một dòng, vùng render tạm giữ nguyên để không mất editor.

#### Sửa theo ô — `editMode: 'cell'`

Bấm vào một ô để sửa riêng ô đó. **Enter** hoặc bấm ra ngoài → lưu ngay (gọi `onRowSaved` / `editAjax` / `CustomStore` như chế độ `row`), **Esc** → huỷ. Nút ✏ vẫn sửa cả dòng.

#### Sửa hàng loạt — `editMode: 'batch'`

Sửa từng ô như chế độ `cell`, nhưng thay đổi chỉ được ghi tạm (dòng đã sửa có vạch đánh dấu). Toolbar hiện nút **Lưu thay đổi (n)** / **Hủy thay đổi**.

```javascript
const grid = new ApexGrid('#grid', {
  editMode: 'batch',
  onRowsSaved: (rows, action) => fetch('/api/users/bulk', {   // gọi 1 lần cho cả lô
    method: 'PUT', body: JSON.stringify(rows),
  }),
});

grid.hasChanges();     // còn thay đổi chưa lưu?
grid.getChanges();     // [{ key, data }]
await grid.saveChanges();
grid.cancelChanges();  // khôi phục dữ liệu gốc
```

Thứ tự gửi khi `saveChanges()`: `dataSource.store.update` (từng dòng) → `editAjax.updateUrl` (PUT từng dòng) → `onRowsSaved(rows, 'update')` → `onRowSaved(row, 'update')` từng dòng. Lỗi → giữ nguyên thay đổi để lưu lại. Thêm mới / xoá dòng vẫn thực hiện ngay như chế độ `row`.

#### Chỉ gửi cột đã đổi — `sendOnlyChangedFields`

Giống DevExpress (`onRowUpdating.newData`, `CustomStore.update(key, values)`): khi bật, lúc cập nhật dòng grid chỉ gửi **các cột có giá trị thay đổi** kèm khoá, thay vì cả dòng. Grid vẫn giữ và hiển thị dòng đầy đủ.

```javascript
new ApexGrid('#grid', {
  keyField: 'id',
  sendOnlyChangedFields: true,      // false (mặc định) = gửi cả dòng
  onRowSaved: (data, action) => {   // action === 'update' → data = { id: 5, salary: 32000000 }
    return fetch(`/api/employees/${data.id}`, { method: 'PATCH', body: JSON.stringify(data) });
  },
});
```

| Cách lưu | Nhận gì khi bật option |
|---|---|
| `onRowSaved(data, 'update')` (không có store / editAjax) | `{ [keyField], ...cột đã đổi }` |
| `dataSource: { store }` → `store.update(key, values)` | `values` = `{ [keyField], ...cột đã đổi }`; response (nếu là object) được gộp vào dòng |
| `editAjax.updateUrl` | Body PUT = `{ [keyField], ...cột đã đổi }`; `updateUrl` dạng hàm nhận `(payload, dòngĐầyĐủ)` |
| `editMode: 'batch'` | `onRowsSaved(values[], 'update')`, `store.update`, PUT — mỗi phần tử chỉ chứa cột đã đổi; `getChanges()` trả `{ key, data, values }` |

- Áp dụng cho mọi chế độ sửa: inline (`row`), `cell`, `batch` và form dialog (`editType: 'form'`).
- Không cột nào đổi → **không gọi API**, chỉ đóng chế độ sửa.
- So sánh: `null` / `undefined` / `''` coi như nhau; số và chuỗi cùng giá trị coi như nhau (ô `<select>` trả `"1"` cho id `1`); mảng / object so sánh sâu. So theo field cấp 1 — field lồng (`address.city`) đổi thì gửi cả object `address`.
- Khi có `store` hoặc `editAjax`, `onRowSaved` vẫn được gọi sau khi lưu xong với **dòng đầy đủ** (dùng để báo toast...).

#### Kéo-thả dòng — `allowRowDrag: true`

```javascript
new ApexGrid('#grid', {
  dataSource: items,
  allowRowDrag: true,
  onRowReordered: ({ row, fromIndex, toIndex, data }) => saveOrder(data.map(r => r.id)),
});
grid.moveRow(fromKey, toKey, 'after');   // hoặc 'before'
```

Chỉ bật khi dữ liệu local, không có sort và không đang sửa dòng.

### Methods

```javascript
// Làm mới dữ liệu
grid.refresh();

// Lấy dữ liệu
const allData = grid.getData();
const row = grid._findRow(1);  // Tìm row theo key

// Gán dữ liệu mới
grid.setData(newDataArray);

// Áp dụng FilterGroup (từ QueryBuilder / AIParser) — xem mục grid.applyFilter
grid.applyFilter({ logic: 'and', rules: [{ field: 'salary', op: '>', value: 30e6 }] });

// Xóa filters (gồm cả bộ lọc applyFilter)
grid.clearFilters();

// Xuất CSV
grid.exportCSV('data.csv');

// Chuyển trang
grid.goToPage(2);

// Hủy grid
grid.destroy();
```

### Row Selection (Chọn nhiều dòng)

Bật tính năng chọn nhiều dòng bằng checkbox với `allowSelection: true`.

```javascript
const grid = new ApexGrid('#grid', {
  dataSource: [...],
  keyField: 'id',
  allowSelection: true,   // ← Bật cột checkbox

  // Callback khi thay đổi selection
  onSelectionChanged: (selectedRows) => {
    console.log(`Đã chọn ${selectedRows.length} dòng:`, selectedRows);
  },
});
```

**Tính năng:**
- Checkbox header "Select All" — chọn/bỏ tất cả dòng trên trang hiện tại
- Checkbox từng dòng — chọn/bỏ từng dòng
- Trạng thái indeterminate trên header khi chọn một phần
- Footer hiển thị số dòng đã chọn (VD: "✓ 3 đã chọn")
- Selection được giữ nguyên khi chuyển trang

**Methods:**

```javascript
// Lấy các dòng đã chọn
const rows = grid.getSelectedRows();

// Chọn/bỏ chọn dòng theo key
grid.selectRow(1);      // Chọn dòng có key = 1
grid.deselectRow(1);    // Bỏ chọn dòng có key = 1
grid.selectRow();       // Chọn tất cả
grid.deselectRow();     // Bỏ chọn tất cả

// Xóa tất cả selection
grid._state.selectedKeys.clear();
grid._renderBody();
grid._renderFooter();
```

### Remote DataSource

```javascript
const grid = new ApexGrid('#grid', {
  dataSource: 'https://api.example.com/users',
  keyField: 'id',
  remoteOperations: true,
  columns: [...]
});
```

- `remoteOperations: true` — **server xử lý paging/sort/filter/search**. Mỗi lần đổi trang, sort, gõ ô lọc/tìm kiếm hoặc chọn filter popup, grid gọi lại API với:
  - `skip`, `take` — vị trí và số dòng của trang
  - `sort` — `[{ field, dir: 'asc'|'desc' }]`
  - `filter` — `[{ field, op: 'contains', value }]` cho ô lọc text, `[{ field, op: 'anyof', value: [...] }]` cho filter popup
  - `search` — từ khoá ô tìm kiếm toàn cục

  (GET: gửi qua query string, `sort`/`filter` là JSON; POST: gửi trong body.) Server trả về `{ data: [...], totalCount: N }` — khai báo `dataField: 'data'`, `totalField: 'totalCount'` khi dùng `dataSource: { url, dataField, totalField }`. Pager dùng `totalCount` của server.
  > Lưu ý: danh sách giá trị trong filter popup chỉ lấy từ trang đang hiển thị.
- `remoteOperations: false` (mặc định) — coi dữ liệu server trả về là **toàn bộ** tập dữ liệu; paging/sort/filter làm ở client.
- Response về muộn của request cũ (vd gõ tìm kiếm nhanh) tự động bị bỏ qua, không đè kết quả mới.

### State Persistence

```javascript
// Tự động lưu state vào localStorage
const grid = new ApexGrid('#grid', {
  stateStoreKey: 'my_grid_state',  // Key duy nhất
  // ... other options
});

// State được lưu bao gồm:
// - Sort state
// - Column widths
// - Page size
// - Filters
```

---

## 📝 ApexForm

Form builder với grid layout, validation, cascade combobox.

### Khởi tạo cơ bản

```javascript
const { ApexForm } = ApexGridV2;

const form = new ApexForm('#formContainer', {
  // Layout
  colCount: 2,              // Số cột
  labelMode: 'top',         // Vị trí label: top, left, floating
  labelWidth: 160,         // Độ rộng label (khi labelMode: left)
  labelAlign: 'left',      // Căn lề label: left, right
  
  // Validation
  showValidationSummary: true,
  showRequiredMark: true,
  requiredMark: ' *',
  
  // Dữ liệu ban đầu
  formData: {
    fullName: '',
    email: '',
    phone: '',
    dept: null,
    salary: 10000000,
    hireDate: null,
    bio: '',
    active: true,
    notifications: false
  },
  
  // Định nghĩa các item
  items: [
    // === GROUP ===
    {
      itemType: 'group',
      caption: 'Thông tin cá nhân',
      colCount: 2,
      items: [
        {
          dataField: 'fullName',
          label: 'Họ và tên',
          editorType: 'TextBox',
          colSpan: 2,
          validationRules: [
            { type: 'required', message: 'Họ tên là bắt buộc' },
            { type: 'minLength', min: 3, message: 'Tối thiểu 3 ký tự' }
          ],
          editorOptions: {
            placeholder: 'Nhập họ và tên...',
            clearButton: true
          }
        },
        {
          dataField: 'email',
          label: 'Email',
          editorType: 'TextBox',
          validationRules: [
            { type: 'required' },
            { type: 'email', message: 'Email không hợp lệ' }
          ],
          editorOptions: {
            mode: 'email',
            placeholder: 'user@company.com',
            prefix: '✉'
          }
        },
        {
          dataField: 'phone',
          label: 'Điện thoại',
          editorType: 'TextBox',
          editorOptions: {
            mask: '0000 000 000',
            placeholder: '0xxx xxx xxx'
          }
        }
      ]
    },
    
    // === GROUP 2 ===
    {
      itemType: 'group',
      caption: 'Thông tin công việc',
      colCount: 2,
      items: [
        {
          dataField: 'dept',
          label: 'Phòng ban',
          editorType: 'ComboBox',
          validationRules: [{ type: 'required' }],
          editorOptions: {
            dataSource: deptList,
            valueExpr: 'id',
            displayExpr: 'name',
            searchEnabled: true,
            placeholder: 'Chọn phòng ban...'
          }
        },
        {
          dataField: 'salary',
          label: 'Lương (VNĐ)',
          editorType: 'NumberBox',
          editorOptions: {
            min: 0,
            step: 500000,
            format: { currency: 'VND', decimals: 0 },
            showSpinButtons: true
          }
        },
        {
          dataField: 'hireDate',
          label: 'Ngày vào làm',
          editorType: 'DateBox',
          validationRules: [{ type: 'required' }]
        },
        {
          dataField: 'bio',
          label: 'Giới thiệu',
          editorType: 'TextArea',
          colSpan: 2,
          editorOptions: {
            rows: 3,
            maxLength: 300,
            autoResize: true,
            showCounter: true
          }
        }
      ]
    },
    
    // === CHECKBOX & SWITCH ===
    {
      itemType: 'group',
      caption: 'Cài đặt',
      colCount: 2,
      items: [
        {
          dataField: 'active',
          label: '',
          editorType: 'CheckBox',
          editorOptions: {
            text: 'Đang làm việc'
          }
        },
        {
          dataField: 'notifications',
          label: '',
          editorType: 'Switch',
          editorOptions: {
            onText: 'BẬT',
            offText: 'TẮT'
          }
        }
      ]
    },
    
    // === BUTTON ===
    {
      itemType: 'button',
      text: 'Lưu',
      buttonType: 'primary',
      colSpan: 2,
      onClick: async ({ component }) => {
        const { isValid } = await component.validate();
        if (isValid) {
          console.log('Data:', component.getData());
        }
      }
    }
  ]
});
```

### Editor Types

| EditorType | Mô tả |
|------------|-------|
| `TextBox` | Ô nhập text |
| `NumberBox` | Ô nhập số với spin buttons |
| `ComboBox` | Dropdown select |
| `DateBox` | Chọn ngày |
| `CheckBox` | Checkbox |
| `Switch` | Toggle switch |
| `TextArea` | Ô nhập nhiều dòng |

### Validation Rules

```javascript
validationRules: [
  { type: 'required', message: 'Trường bắt buộc' },
  { type: 'minLength', min: 3, message: 'Tối thiểu 3 ký tự' },
  { type: 'maxLength', max: 100, message: 'Tối đa 100 ký tự' },
  { type: 'min', min: 0, message: 'Không được âm' },
  { type: 'max', max: 100, message: 'Không quá 100' },
  { type: 'pattern', regex: /^[A-Z]+$/, message: 'Chỉ chữ hoa' },
  { type: 'email', message: 'Email không hợp lệ' },
  { type: 'phone', message: 'SĐT không hợp lệ' },
  { type: 'compare', field: 'password', op: '=', message: 'Mật khẩu không khớp' },
  { type: 'custom', validator: (value, model) => {
    return value > model.minValue ? true : 'Phải lớn hơn giá trị tối thiểu';
  }}
]
```

### Cascade ComboBox

```javascript
const form = new ApexForm('#form', {
  formData: { province: null, district: null, ward: null },
  items: [
    {
      dataField: 'province',
      label: 'Tỉnh/Thành phố',
      editorType: 'ComboBox',
      editorOptions: {
        dataSource: provinces,
        valueExpr: 'id',
        displayExpr: 'name'
      },
      onValueChanged: async ({ value, component }) => {
        // Reset các cấp dưới
        component.getEditor('district').setValue(null, true);
        component.getEditor('ward').setValue(null, true);
        // Load dữ liệu cấp dưới
        await component.getEditor('district').setDataSource(districtsByProvince[value] || []);
        component.getEditor('district').setDisabled(!value);
        component.getEditor('ward').setDisabled(true);
      }
    },
    {
      dataField: 'district',
      label: 'Quận/Huyện',
      editorType: 'ComboBox',
      editorOptions: {
        dataSource: [],
        valueExpr: 'id',
        displayExpr: 'name',
        disabled: true
      },
      onValueChanged: async ({ value, component }) => {
        component.getEditor('ward').setValue(null, true);
        await component.getEditor('ward').setDataSource(wardsByDistrict[value] || []);
        component.getEditor('ward').setDisabled(!value);
      }
    },
    {
      dataField: 'ward',
      label: 'Phường/Xã',
      editorType: 'ComboBox',
      editorOptions: {
        dataSource: [],
        valueExpr: 'id',
        displayExpr: 'name',
        disabled: true
      }
    }
  ]
});
```

### Form Methods

```javascript
// Lấy dữ liệu
const data = form.getData();

// Gán dữ liệu
form.setData({ fullName: 'Nguyễn Văn A', email: 'a@example.com' });

// Lấy editor theo field
const emailEditor = form.getEditor('email');

// Validate
const { isValid, errors } = await form.validate();

// Reset về giá trị ban đầu
form.reset();

// Focus vào trường lỗi đầu tiên
form.focusFirstInvalid();

// Disable/Enable toàn bộ form
form.setDisabled(true);

// Hủy form
form.destroy();
```

---

## 🔍 QueryBuilder

Xây dựng điều kiện lọc phức tạp kiểu DevExpress/Jira.

### Khởi tạo

```javascript
const { QueryBuilder } = ApexGridV2;

const qb = new QueryBuilder('#queryBuilder', {
  // Định nghĩa các trường
  fields: [
    { field: 'name', label: 'Họ tên', dataType: 'string' },
    { field: 'salary', label: 'Lương', dataType: 'number' },
    { field: 'hireDate', label: 'Ngày vào', dataType: 'date' },
    { field: 'level', label: 'Cấp độ', dataType: 'string' },
    { field: 'active', label: 'Đang làm', dataType: 'boolean' }
  ],
  
  // Giá trị ban đầu
  value: {
    logic: 'and',
    rules: [
      { field: 'salary', op: '>=', value: '30000000' },
      { field: 'level', op: '=', value: 'senior' }
    ]
  },
  
  // Cấu hình
  maxDepth: 3,  // Độ sâu lồng nhau tối đa
  
  // Event khi thay đổi
  onChange: (filter) => {
    console.log('Filter:', filter);
    // Apply to grid
    applyFilterToGrid(filter);
  }
});
```

### Operators theo kiểu dữ liệu

| Kiểu | Operators |
|------|-----------|
| string | =, !=, contains, notcontains, startswith, endswith, isblank, isnotblank |
| number | =, !=, >, >=, <, <=, between, isblank, isnotblank |
| date | =, !=, >, <, between, isblank, isnotblank |
| boolean | =, != |
| enum | =, !=, anyof, noneof |

### Methods

```javascript
// Lấy filter hiện tại
const filter = qb.getValue();

// Gán filter mới
qb.setValue({
  logic: 'or',
  rules: [
    { field: 'level', op: '=', value: 'senior' },
    { field: 'salary', op: '>=', value: '50000000' }
  ]
});

// Xóa tất cả điều kiện
qb.clear();

// Undo/Redo
qb.undo();
qb.redo();

// Hủy
qb.destroy();
```

---

## 🔔 Toast

Thông báo popup với các loại success, error, warning, info.

### Sử dụng cơ bản

```javascript
const { Toast } = ApexGridV2;

// Success
Toast.success('Lưu thành công!');

// Error
Toast.error('Có lỗi xảy ra!');

// Warning
Toast.warning('Cảnh báo!', { duration: 5000 });

// Info
Toast.info('Thông tin mới');
```

### Tùy chọn

```javascript
Toast.show({
  message: 'File đã được tải lên',
  type: 'success',           // success, error, warning, info
  duration: 3000,            // ms, 0 = không tự đóng
  icon: '✓',                 // Icon tùy chỉnh
  html: false,               // true → message là HTML (chỉ nội dung tin cậy)
  
  // Action button
  action: {
    label: 'Xem',
    onClick: () => {
      console.log('Clicked!');
    }
  }
});
```

> `message` được escape mặc định nên an toàn khi chứa dữ liệu từ server/người dùng. Cần định dạng HTML (vd `<b>`) thì truyền `html: true` — chỉ với nội dung bạn kiểm soát. `ConfirmDialog.show` có option `html` tương tự cho `title`/`message`.

### Methods

```javascript
// Đóng toast theo ID
const { id } = Toast.success('Message');
Toast.dismiss(id);

// Đóng tất cả
Toast.dismissAll();
```

---

## 💬 ConfirmDialog

Hộp thoại xác nhận.

### Sử dụng cơ bản

```javascript
const { ConfirmDialog } = ApexGridV2;

// Confirm đơn giản
const ok = await ConfirmDialog.confirm('Bạn có chắc muốn xóa?', 'Xác nhận xóa');
if (ok) {
  // Thực hiện xóa
}

// Danger dialog (nút đỏ)
const confirmed = await ConfirmDialog.danger('Xóa vĩnh viễn dữ liệu này?', 'Cảnh báo');
if (confirmed) {
  // Xóa
}
```

### Tùy chọn đầy đủ

```javascript
const result = await ConfirmDialog.show({
  title: 'Xác nhận',
  message: 'Bạn có muốn lưu các thay đổi chưa được lưu không?',
  okText: 'Lưu',
  cancelText: 'Không lưu',
  type: 'warning',    // warning, danger, info
  width: 400,
  html: false         // true → title/message là HTML (chỉ nội dung tin cậy)
});

console.log(result);  // true hoặc false
```

---

## 📊 ProgressBar

Thanh tiến trình.

### Khởi tạo

```javascript
const { ProgressBar } = ApexGridV2;

const progress = new ProgressBar('#progressContainer', {
  value: 0,
  min: 0,
  max: 100,
  height: 8,
  color: '#2563eb',
  showLabel: true,
  animated: true
});
```

### Methods

```javascript
// Thiết lập giá trị
progress.setValue(50);

// Tăng/giảm
progress.increment(10);
progress.increment(-5);

// Hoàn thành
progress.complete();

// Reset
progress.reset();

// Lấy giá trị hiện tại
const value = progress.getValue();
```

---

## 🖱 ContextMenu

Menu chuột phải.

### Khởi tạo

```javascript
const { ContextMenu } = ApexGridV2;

const menu = new ContextMenu({
  width: 200,
  items: [
    {
      icon: '✏',
      text: 'Chỉnh sửa',
      shortcut: 'E',
      action: (ctx) => {
        console.log('Edit:', ctx);
      }
    },
    {
      icon: '📋',
      text: 'Sao chép',
      shortcut: 'Ctrl+C',
      action: (ctx) => {
        console.log('Copy:', ctx);
      }
    },
    'divider',  // Đường phân cách
    {
      icon: '🔗',
      text: 'Chia sẻ',
      children: [  // Submenu
        { icon: '📧', text: 'Qua Email', action: () => {} },
        { icon: '💬', text: 'Qua Slack', action: () => {} }
      ]
    },
    'divider',
    {
      icon: '🗑',
      text: 'Xóa',
      destructive: true,  // Màu đỏ
      shortcut: 'Del',
      action: async (ctx) => {
        const ok = await ConfirmDialog.danger('Xóa mục này?');
        if (ok) console.log('Deleted:', ctx);
      }
    }
  ],
  onShown: ({ x, y, context }) => {
    console.log('Menu shown at', x, y);
  }
});
```

### Hiển thị menu

```javascript
// Hiển thị tại vị trí chuột
document.getElementById('target').addEventListener('contextmenu', (e) => {
  e.preventDefault();
  menu.show(e.clientX, e.clientY, { id: 1, name: 'Item' });
});

// Ẩn menu
menu.hide();

// Cập nhật items
menu.setItems([...newItems]);
```

### Bind to Grid

```javascript
// Tự động bind context menu vào grid rows
ContextMenu.bindToGrid(grid, (rowData) => [
  { icon: '✏', text: 'Sửa', action: () => editRow(rowData) },
  { icon: '🗑', text: 'Xóa', destructive: true, action: () => deleteRow(rowData) }
]);
```

---

## 📊 ExcelExporter

Xuất file Excel .xlsx thực sự.

### Export từ Grid

```javascript
const { ExcelExporter } = ApexGridV2;

// Export đơn giản
await ExcelExporter.exportGrid(grid, {
  filename: 'data.xlsx'
});
```

### Export tùy chỉnh

```javascript
await ExcelExporter.export({
  filename: 'report.xlsx',
  sheets: [{
    name: 'Nhân viên',
    freezeRows: 1,      // Đóng băng hàng header
    freezeCols: 0,
    columns: [
      { header: 'ID', field: 'id', dataType: 'number', width: 8 },
      { header: 'Họ tên', field: 'name', dataType: 'string', width: 24 },
      { header: 'Lương', field: 'salary', dataType: 'currency', width: 18 },
      { header: 'Ngày vào', field: 'hireDate', dataType: 'date', width: 14 }
    ],
    rows: data
  }]
});
```

### Multi-sheet

```javascript
await ExcelExporter.export({
  filename: 'report.xlsx',
  sheets: [
    {
      name: 'Sheet 1',
      columns: [...],
      rows: data1
    },
    {
      name: 'Sheet 2',
      columns: [...],
      rows: data2
    }
  ]
});
```

---

## 🤖 AIParser & AISearchBar

Chuyển câu lệnh ngôn ngữ tự nhiên thành `FilterGroup` (`{ logic, rules }`) — cùng định dạng với `QueryBuilder` — bằng **model AI do bạn cấu hình**.

AIParser **không** tự đoán câu bằng từ khoá: thư viện không biết nghiệp vụ của bạn, mọi bộ luật cứng đều sai ở đâu đó. AIParser chỉ là lớp tích hợp:

1. dựng prompt từ danh sách cột (`fields`) — thay được bằng `systemPrompt`
2. gửi request tới backend của bạn (`apiUrl`) hoặc qua hàm `transport` tuỳ ý
3. kiểm tra kết quả model trả về theo `fields`: bỏ cột / toán tử không tồn tại, ép kiểu giá trị (số, boolean, mảng cho `between`/`anyof`) trước khi đưa cho grid

### AIParser

```javascript
const { AIParser } = ApexGridV2;

const parser = new AIParser({
  fields: [
    { field: 'name',   label: 'Họ tên', dataType: 'string' },
    { field: 'salary', label: 'Lương',  dataType: 'currency' },
    { field: 'level',  label: 'Cấp độ', dataType: 'enum', values: ['junior', 'senior'] },
    { field: 'dept',   label: 'Phòng ban', dataType: 'number',
      description: '1=Kỹ thuật, 2=Kinh doanh, 3=HR' },   // gợi ý thêm cho model
  ],
  apiUrl: '/api/ai-filter',                   // endpoint backend của bạn
  headers: { 'X-CSRF-TOKEN': csrfToken },      // tuỳ chọn
});

const filter = await parser.parse('lương trên 30 triệu và phòng kỹ thuật');
// → { logic: 'and', rules: [{ field: 'salary', op: '>', value: 30000000 },
//                           { field: 'dept', op: '=', value: 1 }] }
grid.applyFilter(filter);   // hoặc queryBuilder.setValue(filter)
```

| Option | Mô tả |
|--------|-------|
| `fields` | `[{ field, label, dataType, values?, description? }]` — mô tả cột cho model và để kiểm tra kết quả |
| `apiUrl` | Endpoint backend. AIParser gửi `POST` body `{ model, max_tokens, system, messages }` |
| `headers` | Header thêm cho request tới `apiUrl` |
| `transport` | `async (request) => response` — tự gửi request thay cho `apiUrl` (axios, SignalR, SDK nội bộ...) |
| `model` | Tên model gửi kèm cho backend (mặc định `'claude-opus-5-5'`; backend có thể bỏ qua) |
| `maxTokens` | Mặc định `1024` |
| `systemPrompt` | `string` hoặc `(fields) => string` — thay prompt mặc định (thêm thuật ngữ, ví dụ theo nghiệp vụ) |
| `fallback` | `async (prompt, error) => FilterGroup` — dùng khi gọi model lỗi. Không khai báo → `parse()` ném lỗi |

Response chấp nhận: nguyên `Message` của Claude (`{ content: [...] }`), `{ text: '...' }`, chuỗi JSON (kể cả bọc ` ```json `), hoặc chính `FilterGroup`.

Methods: `parse(prompt)`, `buildRequest(prompt)` (xem request sẽ gửi — tiện debug), `getSystemPrompt()`, `validate(filterGroup)`, `isConfigured()`. Kết quả `parse()` có thuộc tính `dropped` (không enumerable) liệt kê các rule model trả về nhưng bị bỏ.

#### Backend mẫu (Node.js + `@anthropic-ai/sdk`)

Trình duyệt **không** gọi thẳng API của nhà cung cấp AI (phải nhúng API key vào frontend → lộ key). Backend giữ key (đọc từ biến môi trường `ANTHROPIC_API_KEY`) và chuyển tiếp:

```javascript
import express from 'express';
import Anthropic from '@anthropic-ai/sdk';

const app = express();
const client = new Anthropic();               // đọc ANTHROPIC_API_KEY
app.use(express.json());

app.post('/api/ai-filter', async (req, res) => {
  const { system, messages } = req.body;
  // Chỉ nhận câu lệnh của người dùng — model và giới hạn token do server quyết định
  const prompt = String(messages?.[0]?.content ?? '').slice(0, 500);
  try {
    const msg = await client.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 1024,
      output_config: { effort: 'low' },        // tác vụ chuyển câu lệnh → JSON đơn giản
      system: String(system ?? ''),
      messages: [{ role: 'user', content: prompt }],
    });
    if (msg.stop_reason === 'refusal') return res.status(422).json({ error: 'refused' });
    const text = msg.content.find(b => b.type === 'text')?.text ?? '';
    res.json({ text });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return res.status(429).json({ error: 'rate_limited' });
    if (err instanceof Anthropic.APIError) return res.status(502).json({ error: `upstream ${err.status}` });
    res.status(500).json({ error: 'internal' });
  }
});
```

> Backend nên xác thực người dùng và giới hạn tần suất gọi. Nếu không muốn tin `system` từ client, dựng system prompt ngay trên server.

### AISearchBar

```javascript
const { AISearchBar } = ApexGridV2;

new AISearchBar('#searchContainer', {
  parser,                                    // AIParser ở trên
  placeholder: '🤖 Tìm kiếm tự nhiên...',
  onFilter: filter => grid.applyFilter(filter),
});
```

Không truyền `parser` thì có thể truyền thẳng các option của AIParser (`fields`, `apiUrl`, `transport`...). Lỗi (chưa cấu hình, backend lỗi, model trả sai) hiển thị ngay dưới ô tìm kiếm.

### grid.applyFilter

```javascript
grid.applyFilter({ logic: 'or', rules: [
  { field: 'salary', op: 'between', value: [20e6, 30e6] },
  { logic: 'and', rules: [{ field: 'active', op: '=', value: false }] },
] });
grid.getFilter();            // FilterGroup đang áp dụng
grid.clearAdvancedFilter();  // hoặc bấm × trên chip "Bộ lọc"
```

Kết hợp (AND) với ô lọc, tìm kiếm và filter popup. Với `remoteOperations: true`, FilterGroup được gửi lên server trong tham số `filter` dưới dạng một nhóm lồng `{ logic, rules }`.

---

## 📈 Charts

### Sparkline

```javascript
const { Sparkline } = ApexGridV2;

// Line chart
new Sparkline('#sparkline', {
  data: [10, 25, 15, 30, 20, 35, 25],
  type: 'line',      // line, area, bar
  width: 120,
  height: 36,
  color: '#2563eb',
  lineWidth: 2,
  showDots: true,
  animate: true
});

// Sử dụng trong grid cellTemplate
columns: [{
  field: 'trend',
  caption: 'Xu hướng',
  cellTemplate: Sparkline.cellTemplate('trend', { type: 'area' })
}]
```

### DonutChart

```javascript
const { DonutChart } = ApexGridV2;

new DonutChart('#donut', {
  data: [
    { label: 'Engineering', value: 45 },
    { label: 'Product', value: 25 },
    { label: 'Design', value: 20 },
    { label: 'QA', value: 10 }
  ],
  size: 140,
  thickness: 28,
  showLegend: true,
  centerText: '100',
  centerSub: 'nhân viên',
  animate: true
});
```

### MiniBarChart

```javascript
const { MiniBarChart } = ApexGridV2;

new MiniBarChart('#barChart', {
  data: [
    { label: 'Tháng 1', values: [100, 150] },
    { label: 'Tháng 2', values: [120, 180] },
    { label: 'Tháng 3', values: [90, 200] }
  ],
  colors: ['#2563eb', '#7c3aed'],
  width: 260,
  height: 140,
  showLabels: true,
  showValues: true
});
```

### ChartPanel

```javascript
const { ChartPanel } = ApexGridV2;

new ChartPanel('#panel', {
  title: 'Dashboard',
  metrics: [
    { label: 'Doanh thu', value: '1.2B', change: 12.5, color: '#16a34a', sparkData: [...] },
    { label: 'Người dùng', value: '45,678', change: -3.2, color: '#2563eb', sparkData: [...] }
  ],
  charts: [
    { type: 'donut', title: 'Phân bố', data: [...] },
    { type: 'bar', title: 'Xu hướng', data: [...] }
  ]
});
```

---

## 📋 ColumnChooser

Dialog cho phép người dùng chọn cột hiển thị.

```javascript
const { ColumnChooser } = ApexGridV2;

// Tạo instance
const chooser = new ColumnChooser(grid, {
  title: 'Chọn cột hiển thị',
  onApply: (visibleFields) => {
    console.log('Visible fields:', visibleFields);
  }
});

// Mở dialog
chooser.open();

// Đóng
chooser.close();

// Attach button to grid toolbar
ColumnChooser.attachToGrid(grid, '⊞ Cột');
```

---

## 📂 MasterDetail

Mở rộng row để hiển thị chi tiết.

```javascript
const { MasterDetail } = ApexGridV2;

const masterDetail = new MasterDetail(grid, {
  // Render nội dung chi tiết
  detailTemplate: (row, element) => {
    element.innerHTML = `
      <div class="detail-content">
        <h4>Chi tiết: ${row.name}</h4>
        <p>Lương: ${row.salary}</p>
      </div>
    `;
  },
  
  detailHeight: 'auto',        // 'auto' hoặc số px
  expandIcon: '▶',
  collapseIcon: '▼',
  expandOnRowClick: false,     // Click row để mở
  singleExpand: true,           // Chỉ mở 1 row cùng lúc
  animDuration: 220,
  
  onExpand: (row) => console.log('Expanded:', row),
  onCollapse: (row) => console.log('Collapsed:', row)
});

// Methods
masterDetail.expand(key);
masterDetail.collapse(key);
masterDetail.toggle(key);
masterDetail.expandAll();
masterDetail.collapseAll();
masterDetail.isExpanded(key);
masterDetail.getExpandedKeys();
```

---

## ✏️ Editors

### TextBox

```javascript
const { TextBox } = ApexGridV2;

const textBox = new TextBox('#textBox', {
  value: '',
  label: 'Họ tên',
  placeholder: 'Nhập họ tên...',
  mode: 'text',           // text, password, email, tel, search
  mask: '0000 000 000',   // Mask pattern
  maxLength: 100,
  clearButton: true,
  showPasswordToggle: true,  // Cho mode: password
  prefix: '👤',
  suffix: '@company.com',
  debounce: 300,
  validationRules: [
    { type: 'required' },
    { type: 'minLength', min: 3 }
  ],
  onValueChanged: ({ value }) => {
    console.log('Value:', value);
  }
});

// Methods
textBox.getValue();
textBox.setValue('New value');
textBox.validate();
textBox.reset();
textBox.focus();
textBox.setDisabled(true);
```

### NumberBox

```javascript
const { NumberBox } = ApexGridV2;

const numberBox = new NumberBox('#numberBox', {
  value: 0,
  label: 'Số lượng',
  placeholder: '0',
  min: 0,
  max: 100,
  step: 1,
  showSpinButtons: true,
  format: {
    currency: 'VND',
    decimals: 0
  },
  onValueChanged: ({ value }) => {
    console.log('Value:', value);
  }
});

// Methods
numberBox.getValue();
numberBox.setValue(50);
numberBox.increment(10);
numberBox.reset();
```

### ComboBox

```javascript
const { ComboBox } = ApexGridV2;

const comboBox = new ComboBox('#comboBox', {
  value: null,
  label: 'Phòng ban',
  placeholder: 'Chọn phòng ban...',
  dataSource: [
    { id: 1, name: 'Engineering' },
    { id: 2, name: 'Product' }
  ],
  valueExpr: 'id',
  displayExpr: 'name',
  searchEnabled: true,
  searchTimeout: 300,
  minSearchLength: 0,
  showClearButton: true,
  maxHeight: 260,
  itemTemplate: (item) => `${item.name}`,
  onValueChanged: ({ value }) => {
    console.log('Selected:', value);
  }
});

// Methods
comboBox.getValue();
comboBox.setValue(1);
comboBox.setDataSource(newData);
comboBox.setDisabled(true);
```

---

## 🛠 Build & Development

### Build từ source

```bash
# Build một lần
node build.js

# Watch mode - tự động build khi file thay đổi
node build.js --watch
```

### Chạy test

```bash
npm install                       # cài vitest + Playwright (1 lần)
npm test                          # unit test: tests/*.test.js (vitest + jsdom)

npx playwright install chromium   # tải trình duyệt cho test UI (1 lần)
npm run test:ui                   # test UI: e2e/*.e2e.js trên mọi kích thước màn hình
npx playwright test --project=mobile-390   # chỉ 1 kích thước
npm run test:ui:report            # mở báo cáo HTML (kèm ảnh chụp từng màn hình)
```

**Kiểm tra từng tính năng** (`e2e/features/`, project `features`, chạy trên Chromium thật, màn hình desktop): `npx playwright test --project=features`

| File | Phạm vi |
|---|---|
| `editors.e2e.js` | TextBox, NumberBox, ComboBox (đơn/nhiều), AutoComplete, TagBox, DateBox, CheckBox, Switch, MultiSwitch, RadioGroup, TextArea, RangeSlider, DropDownBox, Lookup |
| `form-validation.e2e.js` | ApexForm (validate, tóm tắt lỗi, cascade, setData/reset), ValidationSummary, ValidationEngine |
| `grid-advanced.e2e.js` | Định dạng ô, thêm/xoá/chọn nhiều, lọc cột, sort nhiều cột, xuất CSV/Excel, nhập clipboard, cột cố định, đổi độ rộng cột, lưu trạng thái, ColumnChooser, MasterDetail, TreeList, ContextMenu trên grid, CustomStore, remote API |
| `ui-components.e2e.js` | ApexPopup, ApexTabPanel, ScrollView, VirtualScroll, Toast, ConfirmDialog, ProgressBar, Badge, Tooltip, ContextMenu, QueryBuilder, AISearchBar/AIParser, ExcelExporter, StateManager |
| `charts-gauges-map.e2e.js` | Sparkline, DonutChart, MiniBarChart, ChartPanel, Circular/Linear/BarGauge, ApexChart (Chart.js), ApexMap (Leaflet) |

Chart.js và Leaflet được cài qua npm (devDependencies) và phục vụ từ `node_modules`, nên test không cần mạng. `tests/coverage.test.js` báo lỗi nếu có export nào trong `index.js` chưa được test nhắc tới.

Kích thước màn hình được test khai báo trong `SCREENS` của `playwright.config.js`: `desktop-1920`, `laptop-1366`, `tablet-768`, `mobile-390`, `mobile-360`. Test UI chạy trên trang `e2e/fixtures/grid.html` (bố cục, phân trang, tìm kiếm, sort, sửa dòng, popup lọc, dialog, virtual scroll) và smoke test hai trang demo.

#### Chạy CI ở máy local

```bash
npm run ci                                        # unit test + kiểm tra bundle + UI trên 5 kích thước màn hình
npm run ci -- --screens=mobile-390,desktop-1920   # chỉ vài kích thước
npm run ci -- --skip-ui                           # chỉ unit test + kiểm tra bundle
npm run ci -- --skip-features                     # bỏ bước kiểm tra tính năng
```

`scripts/ci.cjs` chạy đúng các bước của workflow GitHub Actions, theo thứ tự:
1. **Unit tests** (vitest).
2. **Kiểm tra bundle:** `apexgrid-v2.bundle.js` phải khớp mã nguồn; nếu quên build lại thì bước này báo lỗi.
3. **Kiểm tra từng tính năng** của thư viện (`e2e/features/`).
4. **Test UI** cho từng kích thước màn hình.

Cuối cùng in bảng kết quả và thoát với mã ≠ 0 nếu có bước lỗi.

#### GitHub Actions

`.github/workflows/ui-tests.yml` hiện **chỉ chạy khi bấm tay** (tab Actions → *Tests* → *Run workflow*), không tự chạy khi push hay mở pull request. Muốn bật lại, thêm `push` / `pull_request` vào mục `on:` (hướng dẫn có trong comment đầu file). Workflow có các job:
- **Unit tests + bundle:** chạy `npm test` và kiểm tra bundle khớp mã nguồn.
- **UI · <màn hình>:** mỗi kích thước màn hình một job song song. Báo cáo và ảnh chụp lưu ở mục Artifacts (`ui-report-<màn hình>`).

### Cấu trúc thư mục

```
ApexLibrary/                  (root repo)
├── apexgrid-v2.bundle.js     bundle build sẵn (node build.js)
├── build.js                  script đóng gói
├── build-apexgrid.cmd        build + copy sang ..\1. WebACS\wwwroot\lib\apex
├── index.js                  danh sách export public (nguồn cho bundle)
├── package.json              npm test (vitest)
├── index.html                trang chủ GitHub Pages (grid chạy thử + code nhúng)
├── demo.html, apexgrid-demo.html
├── core/                     DataSource, CustomStore, TypeSystem, StateManager, ValidationEngine
├── ui/                       ApexGrid (+ .rendering/.events/.editing/.selection/.importExport/.modes),
│                             TreeList, ApexForm, QueryBuilder, AIParser, ExcelExporter, ...
├── editors/                  TextBox, NumberBox, ComboBox, DateBox, ...
├── css/                      theme.css, form.css
├── README.md
├── docs/                     hướng dẫn sử dụng, hướng dẫn chuyển từ DevExpress, examples/
├── tests/                    unit test — vitest (+ jsdom)
├── e2e/                      test UI đa màn hình — Playwright (fixtures/, server.cjs)
├── playwright.config.js      danh sách kích thước màn hình (SCREENS)
├── scripts/ci.cjs            npm run ci — chạy CI ở máy local
├── scripts/build-site.cjs    gom file publish GitHub Pages vào _site/
└── .github/workflows/        pages.yml: build + deploy Pages mỗi lần push main; ui-tests.yml: test (bấm tay)
```

> `build-apexgrid.cmd` copy sang `..\1. WebACS\wwwroot\lib\apex` tính từ thư mục chứa script — đặt repo này cạnh thư mục `1. WebACS`.

---

## 📝 License

MIT License — Tự do sử dụng cho mục đích thương mại và cá nhân.