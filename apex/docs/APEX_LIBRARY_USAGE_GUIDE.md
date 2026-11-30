# 📘 Apex Library v2.0 - Usage Guide

## 📖 Giới thiệu

**Apex Library** là một thư viện JavaScript nhẹ, hiện đại để xây dựng các thành phần UI dạng grid (bảng dữ liệu) và form (biểu mẫu nhập liệu). Được thiết kế để thay thế DevExpress DevExtreme Grid với API tương tự nhưng nhẹ hơn và dễ sử dụng hơn.

---

## 📦 Cài đặt

### Cách 1: Sử dụng bundle file (khuyến nghị)

```html
<!-- Trong file _Layout.cshtml hoặc HTML chính -->
<link rel="stylesheet" href="~/wwwroot/lib/apex/apexgrid-v2.bundle.css">
<script src="~/wwwroot/lib/apex/apexgrid-v2.bundle.js"></script>
```

### Cách 2: Sử dụng ES Modules

```javascript
import { ApexGrid } from './apex-library/ui/ApexGrid.js';
import { ApexForm } from './apex-library/ui/ApexForm.js';
```

---

## 🎯 ApexGrid - Data Grid Component

### 🔹 Khởi tạo cơ bản

```javascript
var grid = new ApexGrid("#gridContainer", {
    dataSource: data,           // Mảng dữ liệu hoặc URL API
    keyField: 'id',             // Trường khóa chính
    height: "600px",            // Chiều cao grid
    
    // Các tính năng
    allowSorting: true,         // Sắp xếp cột
    allowFiltering: true,       // Lọc dữ liệu
    allowSearch: true,          // Tìm kiếm toàn cục
    allowExport: true,          // Xuất CSV
    allowEditing: true,         // Chỉnh sửa
    allowAdding: true,          // Thêm mới
    allowDeleting: true,        // Xóa
    allowSelection: true,       // Chọn dòng (checkbox)
    
    // Pagination
    pageSize: 20,
    pageSizeOptions: [10, 20, 50, 100],
    
    // Định nghĩa cột
    columns: [
        { field: "id", caption: "ID", visible: false },
        { field: "name", caption: "Tên", width: 200 },
        { field: "email", caption: "Email", width: 250 },
        { field: "created", caption: "Ngày tạo", dataType: "datetime" }
    ],
    
    // Event handlers
    onRowSaved: (row, action) => {
        // action = 'create' | 'update'
        saveToServer(row);
    },
    onRowDeleted: (row) => {
        deleteFromServer(row);
    },
    onSelectionChanged: (selectedRows) => {
        console.log(selectedRows.length + " rows selected");
    }
});
```

### 🔹 Các phương thức quan trọng

```javascript
// Set data
grid.setData(dataArray);

// Get selected rows
var selected = grid.getSelectedRows();

// Refresh grid
grid.refresh();

// Export CSV
grid.exportCSV("filename.csv");

// Set filter
grid.setFilter("search term");

// Clear filter
grid.clearFilter();

// Select row by key
grid.selectRow(key);

// Delete row by key
grid.deleteRow(key);
```

### 🔹 Column định nghĩa chi tiết

```javascript
columns: [
    // Text column
    { 
        field: "name", 
        caption: "Tên", 
        width: 200,
        allowSort: true,
        allowFilter: true,
        allowEdit: true
    },
    
    // Number column
    { 
        field: "quantity", 
        caption: "Số lượng", 
        dataType: "number",
        align: "right"
    },
    
    // Date column
    { 
        field: "created", 
        caption: "Ngày tạo", 
        dataType: "datetime",
        format: "dd/MM/yyyy HH:mm"
    },
    
    // Boolean column (checkbox)
    { 
        field: "active", 
        caption: "Hoạt động", 
        dataType: "boolean",
        editorType: "checkbox"
    },
    
    // Lookup column (dropdown)
    { 
        field: "categoryId", 
        caption: "Danh mục",
        lookup: {
            dataSource: categories,  // [{id:1, name:"ABC"}, ...]
            valueExpr: "id",
            displayExpr: "name",
            allowClear: true,
            placeholder: "— Chọn —"
        }
    },
    
    // Custom cell template
    { 
        field: "actions", 
        caption: "Thao tác",
        cellTemplate: (value, row) => {
            return `<button onclick="editRow(${row.id})">Sửa</button>
                    <button onclick="deleteRow(${row.id})">Xóa</button>`;
        }
    },
    
    // Currency column
    { 
        field: "price", 
        caption: "Giá", 
        dataType: "currency",
        currency: "VND",
        format: "#,##0 ₫"
    }
]
```

### 🔹 Ví dụ ASP.NET Core MVC

```cshtml
@model IEnumerable<MyApp.Models.Product>

<div id="productGrid"></div>

@section Scripts {
    <script>
        var data = @Html.Raw(Newtonsoft.Json.JsonConvert.SerializeObject(Model));
        
        var grid = new ApexGrid("#productGrid", {
            dataSource: data,
            keyField: 'Id',
            height: "600px",
            allowSorting: true,
            allowFiltering: true,
            allowSearch: true,
            allowEditing: true,
            allowAdding: true,
            allowDeleting: true,
            pageSize: 20,
            columns: [
                { field: "Id", caption: "ID", visible: false },
                { field: "Name", caption: "Tên sản phẩm", width: 250 },
                { field: "Price", caption: "Giá", dataType: "currency", width: 150 },
                { field: "Stock", caption: "Tồn kho", dataType: "number", width: 100 },
                { field: "Active", caption: "Hoạt động", dataType: "boolean", width: 100 }
            ],
            onRowSaved: function(row, action) {
                if (action === 'create') {
                    $.post('/Products/Create', row);
                } else {
                    $.post('/Products/Update', row);
                }
            },
            onRowDeleted: function(row) {
                $.post('/Products/Delete', { id: row.Id });
            }
        });
    </script>
}
```

---

## 📝 ApexForm - Form Component

### 🔹 Khởi tạo cơ bản

```javascript
var form = new ApexForm("#formContainer", {
    colCount: 2,              // Số cột layout
    labelMode: 'top',         // 'top' | 'left' | 'floating'
    formData: {               // Dữ liệu mặc định
        name: "Nguyễn Văn A",
        email: "a@example.com"
    },
    items: [
        {
            dataField: "name",
            label: "Họ tên",
            editorType: "TextBox",
            editorOptions: {
                placeholder: "Nhập họ tên..."
            }
        },
        {
            dataField: "email",
            label: "Email",
            editorType: "TextBox",
            editorOptions: {
                placeholder: "Nhập email..."
            }
        }
    ]
});
```

### 🔹 Các editor types

```javascript
items: [
    // Text input
    {
        dataField: "name",
        label: "Họ tên",
        editorType: "TextBox",
        editorOptions: {
            placeholder: "Nhập họ tên..."
        }
    },
    
    // Number input
    {
        dataField: "age",
        label: "Tuổi",
        editorType: "NumberBox",
        editorOptions: {
            min: 0,
            max: 100
        }
    },
    
    // Date picker
    {
        dataField: "birthDate",
        label: "Ngày sinh",
        editorType: "date",  // hoặc "DateBox"
        editorOptions: {
            value: new Date()
        }
    },
    
    // DateTime picker
    {
        dataField: "startTime",
        label: "Thời gian bắt đầu",
        editorType: "datetime"
    },
    
    // Time picker
    {
        dataField: "timeOnly",
        label: "Giờ",
        editorType: "time"
    },
    
    // Checkbox
    {
        dataField: "active",
        label: "Hoạt động",
        editorType: "CheckBox",
        editorOptions: {
            text: "Kích hoạt"
        }
    },
    
    // Switch
    {
        dataField: "enabled",
        label: "Bật/Tắt",
        editorType: "Switch",
        editorOptions: {
            onText: "BẬT",
            offText: "TẮT"
        }
    },
    
    // TextArea
    {
        dataField: "description",
        label: "Mô tả",
        editorType: "TextArea",
        editorOptions: {
            rows: 4,
            maxLength: 500,
            showCounter: true
        }
    },
    
    // ComboBox
    {
        dataField: "categoryId",
        label: "Danh mục",
        editorType: "ComboBox",
        editorOptions: {
            dataSource: categories,
            valueExpr: "id",
            displayExpr: "name",
            searchEnabled: true,
            placeholder: "— Chọn danh mục —"
        }
    },
    
    // Lookup (dropdown với tìm kiếm)
    {
        dataField: "departmentId",
        label: "Phòng ban",
        editorType: "lookup",
        editorOptions: {
            dataSource: departments,
            valueExpr: "id",
            displayExpr: "name",
            searchEnabled: true
        }
    }
]
```

### 🔹 Validation

```javascript
items: [
    {
        dataField: "email",
        label: "Email",
        editorType: "TextBox",
        validationRules: [
            { type: "required", message: "Email là bắt buộc" },
            { type: "email", message: "Email không hợp lệ" }
        ]
    },
    {
        dataField: "phone",
        label: "Điện thoại",
        editorType: "TextBox",
        validationRules: [
            { type: "required", message: "Số điện thoại là bắt buộc" },
            { type: "pattern", pattern: /^[0-9]{10}$/, message: "Số điện thoại phải có 10 chữ số" }
        ]
    }
]

// Validate form
async function submitForm() {
    const result = await form.validate();
    if (!result.isValid) {
        console.log(result.errors);
        form.focusFirstInvalid();
        return;
    }
    
    const formData = form.getData();
    // Submit formData...
}
```

### 🔹 Các phương thức quan trọng

```javascript
// Get form data
var data = form.getData();

// Set form data
form.setData({ name: "New Name", email: "new@example.com" });

// Get editor by field
var editor = form.getEditor("name");
editor.setValue("New Value");

// Validate
var result = await form.validate();

// Reset form
form.reset();

// Set disabled
form.setDisabled(true);
```

### 🔹 Ví dụ ASP.NET Core MVC

```cshtml
@model MyApp.Models.User

<div id="userForm"></div>
<button onclick="saveUser()">Lưu</button>

@section Scripts {
    <script>
        var userData = @Html.Raw(Newtonsoft.Json.JsonConvert.SerializeObject(Model));
        
        var form = new ApexForm("#userForm", {
            colCount: 2,
            labelMode: 'top',
            formData: userData,
            items: [
                {
                    dataField: "userName",
                    label: "Tên đăng nhập",
                    editorType: "TextBox",
                    validationRules: [
                        { type: "required", message: "Tên đăng nhập là bắt buộc" }
                    ]
                },
                {
                    dataField: "email",
                    label: "Email",
                    editorType: "TextBox",
                    validationRules: [
                        { type: "required", message: "Email là bắt buộc" },
                        { type: "email", message: "Email không hợp lệ" }
                    ]
                },
                {
                    dataField: "fullName",
                    label: "Họ tên đầy đủ",
                    editorType: "TextBox",
                    colSpan: 2
                },
                {
                    dataField: "birthDate",
                    label: "Ngày sinh",
                    editorType: "date",
                    editorOptions: {
                        value: new Date(userData.birthDate)
                    }
                },
                {
                    dataField: "active",
                    label: "Trạng thái",
                    editorType: "CheckBox",
                    editorOptions: {
                        text: "Kích hoạt"
                    }
                },
                {
                    itemType: "button",
                    buttonType: "success",
                    text: "Lưu",
                    colSpan: 2,
                    onClick: function() {
                        saveUser();
                    }
                }
            ]
        });
        
        function saveUser() {
            form.validate().then(result => {
                if (result.isValid) {
                    var data = form.getData();
                    $.post('/Users/Save', data, function() {
                        alert('Lưu thành công!');
                    });
                }
            });
        }
    </script>
}
```

---

## 🎨 CSS Classes & Styling

### Grid CSS Classes

```css
.apx-grid-host          /* Grid container */
.apx-toolbar            /* Toolbar area */
.apx-btn                /* Button */
.apx-btn-add            /* Add button */
.apx-btn-ghost          /* Ghost button */
.apx-btn-danger         /* Danger button */
.apx-table-wrap         /* Table wrapper */
.apx-table              /* Main table */
.apx-thead              /* Table header */
.apx-tbody              /* Table body */
.apx-th                 /* Header cell */
.apx-td                 /* Data cell */
.apx-row                /* Data row */
.apx-row-alt           /* Alternate row */
.apx-row-editing       /* Editing row */
.apx-row-new           /* New row */
.apx-footer            /* Footer area */
.apx-pager             /* Pager buttons */
.apx-page-btn          /* Page button */
.apx-page-active       /* Active page */
.apx-filter-popup      /* Filter popup */
.apx-chip              /* Filter chip */
.apx-search-input      /* Search input */
.apx-loading-overlay   /* Loading overlay */
```

### Form CSS Classes

```css
.apx-form              /* Form container */
.apx-form-item         /* Form item */
.apx-form-label        /* Label */
.apx-form-editor-wrap  /* Editor wrapper */
.apx-input             /* Input field */
.apx-editor            /* Editor component */
.apx-form-summary      /* Validation summary */
.apx-editor-invalid    /* Invalid editor */
.apx-editor-valid      /* Valid editor */
```

---

## 🌐 Localization (i18n)

```javascript
var grid = new ApexGrid("#grid", {
    lang: {
        add: '+ Thêm mới',
        edit: 'Sửa',
        save: 'Lưu',
        cancel: 'Hủy',
        delete: 'Xóa',
        refresh: 'Làm mới',
        export: 'Xuất CSV',
        search: 'Tìm kiếm...',
        filterPlaceholder: 'Lọc...',
        noData: 'Không có dữ liệu',
        loading: 'Đang tải...',
        confirmDeleteTitle: 'Xác nhận xóa',
        confirmDeleteMsg: 'Bạn có chắc muốn xóa bản ghi này?',
        yes: 'Xóa',
        no: 'Hủy',
        rowsPerPage: 'Dòng/trang',
        showing: 'Hiển thị',
        to: '–',
        of: 'trong',
        rows: 'dòng',
        prev: '‹',
        next: '›',
        first: '«',
        last: '»',
        newRow: 'Bản ghi mới'
    }
});
```

---

## 📊 So sánh với DevExpress

| Feature | DevExpress | Apex Library v2.0 |
|---------|------------|-------------------|
| Bundle Size | ~2MB | ~236KB |
| License | Commercial | Free |
| API Style | Similar | Similar |
| Virtual Scroll | ✅ | ✅ (100k+ rows) |
| Inline Edit | ✅ | ✅ |
| Filter Popup | ✅ | ✅ (DevExpress-style) |
| Export | Multiple formats | CSV, Excel (.xlsx) |
| Themes | Many | Light/Dark |
| State Persistence | ✅ | ✅ (localStorage) |
| Lookup (Array/API) | ✅ | ✅ |
| QueryBuilder | ✅ | ✅ (AND/OR groups) |
| ApexForm | ✅ | ✅ (Cascade support) |
| ComboBox | ✅ | ✅ (Single/Multi with checkboxes) |
| AI Search | ❌ | ✅ (Vietnamese NLP) |
| Context Menu | ✅ | ✅ |
| Notifications | ✅ | ✅ (Toast/Confirm/Progress) |
| Charts | ✅ | ✅ (Sparkline/Donut/MiniBar) |

---

## 📋 ApexGrid API Methods

### Data Methods
| Method | Parameters | Returns | Description |
|--------|------------|---------|-------------|
| `getData()` | - | Array | Lấy tất cả dữ liệu hiện tại |
| `getRow(key)` | key: any | Object | Lấy dòng theo key |
| `setData(rows)` | rows: Array | void | Set dữ liệu mới |
| `reload()` | - | Promise | Reload dữ liệu từ dataSource |

### Selection Methods
| Method | Parameters | Returns | Description |
|--------|------------|---------|-------------|
| `getSelectedRows()` | - | Array | Lấy các dòng đã chọn |
| `selectRow(key)` | key: any | void | Chọn dòng theo key |
| `selectAll()` | - | void | Chọn tất cả dòng |
| `deselectRow(key)` | key: any | void | Bỏ chọn dòng theo key |
| `deselectAll()` | - | void | Bỏ chọn tất cả dòng |

### Filter Methods
| Method | Parameters | Returns | Description |
|--------|------------|---------|-------------|
| `setFilter(value)` | value: string | void | Set global search filter |
| `clearFilter()` | - | void | Xóa bộ lọc toàn cục |
| `clearFilters()` | - | void | Xóa tất cả bộ lọc (alias) |
| `setColumnFilter(field, value)` | field: string, value: any | void | Set filter cho cột |
| `clearColumnFilter(field)` | field: string | void | Xóa filter cột |

### Row Methods
| Method | Parameters | Returns | Description |
|--------|------------|---------|-------------|
| `addRow(data)` | data: Object | void | Thêm dòng mới |
| `updateRow(key, data)` | key: any, data: Object | void | Cập nhật dòng |
| `deleteRow(key)` | key: any | void | Xóa dòng theo key |
| `saveRow()` | - | void | Lưu dòng đang edit |
| `cancelRow()` | - | void | Hủy edit dòng |

### Navigation Methods
| Method | Parameters | Returns | Description |
|--------|------------|---------|-------------|
| `goToPage(page)` | page: number | void | Chuyển trang |
| `nextPage()` | - | void | Trang tiếp theo |
| `prevPage()` | - | void | Trang trước |
| `firstPage()` | - | void | Về trang đầu |
| `lastPage()` | - | void | Đến trang cuối |

### Export Methods
| Method | Parameters | Returns | Description |
|--------|------------|---------|-------------|
| `exportCSV(filename)` | filename: string | void | Xuất file CSV |
| `exportExcel(options)` | options: Object | Promise | Xuất file Excel (.xlsx) |

### UI Methods
| Method | Parameters | Returns | Description |
|--------|------------|---------|-------------|
| `showLoading()` | - | void | Hiển thị loading |
| `hideLoading()` | - | void | Ẩn loading |
| `refresh()` | - | void | Refresh grid |
| `resize()` | - | void | Resize grid |
| `scrollTo(key)` | key: any | void | Scroll đến dòng |
| `focus()` | - | void | Focus grid |

### State Methods
| Method | Parameters | Returns | Description |
|--------|------------|---------|-------------|
| `getState()` | - | Object | Lấy trạng thái hiện tại |
| `setState(state)` | state: Object | void | Set trạng thái |
| `saveState()` | - | void | Lưu state vào localStorage |
| `restoreState()` | - | void | Khôi phục state từ localStorage |
| `clearState()` | - | void | Xóa state khỏi localStorage |

### Column Methods
| Method | Parameters | Returns | Description |
|--------|------------|---------|-------------|
| `showColumn(field)` | field: string | void | Hiển thị cột |
| `hideColumn(field)` | field: string | void | Ẩn cột |
| `setColumnWidth(field, width)` | field: string, width: number | void | Set chiều rộng cột |
| `sortColumn(field, dir)` | field: string, dir: 'asc'\|'desc' | void | Sort cột |


---

## 🚀 Best Practices

### 1. Sử dụng stateStoreKey để lưu trạng thái

```javascript
var grid = new ApexGrid("#grid", {
    stateStoreKey: 'my_grid_state',  // Lưu vào localStorage
    // ...
});
```

### 2. Sử dụng lookup cho foreign keys

```javascript
{
    field: "categoryId",
    caption: "Danh mục",
    lookup: {
        dataSource: categories,
        valueExpr: "id",
        displayExpr: "name"
    }
}
```

### 3. Sử dụng cellTemplate cho custom rendering

```javascript
{
    field: "status",
    caption: "Trạng thái",
    cellTemplate: (value, row) => {
        const color = value === 'active' ? 'green' : 'red';
        return `<span style="color:${color}">${value}</span>`;
    }
}
```

### 4. Xử lý loading state

Từ bản cập nhật này, grid **tự động** hiện loading khi `onRowSaved` /
`onRowDeleted` / `onRowSelectedDeleted` được gọi (create, update, delete),
và **tự động tắt** khi Promise trả về từ callback đó settle — dù thành
công (`resolve`) hay lỗi (`reject`/`throw`). Bạn không cần gọi
`grid.showLoading()` / `grid.hideLoading()` thủ công nữa, chỉ cần trả về
Promise (dùng `async function`, hoặc return thẳng promise của
`fetch`/`axios`/`$.post`...):

```javascript
var grid = new ApexGrid("#grid", {
    onRowSaved: async (row, action) => {
        await api.save(row);       // loading tự tắt khi promise này xong,
        toast.success('Updated'); // dù ok hay lỗi (ném exception cũng được)
    },
    onRowDeleted: (row) => {
        // return promise để grid biết khi nào xong
        return fetch(`/api/rows/${row.id}`, { method: 'DELETE' });
    },
    onError: (err) => {
        // fires khi promise reject hoặc callback throw, ở mọi thao tác CRUD
        toast.error('Lỗi: ' + err.message);
    }
});
```

`grid.showLoading()` / `grid.hideLoading()` vẫn được giữ lại như một public
API cho các trường hợp tùy biến khác (vd: nút toolbar tự chế gọi API riêng),
nhưng không còn bắt buộc phải dùng trong `onRowSaved`/`onRowDeleted` nữa.

---

## 📞 Support

- **Documentation**: `/apex-library/docs.html`
- **Demo**: `/apex-library/demo.html`
- **ComboBox Demo**: `/apex-library/demo-combobox.html`
- **Source**: `/apex-library/ui/ApexGrid.js`, `/apex-library/ui/ApexForm.js`, `/apex-library/editors/Editors.js`

---

## 🎛️ ComboBox Editor

ComboBox là editor dropdown cho phép chọn giá trị từ danh sách với hỗ trợ tìm kiếm.

### 🔹 Khởi tạo cơ bản

```javascript
const { ComboBox } = ApexGridV2.Editors;

// Single Select - Chọn đơn
const combo = new ComboBox("#comboContainer", {
    dataSource: [
        { id: 1, name: 'Line A', category: 'SMT' },
        { id: 2, name: 'Line B', category: 'DIP' },
        { id: 3, name: 'Line C', category: 'Assembly' }
    ],
    valueExpr: 'id',        // Trường làm giá trị
    displayExpr: 'name',    // Trường hiển thị
    multiSelect: false,     // Single mode (mặc định)
    placeholder: 'Chọn line...',
    searchEnabled: true,
    showClearButton: true,
    maxHeight: 300,
    
    onValueChanged: (e) => {
        console.log('Selected:', e.value);  // Single value
    }
});
```

### 🔹 Multi Select - Chọn nhiều với Checkbox

```javascript
const multiCombo = new ComboBox("#multiCombo", {
    dataSource: lineData,   // Array of objects
    valueExpr: 'id',
    displayExpr: 'name',
    
    // Enable multi-select mode
    multiSelect: true,
    multiSelectOptions: {
        showSelectAll: true,      // Hiển thị "Chọn tất cả"
        showConfirm: true,        // Hiển thị button Confirm/Cancel
        maxTags: 5,               // Số tags tối đa hiển thị
        placeholder: 'Chọn nhiều...',
        confirmText: 'Áp dụng',
        cancelText: 'Hủy',
        selectAllText: 'Chọn tất cả'
    },
    
    searchEnabled: true,
    
    // Events
    onValueChanged: (e) => {
        console.log('Selected values:', e.values);  // Array of values
    },
    onSelectionChanged: (e) => {
        console.log('Selection changed:', {
            values: e.values,   // All selected values
            value: e.value,     // Current changed value
            added: e.added,     // true if added
            removed: e.removed  // true if removed
        });
    },
    onSelectAll: (e) => {
        console.log('Select all:', e.values);
    },
    onDeselectAll: () => {
        console.log('Deselect all');
    }
});
```

### 🔹 Các thuộc tính (Options)

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `dataSource` | Array/URL | `[]` | Dữ liệu nguồn (array object hoặc API URL) |
| `valueExpr` | String | `'id'` | Tên trường làm giá trị |
| `displayExpr` | String | `'name'` | Tên trường hiển thị |
| `multiSelect` | Boolean | `false` | Chế độ chọn nhiều |
| `multiSelectOptions` | Object | `{}` | Cấu hình multi-select |
| `searchEnabled` | Boolean | `true` | Bật tìm kiếm trong dropdown |
| `searchTimeout` | Number | `300` | Debounce time cho search (ms) |
| `placeholder` | String | `'Chọn...'` | Placeholder text |
| `noDataText` | String | `'Không có dữ liệu'` | Text khi không có data |
| `showClearButton` | Boolean | `true` | Hiển thị nút xóa |
| `maxHeight` | Number | `260` | Chiều cao tối đa dropdown |
| `disabled` | Boolean | `false` | Vô hiệu hóa combobox |
| `readOnly` | Boolean | `false` | Chỉ đọc |
| `value` | Any/Array | `null` | Giá trị ban đầu |

### 🔹 MultiSelectOptions

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `showSelectAll` | Boolean | `true` | Hiển thị checkbox "Chọn tất cả" |
| `showConfirm` | Boolean | `true` | Hiển thị button Confirm/Cancel |
| `maxTags` | Number | `5` | Số tags tối đa hiển thị |
| `placeholder` | String | `'Chọn nhiều...'` | Placeholder cho multi mode |
| `confirmText` | String | `'Áp dụng'` | Text cho button Confirm |
| `cancelText` | String | `'Hủy'` | Text cho button Cancel |
| `selectAllText` | String | `'Chọn tất cả'` | Text cho Select All checkbox |

### 🔹 Events

| Event | Parameters | Description |
|-------|------------|-------------|
| `onValueChanged` | `{ values, value, previousValue, component }` | Khi giá trị thay đổi (sau khi click Apply) |
| `onSelectionChanged` | `{ values, value, added, removed }` | Khi tick/untick checkbox |
| `onSelectAll` | `{ values }` | Khi chọn tất cả |
| `onDeselectAll` | `-` | Khi bỏ chọn tất cả |
| `onFocus` | `{ component }` | Khi focus |
| `onBlur` | `{ component }` | Khi blur |
| `onItemsLoaded` | `{ items }` | Khi load xong dữ liệu |
| `onDropdownOpening` | `{ component }` | Khi mở dropdown (custom) |
| `onDropdownClosed` | `{ component }` | Khi đóng dropdown (custom) |

### 🔹 Methods

```javascript
// Get value(s)
const value = combo.getValue();      // Single: returns single value
const values = combo.getValue();     // Multi: returns array

// Set value(s)
combo.setValue(1);                   // Single: set single value
combo.setValue([1, 2, 3]);          // Multi: set array of values

// Get items
const items = combo.getItems();      // Get all items

// Open/Close dropdown
combo.open();
combo.close();

// Enable/Disable
combo.setDisabled(true);
combo.setReadOnly(true);

// Focus/Blur
combo.focus();
combo.blur();

// Validate
const errors = combo.validate();
const isValid = combo.isValid();

// Reset
combo.reset();

// Destroy
combo.destroy();
```

### 🔹 Ví dụ với ApexForm

```javascript
const form = new ApexForm("#formContainer", {
    colCount: 2,
    formData: { lineId: null, lineIds: [] },
    items: [
        // Single ComboBox trong form
        {
            dataField: "lineId",
            label: "Line",
            editorType: "ComboBox",
            editorOptions: {
                dataSource: lineData,
                valueExpr: 'id',
                displayExpr: 'name',
                multiSelect: false,
                placeholder: 'Chọn line...'
            }
        },
        
        // Multi ComboBox trong form
        {
            dataField: "lineIds",
            label: "Nhiều Line",
            editorType: "ComboBox",
            editorOptions: {
                dataSource: lineData,
                valueExpr: 'id',
                displayExpr: 'name',
                multiSelect: true,
                multiSelectOptions: {
                    showSelectAll: true,
                    showConfirm: true,
                    maxTags: 3
                },
                placeholder: 'Chọn nhiều line...'
            }
        }
    ]
});
```

### 🔹 Ví dụ hoàn chỉnh

Xem demo chi tiết tại: `/apex-library/demo-combobox.html`

```html
<!DOCTYPE html>
<html>
<head>
    <link rel="stylesheet" href="css/theme.css">
</head>
<body>
    <div id="singleCombo" style="width: 300px;"></div>
    <div id="multiCombo" style="width: 400px; margin-top: 20px;"></div>
    
    <script src="apexgrid-v2.bundle.js"></script>
    <script>
        const lineData = [
            { id: 1, name: 'Line A - SMT', category: 'SMT' },
            { id: 2, name: 'Line B - DIP', category: 'DIP' },
            { id: 3, name: 'Line C - Assembly', category: 'Assembly' }
        ];
        
        const { ComboBox, Toast } = ApexGridV2.Editors;
        
        // Single ComboBox
        new ComboBox("#singleCombo", {
            dataSource: lineData,
            valueExpr: 'id',
            displayExpr: 'name',
            multiSelect: false,
            onValueChanged: (e) => {
                Toast.show({ message: `Đã chọn: ${e.value}`, type: 'success' });
            }
        });
        
        // Multi ComboBox
        new ComboBox("#multiCombo", {
            dataSource: lineData,
            valueExpr: 'id',
            displayExpr: 'name',
            multiSelect: true,
            multiSelectOptions: {
                showSelectAll: true,
                showConfirm: true,
                maxTags: 5
            },
            onValueChanged: (e) => {
                Toast.show({ 
                    message: `Đã chọn ${e.values?.length || 0} giá trị`, 
                    type: 'success' 
                });
            }
        });
    </script>
</body>
</html>
```

---

## Changelog — các cập nhật gần đây

Tổng hợp toàn bộ thay đổi qua các lượt cập nhật gần nhất, để biết bản đang dùng có gì mới và tìm nhanh phần liên quan.

### 1. Grid — DataSource & CRUD

| Thay đổi | Chi tiết |
|---|---|
| `dataSource: '/api/users'` (string) | Tự động hiểu là remote GET, tương đương `{ remote: true, url: '/api/users' }`. Đã có sẵn từ trước, không cần cấu hình thêm. |
| **`CustomStore`** (mới) | `core/CustomStore.js`, phỏng theo `DevExpress.data.CustomStore`. Gộp cả đọc (`load`) lẫn ghi (`insert/update/remove`) vào 1 chỗ: `dataSource: { store: new CustomStore({ key, load, insert, update, remove }) }`. Grid tự gọi đúng lúc khi create/update/delete, ưu tiên cao hơn `onRowSaved`/`onRowDeleted` (2 cái này vẫn chạy sau, dùng để bắt sự kiện/toast). Xem mục "Xử lý loading state" và ví dụ `core/CustomStore.js` để biết cú pháp đầy đủ. |
| Loading tự động | `onRowSaved`/`onRowDeleted`/`onRowSelectedDeleted`/`store.insert/update/remove` — chỉ cần trả về Promise (hoặc `async function`), loading overlay tự bật lúc gọi và tự tắt khi settle, **dù thành công hay lỗi**. Không cần gọi `showLoading()`/`hideLoading()` thủ công nữa (2 hàm này vẫn giữ để dùng cho trường hợp tùy biến khác). |
| Auto-commit row mới | Sau khi `onRowSaved`/`store.insert` resolve thành công, row tự thoát edit mode và insert vào bảng — dùng ID thật nếu callback có `return` object, fallback tự sinh ID cục bộ nếu không. |
| `getDataSource()` | API mới, trả về `DataSource` instance đang dùng (giống `dxDataGrid('getDataSource')`), có `.hasStore()`, `.load()`. |

### 2. Grid — Row styling theo điều kiện

`rowStyle(row, key, idx)` (CSS string hoặc style object) và `rowClassName(row, key, idx)` — set màu/style cho cả `<tr>`, áp dụng **cả cột đóng băng** (checkbox/số dòng/action — vốn có `background: ... !important` trong theme, đã fix để propagate màu row vào các cột này). Xem mục "Row Styling" trong demo.

### 3. AutoComplete (editor mới)

`editors/Editors.js` — kết hợp TextBox (gõ trực tiếp) + ComboBox (droplist). Options chính: `searchMode` (`contains`/`startsWith`/`regex`), `maxSuggestions` (mặc định 50 — **bắt buộc để an toàn hiệu năng** với dataset lớn, xem mục Stress Test), `allowCustomValue` + `onCustomValueAdd` (thêm item mới khi không tìm thấy). Đã fix 2 bug quan trọng:
- **Race condition debounce**: bỏ debounce, lọc đồng bộ ngay mỗi lần gõ — trước đây gõ nhanh rồi Enter ngay có thể chọn nhầm dòng do `_filtered` chưa kịp cập nhật.
- **Trùng chữ khi dùng bộ gõ tiếng Việt / bàn phím ảo Android** (vd "Nguyễn Văn Anan"): nguyên nhân là phím Enter vừa dùng để chốt IME composition, vừa bị code xử lý chọn item — chạy 2 lần chồng nhau. Đã thêm guard `compositionstart`/`compositionend` + `e.isComposing`, chặn xử lý Enter khi đang composing.

### 4. Build

`build.js` có 1 danh sách export UMD viết tay riêng (không tự sync theo `index.js`) — mọi class/module mới phải thêm cả 2 chỗ: `'core/TenFile.js'` vào mảng file cần bundle, VÀ tên class vào object `return {...}` ở cuối `build.js`. Bỏ sót chỗ thứ 2 gây lỗi `"X is not a constructor"` dù bundle build thành công không lỗi cú pháp.

### 5. Demo — `demo.html`

Giữ **1 file HTML duy nhất** cho toàn bộ demo (grid + editors), không tách riêng — dùng chung sidebar điều hướng, tránh nhân đôi boilerplate. Bổ sung:
- **Log Panel** (góc dưới phải, thu gọn/mở rộng): mọi `toast()` trong demo tự động ghi log kèm giờ; gọi tay bằng `demoLog(msg, type)` (`type`: `info`/`success`/`error`).
- **Stress Test 100k** (mục "Stress Test 100k" ở sidebar): sinh 100.000 bản ghi, khởi tạo DataGrid + ComboBox + AutoComplete, đo thời gian từng bước qua Log Panel. Không tự chạy khi tải trang, chỉ chạy khi bấm nút.
- **Manual box** (`<details class="manual-box">`, thu gọn mặc định) — pattern collapsible thuần HTML, không cần JS, đặt trong `.section-head`. Copy pattern này để thêm hướng dẫn cho các section khác:
  ```html
  <details class="manual-box">
    <summary>📖 Tiêu đề hướng dẫn</summary>
    <div class="manual-body">
      <pre><code>// code ví dụ</code></pre>
      <table class="manual-table"><tr><td>option</td><td>giải thích</td></tr></table>
    </div>
  </details>
  ```
