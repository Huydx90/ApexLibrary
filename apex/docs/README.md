# ApexGrid v2.0

**Enterprise DataGrid Library** — Vanilla JavaScript, Zero Dependency

Một thư viện DataGrid chuyên nghiệp lấy cảm hứng từ DevExpress, hỗ trợ virtual scroll, filter popup, lookup API, QueryBuilder, ApexForm, state persistence và dark mode.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Version](https://img.shields.io/badge/version-2.0.0-green.svg)
![Size](https://img.shields.io/badge/size-220KB-informational.svg)

---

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
| `height` | string | `null` | Chiều cao grid |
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
| `editMode` | string | `'row'` | Chế độ sửa: row, cell, batch |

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
    cssClass: 'salary-cell'
  }
]
```

### Methods

```javascript
// Làm mới dữ liệu
grid.refresh();

// Lấy dữ liệu
const allData = grid.getData();
const row = grid._findRow(1);  // Tìm row theo key

// Gán dữ liệu mới
grid.setData(newDataArray);

// Xóa filters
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
  
  // Action button
  action: {
    label: 'Xem',
    onClick: () => {
      console.log('Clicked!');
    }
  }
});
```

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
  width: 400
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

Tìm kiếm bằng ngôn ngữ tự nhiên.

### AIParser

```javascript
const { AIParser } = ApexGridV2;

const parser = new AIParser({
  fields: [
    { field: 'name', label: 'họ tên', dataType: 'string' },
    { field: 'salary', label: 'lương', dataType: 'currency' },
    { field: 'level', label: 'cấp độ', dataType: 'string' }
  ],
  useAPI: false  // true để dùng Claude API
});

// Parse câu lệnh
const filter = await parser.parse('lương trên 30 triệu và senior');
// Result: { logic: 'and', rules: [{ field: 'salary', op: '>=', value: 30000000 }, ...] }
```

### AISearchBar

```javascript
const { AISearchBar, AIParser } = ApexGridV2;

const parser = new AIParser({ fields: [...] });

const searchBar = new AISearchBar('#searchContainer', {
  parser: parser,
  placeholder: '🤖 Tìm kiếm tự nhiên... (VD: "lương > 30tr")',
  onFilter: (filter) => {
    // Apply filter to grid
    grid.applyFilter(filter);
  }
});
```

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
npm install   # cài vitest (chỉ cần 1 lần)
npm test      # chạy tests/*.test.js
```

### Cấu trúc thư mục

```
apex-library/
├── apexgrid-v2.bundle.js
├── build.js
├── demo.html
├── README.md
├── core/
│   ├── DataSource.js
│   ├── StateManager.js
│   ├── TypeSystem.js
│   └── ValidationEngine.js
├── ui/
│   ├── ApexGrid.js
│   ├── ApexForm.js
│   └── ...
├── editors/
│   └── Editors.js
└── css/
    ├── theme.css
    └── form.css
```

---

## 📝 License

MIT License — Tự do sử dụng cho mục đích thương mại và cá nhân.