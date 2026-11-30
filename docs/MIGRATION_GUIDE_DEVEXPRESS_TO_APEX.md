# 🔄 Migration Guide: DevExpress JS → Apex Library

## 📖 Giới thiệu

Hướng dẫn này giúp bạn chuyển đổi code từ **DevExpress DevExtreme JS** sang **Apex Library** một cách dễ dàng. Apex Library được thiết kế với API tương tự DevExpress nên việc migrate khá đơn giản.

---

## 📦 So sánh tổng quan

| DevExpress | Apex Library | Ghi chú |
|------------|--------------|---------|
| `dxDataGrid` | `ApexGrid` | Data grid component |
| `dxForm` | `ApexForm` | Form component |
| `dxTextBox` | `TextBox` | Text input |
| `dxNumberBox` | `NumberBox` | Number input |
| `dxDateBox` | `DateBox` | ✅ v2.2: dùng độc lập được (trước chỉ dùng qua `ApexForm`) — hỗ trợ date/datetime/time |
| `dxCheckBox` | `CheckBox` | ✅ v2.2: dùng độc lập được |
| `dxSwitch` | `Switch` | ✅ v2.2: dùng độc lập được |
| `dxTextArea` | `TextArea` | ✅ v2.2: dùng độc lập được |
| `dxRadioGroup` | `RadioGroup` | ✅ Mới thêm (v2.2) |
| `dxRangeSlider` | `RangeSlider` | ✅ Mới thêm (v2.2) |
| `dxDropDownBox` | `DropDownBox` | ✅ Mới thêm (v2.2) — dropdown nội dung tự do |
| `dxValidationSummary` | `ValidationSummary` | ✅ Mới thêm (v2.2) — dùng độc lập, không cần qua `ApexForm` |
| `dxSelectBox` | `ComboBox` | Dropdown |
| `dxTagBox` | `TagBox` | ✅ v2.1 — multi-select, cập nhật value tức thì |
| `dxLookup` | `lookup` (column option của Grid) **hoặc** `Lookup` (component độc lập, popup có search) | ✅ v2.2: có bản component độc lập, không chỉ có ở cấp cột grid |
| `dxPopup` | `ApexPopup` | ✅ v2.1 |
| `dxScrollView` | `.apx-scroll-view` (CSS) hoặc `ScrollView` (nếu cần API `scrollTo()`/`onReachBottom`) | ✅ Mới thêm (v2.2, đã bị bỏ sót ở v2.1) |
| `dxTabPanel` | `ApexTabPanel` | ✅ v2.1 — lazy render từng tab |
| `dxChart` | `ApexChart` | ✅ Mới thêm (v2.3) — **wrap Chart.js** (không tự vẽ), cần include CDN riêng |
| `dxCircularGauge` | `CircularGauge` | ✅ Mới thêm (v2.3) — SVG thuần, không cần thư viện ngoài |
| `dxLinearGauge` | `LinearGauge` | ✅ Mới thêm (v2.3) — SVG/HTML thuần |
| `dxBarGauge` | `BarGauge` | ✅ Mới thêm (v2.3) — dạng thanh ngang xếp chồng (khác cách vẽ mặc định vòng cung đồng tâm của DevExpress) |
| `dxMap` | `ApexMap` | ✅ Mới thêm (v2.3) — **wrap Leaflet**, cần include CDN riêng; hỗ trợ thêm `mode:'floorplan'` cho sơ đồ nhà xưởng |
| `dxVectorMap` | ❌ | Không hỗ trợ (cần dữ liệu ranh giới vùng GeoJSON riêng — hiếm dùng trong app công nghiệp, ưu tiên `dxMap`→`ApexMap` trước) |
| `dxTreeMap`, `dxSankey`, `dxFunnel` | ❌ | Không hỗ trợ — theo đánh giá roadmap ban đầu, hiếm dùng trong app công nghiệp, bỏ qua để tập trung nguồn lực vào phần thường dùng |
| `dxTreeList` | `TreeList` | ✅ Mới thêm (v2.4) — `extends ApexGrid`, xem giới hạn ở mục 8 |
| `dxFilterBuilder` | `QueryBuilder` | ✅ Đã có sẵn từ trước — tương đương gần như 1:1, không cần code mới |
| `dxPivotGrid` | ❌ | Cố tình bỏ qua (v2.4) — effort cao, ưu tiên thấp cho use-case AGV/SCADA, xem mục 8 |

---

## 🎯 1. Data Grid Migration

### 🔹 Khởi tạo Grid

#### DevExpress (Cũ)
```javascript
$("#gridContainer").dxDataGrid({
    dataSource: data,
    keyExpr: "id",
    height: 600,
    columns: [
        { dataField: "id", visible: false },
        { dataField: "name", caption: "Tên" },
        { dataField: "email", caption: "Email" }
    ],
    editing: {
        mode: "row",
        allowAdding: true,
        allowUpdating: true,
        allowDeleting: true
    },
    sorting: { mode: "multiple" },
    filterRow: { visible: true },
    searchPanel: { visible: true },
    paging: { pageSize: 20 },
    onRowInserted: function(e) { saveToServer(e.data); },
    onRowUpdated: function(e) { updateInServer(e.data); },
    onRowRemoving: function(e) { deleteFromServer(e.data); }
});
```

#### Apex Library (Mới)
```javascript
var grid = new ApexGrid("#gridContainer", {
    dataSource: data,
    keyField: 'id',           // ← dxDataGrid: keyExpr
    height: "600px",          // ← dxDataGrid: height
    columns: [
        { field: "id", caption: "ID", visible: false },  // ← dataField → field
        { field: "name", caption: "Tên" },
        { field: "email", caption: "Email" }
    ],
    allowEditing: true,       // ← dxDataGrid: editing
    allowAdding: true,
    allowDeleting: true,
    allowSorting: true,       // ← dxDataGrid: sorting
    allowFiltering: true,     // ← dxDataGrid: filterRow
    allowSearch: true,        // ← dxDataGrid: searchPanel
    pageSize: 20,             // ← dxDataGrid: paging
    onRowSaved: function(row, action) {  // ← onRowInserted + onRowUpdated
        if (action === 'create') {
            saveToServer(row);
        } else {
            updateInServer(row);
        }
    },
    onRowDeleted: function(row) {  // ← onRowRemoving
        deleteFromServer(row);
    }
});
```

### 🔹 Column Definitions

#### DevExpress → Apex Library Mapping

```javascript
// DevExpress
{
    dataField: "name",
    caption: "Tên",
    dataType: "string",
    visible: true,
    width: 200,
    allowSorting: true,
    allowFiltering: true,
    allowEditing: true,
    cellTemplate: function(container, options) { ... },
    editCellTemplate: function(container, options) { ... },
    lookup: {
        dataSource: categories,
        valueExpr: "id",
        displayExpr: "name"
    },
    format: { type: "currency" }
}

// ↓ ↓ ↓ Chuyển sang Apex Library ↓ ↓ ↓

{
    field: "name",            // dataField → field
    caption: "Tên",
    dataType: "string",       // Giữ nguyên
    visible: true,            // Giữ nguyên
    width: 200,               // Giữ nguyên
    allowSort: true,          // allowSorting → allowSort
    allowFilter: true,        // allowFiltering → allowFilter
    allowEdit: true,          // allowEditing → allowEdit
    cellTemplate: function(value, row) { ... },  // Signature thay đổi
    editTemplate: function(value, row) { ... },  // editCellTemplate → editTemplate
    lookup: {
        dataSource: categories,
        valueExpr: "id",      // Giữ nguyên
        displayExpr: "name",  // Giữ nguyên
        allowClear: true,     // Mới: cho phép xóa giá trị
        placeholder: "— Chọn —"  // Mới
    },
    currency: "VND"          // format: {type: "currency"} → currency
}
```

### 🔹 Event Handlers Mapping

| DevExpress Event | Apex Library Event | Notes |
|-----------------|-------------------|-------|
| `onRowInserted` | `onRowSaved(row, 'create')` | Combined |
| `onRowUpdated` | `onRowSaved(row, 'update')` | Combined |
| `onRowRemoving` | `onRowDeleted(row)` | Same |
| `onSelectionChanged` | `onSelectionChanged(selectedRows)` | Same |
| `onRowClick` | `onRowClick(row, e)` | Same |
| `onRowDblClick` | `onRowDblClick(row, e)` | Same |
| `onToolbarPreparing` | ❌ | Không hỗ trợ |

### 🔹 Methods Mapping

| DevExpress Method | Apex Library Method |
|------------------|---------------------|
| `instance.option("dataSource", data)` | `grid.setData(data)` |
| `instance.refresh()` | `grid.refresh()` |
| `instance.getSelectedRowKeys()` | `grid.getSelectedRows()` |
| `instance.selectRows(keys)` | `grid.selectRow(key)` |
| `instance.deleteRows(keys)` | `grid.deleteRow(key)` |
| `instance.exportToExcel()` | `grid.exportCSV()` |
| `instance.columnOption(field, option, value)` | ❌ Set via options object |
| `instance.searchByText(text)` | `grid.setFilter(text)` |

---

## 📝 2. Form Migration

### 🔹 Khởi tạo Form

#### DevExpress (Cũ)
```javascript
$("#formContainer").dxForm({
    formData: {
        name: "Nguyễn Văn A",
        email: "a@example.com"
    },
    colCount: 2,
    labelMode: "top",  // "top" | "left" | "floating"
    items: [
        {
            dataField: "name",
            label: { text: "Họ tên" },
            editorType: "dxTextBox",
            editorOptions: {
                placeholder: "Nhập họ tên..."
            }
        },
        {
            dataField: "email",
            label: { text: "Email" },
            editorType: "dxTextBox",
            validationRules: [{
                type: "required",
                message: "Email là bắt buộc"
            }, {
                type: "email",
                message: "Email không hợp lệ"
            }]
        }
    ],
    onFieldDataChanged: function(e) { ... }
});
```

#### Apex Library (Mới)
```javascript
var form = new ApexForm("#formContainer", {
    formData: {
        name: "Nguyễn Văn A",
        email: "a@example.com"
    },
    colCount: 2,            // Giữ nguyên
    labelMode: 'top',       // Giữ nguyên
    items: [
        {
            dataField: "name",
            label: "Họ tên",  // ← label: {text: "..."} → label: "..."
            editorType: "TextBox",  // ← dxTextBox → TextBox
            editorOptions: {
                placeholder: "Nhập họ tên..."
            }
        },
        {
            dataField: "email",
            label: "Email",
            editorType: "TextBox",
            validationRules: [{  // Giữ nguyên
                type: "required",
                message: "Email là bắt buộc"
            }, {
                type: "email",
                message: "Email không hợp lệ"
            }]
        }
    ],
    onFieldDataChanged: function(e) { ... }  // Giữ nguyên
});
```

### 🔹 Editor Type Mapping

| DevExpress EditorType | Apex Library editorType | Notes |
|----------------------|------------------------|-------|
| `dxTextBox` | `TextBox` | Text input |
| `dxNumberBox` | `NumberBox` | Number input |
| `dxDateBox` | `date` / `DateBox` | Date picker |
| `dxDateBox` (type: datetime) | `datetime` | DateTime picker |
| `dxDateBox` (type: time) | `time` | Time picker |
| `dxCheckBox` | `CheckBox` | Checkbox |
| `dxSwitch` | `Switch` | Toggle switch |
| `dxTextArea` | `TextArea` | Multi-line text |
| `dxSelectBox` | `ComboBox` | Dropdown |
| `dxLookup` | `lookup` | Foreign key dropdown |
| `dxTagBox` | ❌ | Chưa hỗ trợ |
| `dxRadioGroup` | ❌ | Chưa hỗ trợ |
| `dxHtmlEditor` | ❌ | Chưa hỗ trợ |

### 🔹 Date Editor Migration

#### DevExpress (Cũ)
```javascript
{
    dataField: "birthDate",
    label: "Ngày sinh",
    editorType: "dxDateBox",
    editorOptions: {
        value: new Date(),
        displayFormat: "dd/MM/yyyy",
        onValueChanged: function(e) { ... }
    }
}
```

#### Apex Library (Mới)
```javascript
{
    dataField: "birthDate",
    label: "Ngày sinh",
    editorType: "date",  // ← dxDateBox → date
    editorOptions: {
        value: new Date(),
        onValueChanged: function(e) { ... }  // Giữ nguyên
    }
}
```

### 🔹 Form Methods Mapping

| DevExpress Method | Apex Library Method |
|------------------|---------------------|
| `instance.option("formData", data)` | `form.setData(data)` |
| `instance.option("formData")` | `form.getData()` |
| `instance.getEditor(field)` | `form.getEditor(field)` |
| `instance.validate()` | `form.validate()` |
| `instance.resetValues()` | `form.reset()` |
| `instance.option("disabled", true)` | `form.setDisabled(true)` |

---

## 🪟 3. Popup Migration

### DevExpress (Cũ)
```javascript
var popup = $("#popup_barcode").dxPopup({
    width: 800,
    height: 650,
    title: "AGV",
    showTitle: true,
    visible: false,
    dragEnabled: false,
    closeOnOutsideClick: true,
    showCloseButton: false,
    contentTemplate: function (container) {
        var div = $("<div>").text("hello");
        container.append(div);
    },
    toolbarItems: [{
        widget: 'dxButton',
        toolbar: 'bottom',
        location: 'before',
        options: { icon: 'floppy', text: 'save', onClick: function () { submit(); } }
    }]
}).dxPopup("instance");

popup.show();
```

### Apex Library (Mới)
```javascript
var popup = new ApexPopup("#popup_barcode", {
    width: 800,
    height: 650,
    title: "AGV",
    showTitle: true,
    visible: false,
    dragEnabled: false,
    closeOnOutsideClick: true,
    showCloseButton: false,
    contentTemplate: function (container) {          // container is a plain DOM node
        var div = document.createElement("div");
        div.textContent = "hello";
        container.appendChild(div);
    },
    toolbarItems: [{                                 // no "widget" wrapper needed
        toolbar: 'bottom',
        location: 'before',
        icon: 'floppy',
        text: 'save',
        onClick: function () { submit(); }
    }]
});

popup.show();
```

**Điểm khác biệt cần sửa khi migrate:**
- `container.append(...)` → `container.appendChild(...)` (không còn jQuery object)
- Bỏ `widget: 'dxButton'` và lồng `options: {...}` — các field (`icon`, `text`, `onClick`) đưa thẳng lên `toolbarItems[i]`
- `.dxPopup("instance")` không cần nữa — `new ApexPopup(...)` trả về instance luôn

---

## 📑 4. TabPanel Migration

### DevExpress (Cũ)
```javascript
$("#tabPanel").dxTabPanel({
    height: 'auto',
    swipeEnabled: true,
    animationEnabled: true,
    onSelectionChanged(e) { tabtitle = e.addedItems[0].title; },
    items: [{ title: 'LINE FRONT' }, { title: 'BARCODE' }],
    itemTemplate: function (data, index, element) {
        switch (data.title) {
            case "LINE FRONT":
                $("<div>").dxDataGrid({ /* ... */ }).appendTo(element);
                break;
        }
    }
});
```

### Apex Library (Mới)
```javascript
new ApexTabPanel("#tabPanel", {
    height: 'auto',
    swipeEnabled: true,
    animationEnabled: true,
    onSelectionChanged(e) { tabtitle = e.addedItems[0].title; },   // giữ nguyên shape
    items: [{ title: 'LINE FRONT' }, { title: 'BARCODE' }],
    itemTemplate: function (data, index, element) {                // element = plain DOM node
        switch (data.title) {
            case "LINE FRONT":
                new ApexGrid(element, { /* ... */ });
                break;
        }
    }
});
```

**Điểm khác biệt cần sửa khi migrate:**
- `$("<div>").dxDataGrid({...}).appendTo(element)` → `new ApexGrid(element, {...})` (ApexGrid tự mount vào element được truyền, không cần tạo div rồi append)
- `itemTemplate` chỉ chạy **một lần** cho mỗi tab (lazy, cache lại) — nếu bạn cần ép render lại, gọi `tabPanel.refresh()`
- Không có tương đương cho `onToolbarPreparing` bên trong từng grid — nút "refresh" tuỳ biến trong toolbar grid vẫn phải bỏ (xem mục Event Handlers Mapping ở trên)

---

## 🏷 5. TagBox / AutoComplete trong Grid (multi-select & free-text cell editor)

⚠️ **Khác biệt kiến trúc quan trọng:** `editCellTemplate(container, options)` của DevExpress cho bạn một `container` đã **sống thật trong DOM**, nên `.appendTo(container)` mount widget ngay lập tức. `editTemplate(value, row)` của ApexGrid thì **trả về một chuỗi HTML**, được ghép vào `tbody.innerHTML` — tại thời điểm hàm này chạy, ô đó **chưa có trong DOM**, nên KHÔNG thể `new TagBox(container, {...})` trực tiếp bên trong `editTemplate` (widget sẽ không mount được).

Vì vậy với `TagBox`/`AutoComplete`/multi-select trong grid, dùng khai báo cấp cột `editorType` + `editorOptions` thay vì tự viết `editTemplate` — ApexGrid tự render placeholder rồi mount widget thật ngay sau khi hàng đã vào DOM.

### DevExpress (Cũ) — dxTagBox
```javascript
{
    dataField: "items",
    caption: "Items",
    editCellTemplate: function (container, options) {
        $('<div>').dxTagBox({
            dataSource: "GetBarcode",
            valueExpr: 'value',
            displayExpr: 'value',
            value: options.data.items,
            searchEnabled: true,
            onValueChanged: function (e) {
                options.setValue(e.value.filter(i => i != null));
            }
        }).appendTo(container);
    }
}
```

### Apex Library (Mới) — editorType: 'tagbox'
```javascript
{
    field: "items",
    caption: "Items",
    editorType: "tagbox",          // ← thay hẳn editCellTemplate
    editorOptions: {
        dataSource: "GetBarcode",  // URL string vẫn hoạt động y hệt (auto GET + cache)
        valueExpr: "value",
        displayExpr: "value",
        placeholder: "Chọn item...",
    }
}
```
Value (mảng, đã lọc sẵn null) tự ghi ngược vào buffer của dòng đang sửa — không cần `onValueChanged`/`options.setValue` thủ công nữa.

### DevExpress (Cũ) — dxAutocomplete
```javascript
{
    dataField: "locked",
    editCellTemplate: function (container, options) {
        $('<div>').dxAutocomplete({
            dataSource: "GetAgv",
            valueExpr: 'name',
            displayExpr: 'name',
            placeholder: "Locked by agv...",
            showClearButton: true,
            value: options.data.locked,
            onValueChanged: function (e) { options.setValue(e.value); }
        }).appendTo(container);
    }
}
```

### Apex Library (Mới) — editorType: 'autocomplete'
```javascript
{
    field: "locked",
    editorType: "autocomplete",
    editorOptions: {
        dataSource: "GetAgv",
        valueExpr: "name",
        displayExpr: "name",
        placeholder: "Locked by agv...",
        showClearButton: true,
    }
}
```

**Lưu ý khi migrate:**
- Đây là tính năng **mới thêm ở v2.1** (trước đó `editorType` chỉ có `'multiselect'` cho ComboBox multi-select có nút "Áp dụng"). `'tagbox'` khác `'multiselect'` ở chỗ cập nhật tức thì, không cần nút Áp dụng — đúng hành vi `dxTagBox`.
- Nếu cột chỉ cần **single-select đơn giản** (như `zone`, `zonedst`, `barcode` trong `setting_front.js` — dùng `dxSelectBox` mount trong `editCellTemplate`), **không cần** `editorType: 'autocomplete'` — dùng `lookup: {dataSource, valueExpr, displayExpr}` là đủ, ApexGrid tự render `<select>` native, đơn giản hơn nhiều (xem mục 1, Data Grid Migration). Chỉ dùng `'autocomplete'` khi cần gõ-để-lọc trong ô input thật (không phải dropdown `<select>`) hoặc cho phép nhập giá trị mới.
- Nếu bạn tự viết `editTemplate` trả về chuỗi HTML có sẵn (input/select thường), nó vẫn hoạt động bình thường như trước — chỉ riêng widget "sống" (TagBox/AutoComplete/multi ComboBox) mới cần cơ chế `editorType` này.

---

## 🧩 6. Tier 2 Editors — DateBox, RadioGroup, RangeSlider, DropDownBox, Lookup, ValidationSummary

Các editor này (v2.2) đều dùng độc lập được — không cần đặt trong `ApexForm` hay `ApexGrid`.

### DateBox (thay dxDateBox)
```javascript
// DevExpress
$("#date1").dxDateBox({ type: "datetime", value: new Date(), onValueChanged: e => {} });

// Apex — hỗ trợ sẵn 'date' | 'datetime' | 'time', không cần cấu hình thêm
new DateBox("#date1", {
    type: "datetime",
    value: "2026-08-02T14:30",   // chuỗi ISO, không phải Date object
    onValueChanged: (e) => { console.log(e.value); },
});
```
⚠️ `value` nhận **chuỗi ISO** (`"2026-08-02"` / `"2026-08-02T14:30"` / `"14:30"`), không nhận `Date` object như DevExpress — nếu code cũ có `new Date(...)`, đổi thành `.toISOString()` hoặc build chuỗi thủ công trước khi gán.

### RadioGroup (thay dxRadioGroup)
```javascript
// DevExpress
$("#mode").dxRadioGroup({
    items: [{ id: 1, text: "Tự động" }, { id: 2, text: "Thủ công" }],
    valueExpr: "id", displayExpr: "text",
    onValueChanged: e => {}
});

// Apex — tên option giữ nguyên
new RadioGroup("#mode", {
    items: [{ value: 1, text: "Tự động" }, { value: 2, text: "Thủ công" }],
    valueExpr: "value", displayExpr: "text",   // mặc định đã là 'value'/'text', có thể bỏ qua
    layout: "vertical",                         // hoặc 'horizontal' (dxRadioGroup: layout tương tự)
    onValueChanged: (e) => {},
});
```

### RangeSlider (thay dxRangeSlider)
```javascript
// DevExpress
$("#range1").dxRangeSlider({ min: 0, max: 100, start: 20, end: 80, onValueChanged: e => { e.value[0]; e.value[1]; } });

// Apex — e.start/e.end thay vì mảng e.value
new RangeSlider("#range1", {
    min: 0, max: 100, start: 20, end: 80,
    onValueChanged: (e) => { console.log(e.start, e.end); },
});
```

### DropDownBox (thay dxDropDownBox)
```javascript
// DevExpress
$("#ddb1").dxDropDownBox({
    contentTemplate: function (e) {
        var $div = $("<div>").text("Nội dung tuỳ ý");
        return $div;
    }
});

// Apex — container là DOM node thường, không return giá trị
new DropDownBox("#ddb1", {
    contentTemplate: function (container, component) {
        container.innerHTML = "Nội dung tuỳ ý";
        // gọi component.setValue(x) rồi component.close() khi chọn xong
    },
});
```

### Lookup (thay dxLookup — picker dạng popup, khác ComboBox/dropdown inline)
```javascript
// DevExpress
$("#lookup1").dxLookup({
    dataSource: "GetAgv", valueExpr: "name", displayExpr: "name",
    title: "Chọn AGV", searchEnabled: true,
});

// Apex — cấu hình gần như 1:1
new Lookup("#lookup1", {
    dataSource: "GetAgv", valueExpr: "name", displayExpr: "name",
    title: "Chọn AGV", searchEnabled: true,
});
```
Dùng `Lookup` (popup, phù hợp danh sách dài/mobile) thay vì `ComboBox`/`AutoComplete` (dropdown inline) khi UX gốc DevExpress dùng `dxLookup` — đừng quy hết về `ComboBox` cho tiện, hành vi mở popup khác hẳn dropdown.

### ValidationSummary (thay dxValidationSummary)
```javascript
// DevExpress
$("#summary1").dxValidationSummary({ validationGroup: "g1" });
// mọi editor có validationGroup: "g1" tự động được gom lỗi vào đây

// Apex — không có "validationGroup" ngầm định qua tên chuỗi,
// phải đăng ký tường minh từng editor
const summary = new ValidationSummary("#summary1");
summary.registerEditor("username", usernameEditor, "Tên đăng nhập");
summary.registerEditor("email", emailEditor, "Email");
// ...
const isValid = summary.validateAll();   // chạy .validate() từng editor + hiển thị lỗi
```
Nếu editor đã nằm trong `ApexForm`, **không cần** `ValidationSummary` riêng — dùng `showValidationSummary: true` khi khởi tạo `ApexForm` là đủ (xem mục 2, Form Migration). `ValidationSummary` chỉ dành cho trường hợp editor rời rạc, không qua `ApexForm` (ví dụ 1 hàng đang edit trong `ApexGrid`, hoặc popup tự dựng layout).

### ScrollView (thay dxScrollView)
```javascript
// DevExpress
var sv = $("#scroll1").dxScrollView({
    onReachBottom: function () { loadMore(); }
}).dxScrollView("instance");

// Apex — cách 1 (đa số trường hợp): chỉ cần CSS, không cần JS
// <div id="scroll1" class="apx-scroll-view" style="height:400px">...</div>

// Apex — cách 2: cần API scrollTo()/onReachBottom (infinite scroll)
const sv = new ScrollView("#scroll1", {
    onReachBottom: () => { loadMore(); },
});
sv.scrollTo(0);
```

---

## 📊 7. Tier 3 — Data Visualization (Chart, Gauge, Map)

⚠️ **Khác các mục trước**: `ApexChart` và `ApexMap` KHÔNG tự vẽ — chúng **wrap thư viện ngoài** (Chart.js, Leaflet). Phải include đúng CDN trước khi dùng, hoặc component tự hiển thị thông báo lỗi thân thiện (không crash trang) nếu thiếu:
```html
<!-- ApexChart cần Chart.js (+ plugin zoom nếu dùng zoomAndPan) -->
<script src="https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.4/chart.umd.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/chartjs-plugin-zoom/2.0.1/chartjs-plugin-zoom.min.js"></script>

<!-- ApexMap cần Leaflet -->
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css">
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js"></script>
```
`CircularGauge`/`LinearGauge`/`BarGauge` thì ngược lại — **thuần SVG, không cần CDN gì thêm** (lý do kỹ thuật: xem comment đầu file `ApexGauge.js`).

### ApexChart (thay dxChart)
```javascript
// DevExpress
$("#chart1").dxChart({
    dataSource: salesData,
    commonSeriesSettings: { argumentField: "month", type: "line" },
    series: [
        { valueField: "revenue", name: "Doanh thu" },
        { valueField: "cost", name: "Chi phí", type: "bar", axis: "secondary" }
    ],
    valueAxis: [{ name: "primary" }, { name: "secondary", position: "right" }],
    legend: { visible: true },
    zoomAndPan: { argumentAxis: "both" },
});

// Apex — shape gần như 1:1
new ApexChart("#chart1", {
    dataSource: salesData,
    commonSeriesSettings: { argumentField: "month", type: "line" },
    series: [
        { valueField: "revenue", name: "Doanh thu" },
        { valueField: "cost", name: "Chi phí", type: "bar", axis: "secondary" }
    ],
    valueAxis: [{ name: "primary" }, { name: "secondary", position: "right" }],
    legend: { visible: true },
    zoomAndPan: { argumentAxis: "both" },
});
```
Cần API Chart.js nâng cao mà `ApexChart` chưa bọc? Gọi `chart.getChartInstance()` để lấy thẳng instance Chart.js gốc.

### Gauge (thay dxCircularGauge / dxLinearGauge / dxBarGauge)
```javascript
// DevExpress
$("#gauge1").dxCircularGauge({
    value: 68,
    scale: { startValue: 0, endValue: 100 },
    rangeContainer: { ranges: [
        { startValue: 0, endValue: 60, color: "green" },
        { startValue: 60, endValue: 85, color: "orange" },
        { startValue: 85, endValue: 100, color: "red" },
    ]},
});

// Apex — scale→min/max, rangeContainer.ranges→ranges (startValue/endValue→from/to)
new CircularGauge("#gauge1", {
    value: 68,
    min: 0, max: 100,
    ranges: [
        { from: 0, to: 60, color: "green" },
        { from: 60, to: 85, color: "orange" },
        { from: 85, to: 100, color: "red" },
    ],
});
```
`BarGauge` vẽ dạng **thanh ngang xếp chồng** thay vì vòng cung đồng tâm mặc định của `dxBarGauge` — nếu giao diện gốc dựa nhiều vào hình vòng cung đồng tâm, cần custom thêm hoặc chấp nhận khác biệt hình ảnh (hành vi dữ liệu — so sánh nhiều giá trị trên 1 thang đo — vẫn giữ đúng).

### ApexMap (thay dxMap)
```javascript
// DevExpress
$("#map1").dxMap({
    center: "Hanoi, Vietnam", zoom: 13,
    markers: [{ location: [21.03, 105.85], tooltip: { text: "Kho A" } }],
});

// Apex — center là [lat,lng] số, không phải chuỗi địa chỉ (không tự geocode)
new ApexMap("#map1", {
    center: [21.03, 105.85], zoom: 13,
    markers: [{ lat: 21.03, lng: 105.85, label: "Kho A" }],
});
```
Cho sơ đồ mặt bằng nhà máy (ảnh tĩnh, không phải bản đồ địa lý thật — trường hợp SCADA phổ biến hơn) dùng `mode: 'floorplan'`:
```javascript
new ApexMap("#map1", {
    mode: "floorplan",
    imageUrl: "/floorplan.png", imageWidth: 1200, imageHeight: 800,
    markers: [{ x: 300, y: 150, label: "AGV01", color: "#16a34a" }],
});
```
DevExpress không có khái niệm "floorplan mode" sẵn (thường phải tự dựng bằng `dxVectorMap` + ảnh nền phức tạp hơn nhiều) — đây là điểm Apex làm đơn giản hơn cho đúng nhu cầu SCADA.

### Không hỗ trợ: dxVectorMap (choropleth), dxTreeMap, dxSankey, dxFunnel
Giữ nguyên theo đánh giá roadmap ban đầu — hiếm dùng trong app công nghiệp, bỏ qua để không dàn trải nguồn lực. Nếu thực sự cần `dxVectorMap` dạng tô màu vùng theo GeoJSON, đây là hạng mục cần làm riêng sau (ngoài phạm vi Tier 3), không có cách "quy đổi nhanh" sang `ApexMap`.

---

## 🌳 8. Tier 4 — Grid nâng cao (TreeList, FilterBuilder, PivotGrid)

### TreeList (thay dxTreeList)
`TreeList` là `class TreeList extends ApexGrid` — kế thừa toàn bộ sort/filter/search/export/column-chooser có sẵn của `ApexGrid`, chỉ thêm logic gom dữ liệu phẳng thành cây theo `parentIdField` + mở/đóng node.

```javascript
// DevExpress
$("#tree1").dxTreeList({
    dataSource: zoneLineBufferData,
    keyExpr: "id",
    parentIdExpr: "parentId",
    autoExpandAll: true,
    columns: [
        { dataField: "name", caption: "Tên" },
        { dataField: "type", caption: "Loại" },
    ],
});

// Apex
new TreeList("#tree1", {
    dataSource: zoneLineBufferData,
    keyField: "id",
    parentIdField: "parentId",
    autoExpandAll: true,
    columns: [
        { field: "name", caption: "Tên" },
        { field: "type", caption: "Loại" },
    ],
});
```
Method: `treeList.expandRow(key)` / `.collapseRow(key)` / `.expandAll()` / `.collapseAll()` / `.isRowExpanded(key)` — tên giữ gần như nguyên so với dxTreeList.

**3 giới hạn cần biết trước khi dùng** (đọc chi tiết trong comment đầu file `ui/TreeList.js`):
1. Mỗi hàng hiển thị là **bản sao** (spread) của row gốc, không phải reference — sửa trực tiếp field trên object lấy từ `onRowClick` sẽ không tự ghi ngược vào `dataSource`. Inline edit qua cơ chế edit-buffer chuẩn của `ApexGrid` (tra theo key) vẫn hoạt động bình thường.
2. Mặc định **tắt phân trang** (`showPager: false`) — hiện toàn bộ cây, cuộn thay vì phân trang, vì phân trang theo hàng phẳng sẽ cắt ngang cây.
3. Sort áp dụng **toàn cục** trên danh sách đã làm phẳng, không sort riêng trong từng nhóm anh em rồi giữ cấu trúc cây (khác mặc định của `dxTreeList`) — nếu cần đúng hành vi này, phải tự làm thêm.

### FilterBuilder (thay dxFilterBuilder) — ĐÃ CÓ SẴN, không cần code mới
`QueryBuilder` (đã có từ trước, dùng cho bộ lọc nâng cao) chính là tương đương của `dxFilterBuilder` — hỗ trợ nhóm AND/OR lồng nhau, undo/redo. Không cần xây thêm gì mới cho Tier 4:
```javascript
// DevExpress
$("#filter1").dxFilterBuilder({
    fields: [{ dataField: "status", caption: "Trạng thái", dataType: "string" }],
    value: ["status", "=", "active"],
    onValueChanged: e => {},
});

// Apex
new QueryBuilder("#filter1", {
    fields: [{ field: "status", label: "Trạng thái", dataType: "string" }],
    value: ["status", "=", "active"],
    onChange: (value) => {},
});
```

### PivotGrid — CHƯA LÀM, cố tình bỏ qua
Giữ nguyên đánh giá ưu tiên ban đầu: effort cao, ít giá trị cho use-case AGV/SCADA (không phải nhu cầu báo cáo tổng hợp kiểu OLAP). Không có class `PivotGrid` nào trong bản này. Nếu sau này thực sự cần, đây sẽ là việc làm riêng — không có cách "quy đổi nhanh" từ `ApexGrid`/`TreeList` sang được (PivotGrid cần engine tổng hợp/xoay trục dữ liệu hoàn toàn khác, không phải chỉ thêm tính năng lên grid phẳng).

---

## 🎨 9. CSS Class Migration

### Grid CSS Classes

| DevExpress CSS | Apex Library CSS |
|---------------|------------------|
| `.dx-datagrid` | `.apx-grid-host` |
| `.dx-toolbar` | `.apx-toolbar` |
| `.dx-btn` | `.apx-btn` |
| `.dx-datagrid-table` | `.apx-table` |
| `.dx-datagrid-rowsview` | `.apx-table-wrap` |
| `.dx-row` | `.apx-row` |
| `.dx-data-row` | `.apx-row` |
| `.dx-row-selected` | `.apx-row-selected` |
| `.dx-edit-row` | `.apx-row-editing` |
| `.dx-row-inserted` | `.apx-row-new` |
| `.dx-pager` | `.apx-pager` |
| `.dx-filter-row` | `.apx-filter-row` |

### Form CSS Classes

| DevExpress CSS | Apex Library CSS |
|---------------|------------------|
| `.dx-form` | `.apx-form` |
| `.dx-field-item` | `.apx-form-item` |
| `.dx-field-label` | `.apx-form-label` |
| `.dx-texteditor` | `.apx-input` |
| `.dx-textbox` | `.apx-input` |
| `.dx-invalid` | `.apx-editor-invalid` |
| `.dx-valid` | `.apx-editor-valid` |

---

## 🔧 10. Common Patterns Migration

### Pattern 1: Inline Editing với Confirm Dialog

#### DevExpress
```javascript
onRowRemoving: function(e) {
    if (confirm("Bạn có chắc muốn xóa?")) {
        // Proceed with delete
    } else {
        e.cancel = true;
    }
}
```

#### Apex Library
```javascript
// Built-in confirm dialog - tự động hiển thị
onRowDeleted: function(row) {
    // Chỉ gọi khi user đã confirm
    deleteFromServer(row);
}
```

### Pattern 2: Lookup Column

#### DevExpress
```javascript
{
    dataField: "categoryId",
    lookup: {
        dataSource: categories,
        valueExpr: "id",
        displayExpr: "name"
    }
}
```

#### Apex Library
```javascript
{
    field: "categoryId",
    lookup: {
        dataSource: categories,
        valueExpr: "id",
        displayExpr: "name",
        allowClear: true,      // Mới: cho phép xóa
        placeholder: "— Chọn —" // Mới
    }
}
```

### Pattern 3: Custom Cell Template

#### DevExpress
```javascript
{
    dataField: "status",
    cellTemplate: function(container, options) {
        $(container).append(
            $("<span>").text(options.value).css("color", options.value === "active" ? "green" : "red")
        );
    }
}
```

#### Apex Library
```javascript
{
    field: "status",
    cellTemplate: function(value, row) {
        const color = value === 'active' ? 'green' : 'red';
        return `<span style="color:${color}">${value}</span>`;
    }
}
```

### Pattern 4: Validation Summary

#### DevExpress
```javascript
$("#form").dxForm({
    showValidationSummary: true,
    validationRules: [...]
});
```

#### Apex Library
```javascript
var form = new ApexForm("#formContainer", {
    showValidationSummary: true,  // Giữ nguyên
    validationRules: [...]
});

// Validate
const result = await form.validate();
if (!result.isValid) {
    form.focusFirstInvalid();
}
```

---

## 📋 11. Quick Reference Table

### Grid Options

| DevExpress | Apex Library | Default |
|-----------|--------------|---------|
| `keyExpr` | `keyField` | 'id' |
| `height` | `height` | null |
| `columns` | `columns` | [] |
| `editing.mode` | `editMode` | 'row' |
| `editing.allowAdding` | `allowAdding` | true |
| `editing.allowUpdating` | `allowEditing` | true |
| `editing.allowDeleting` | `allowDeleting` | true |
| `sorting.mode` | `allowSorting` | true |
| `filterRow.visible` | `allowFiltering` | true |
| `searchPanel.visible` | `allowSearch` | true |
| `paging.pageSize` | `pageSize` | 20 |
| `selectedRowKeys` | `selectedKeys` | Set |

### Form Options

| DevExpress | Apex Library | Default |
|-----------|--------------|---------|
| `formData` | `formData` | {} |
| `colCount` | `colCount` | 1 |
| `labelMode` | `labelMode` | 'top' |
| `items` | `items` | [] |
| `showValidationSummary` | `showValidationSummary` | false |
| `onFieldDataChanged` | `onFieldDataChanged` | null |

---

## 🚀 12. Quy trình convert 1 file DevExpress → Apex (từng bước)

Áp dụng thứ tự này cho bất kỳ file `*_front.js` nào — đây chính là thứ tự đã dùng để convert `setting_front.js`.

### Bước 0 — Kiểm kê trước khi sửa gì cả
Dùng regex/grep đếm số lượng từng loại để biết khối lượng việc và tra cứu đúng mục trong guide này:
```bash
grep -oE '\.dx[A-Z][A-Za-z]+\(' setting_front.js | sort | uniq -c | sort -rn
```
Kết quả sẽ ra danh sách kiểu `42 .dxDataGrid(`, `12 .dxSelectBox(`, `9 .dxForm(`... — làm to số lượng nhiều trước. Riêng `dxChart`/`dxMap`/`dxCircularGauge`/`dxLinearGauge`/`dxBarGauge` không khớp pattern `.dxXxx(` nếu code cũ gọi qua biến khác — kiểm tra thêm bằng `grep -n "dxChart\|dxMap\|dxGauge"`.

### Bước 1 — Include/remove thư viện
- [ ] Thêm `<script src="apexgrid-v2.bundle.js"></script>` + `<link rel="stylesheet" href="css/theme.css">` + `css/form.css`
- [ ] Nếu có dùng `ApexChart`/`ApexMap` (Tier 3): thêm CDN Chart.js/Leaflet riêng (xem mục 7) — 2 component này KHÔNG tự bundle theo `apexgrid-v2.bundle.js`, thiếu CDN thì hiện thông báo lỗi trong khung thay vì crash trang, nhưng vẫn cần thêm để hoạt động thật.
- [ ] Xóa hết `<script src=".../dx.all.js">`, `<link ... dx.light.css>` và các `<script src=".../jquery...">` **nếu** không còn chỗ nào khác trong dự án dùng jQuery (Apex Library không cần jQuery)
- [ ] Destructure component cần dùng: `const { ApexGrid, ApexForm, ApexPopup, ApexTabPanel, TagBox, AutoComplete, ComboBox, DateBox, RadioGroup, RangeSlider, DropDownBox, Lookup, ValidationSummary, ScrollView, ApexChart, CircularGauge, LinearGauge, BarGauge, ApexMap, ... } = ApexGridV2;`

### Bước 2 — Convert theo thứ tự phụ thuộc (widget lồng trong widget con phải làm trước container)
1. **TabPanel trước** (`$(...).dxTabPanel(...)` → `new ApexTabPanel(...)`, mục 4) — vì mọi grid/form khác đều nằm trong `itemTemplate` của nó, đổi cấu trúc bao ngoài trước sẽ dễ track hơn.
2. **Popup** (mục 3) — barcode popup, confirm dialog, v.v.
3. **DataGrid** (mục 1) — đổi từng `dxDataGrid` thành `new ApexGrid(element, {...})`, đổi `dataField→field`, `allowSorting→allowSort`, `allowFiltering→allowFilter`, `allowEditing→allowEdit`. Nếu là `dxTreeList` (dữ liệu phân cấp, có `parentIdExpr`) → dùng `new TreeList(element, {...})` thay vì `ApexGrid` (mục 8), cấu hình cột giống hệt nhau.
4. **Cột bên trong grid** — với mỗi `editCellTemplate` trong cột, xác định đang mount widget gì rồi tra bảng:
   - `dxSelectBox`/`dxLookup` (chọn 1 giá trị) → xoá hẳn `editCellTemplate`, thay bằng `lookup: {dataSource, valueExpr, displayExpr}` (mục 1) — ApexGrid tự render `<select>`, không cần mount thủ công.
   - `dxTagBox` (chọn nhiều) → `editorType: 'tagbox'` + `editorOptions` (mục 5)
   - `dxAutocomplete` (gõ để lọc) → `editorType: 'autocomplete'` + `editorOptions` (mục 5)
   - `dxCheckBox` → `editorType: 'checkbox'`
5. **Form** (`dxForm` → `new ApexForm(...)`, mục 2) — sau khi grid xong, vì `dxForm` thường đứng độc lập, ít lồng bên trong widget khác hơn. Field type bên trong Form (`dxDateBox`/`dxCheckBox`/`dxSwitch`/`dxTextArea`/`dxRadioGroup`) chỉ cần đổi `editorType`/`type` string tương ứng (`date`/`checkbox`/`switch`/`textarea`/`radioGroup`) — không cần import riêng, `ApexForm` tự resolve.
6. **Editor lẻ** còn sót lại ngoài grid/form (`dxTextBox`, `dxNumberBox`, `dxDateBox`, `dxSelectBox`, `dxTagBox`, `dxAutocomplete`, `dxRadioGroup`, `dxRangeSlider`, `dxDropDownBox`, `dxLookup` gọi trực tiếp, không nằm trong cột grid hoặc form) → đổi sang `new TextBox/NumberBox/ComboBox/TagBox/AutoComplete/DateBox/RadioGroup/RangeSlider/DropDownBox/Lookup(el, opts)` tương ứng (mục 6).
7. **`dxScrollView`** → thêm class CSS `apx-scroll-view` vào phần tử (container `.apx-popup-content` của `ApexPopup` đã tự có class này sẵn). Chỉ dùng `new ScrollView(el, {...})` nếu code cũ có gọi `scrollTo()` hoặc cần sự kiện `onReachBottom` (infinite scroll) — xem mục 6.
8. **`dxValidationSummary`** → nếu đang nằm cạnh 1 `dxForm`, đổi hẳn sang `showValidationSummary: true` trên `ApexForm` (mục 2), không cần widget riêng. Chỉ dùng `new ValidationSummary(...)` (mục 6) khi editor không nằm trong `ApexForm`.
9. **`dxChart`/`dxCircularGauge`/`dxLinearGauge`/`dxBarGauge`/`dxMap`** (mục 7) — làm sau cùng vì thường là widget hiển thị độc lập (dashboard/thống kê), ít lồng bên trong grid/form/tabpanel. `dxVectorMap`/`dxTreeMap`/`dxSankey`/`dxFunnel` không có đường chuyển đổi — giữ nguyên DevExpress cho riêng màn hình đó nếu bắt buộc phải có, đừng cố ép sang `ApexChart`/`ApexMap`.

### Bước 3 — Sự kiện & method (xem bảng Event/Method Mapping ở mục 1)
- [ ] `onRowInserted`/`onRowUpdated` → gộp thành `onRowSaved(row, mode)`
- [ ] `.dxDataGrid("instance")` / biến gán từ `.dxPopup("instance")` → không cần nữa, `new ApexGrid(...)`/`new ApexPopup(...)` trả instance ngay
- [ ] `onToolbarPreparing` (nút refresh tuỳ biến) → **không có tương đương**, phải tự thêm nút riêng ngoài toolbar hoặc bỏ

### Bước 4 — Kiểm tra riêng các pattern hay gây lỗi
- [ ] `container.append(...)` (jQuery) còn sót trong `contentTemplate`/`itemTemplate` chưa đổi thành `container.appendChild(...)`
- [ ] `dataSource: "SomeUrl"` (string) — không cần đổi gì, Apex tự fetch GET giống DevExpress, nhưng **kiểm tra lại** endpoint trả về mảng JSON thuần (không bọc trong `{data: [...]}`) vì `resolveLookup` không tự bóc field trừ khi bạn set `dataField`
- [ ] Toolbar item dạng `{ widget: 'dxButton', options: {...} }` → bỏ `widget`+`options`, đưa field lên thẳng cấp trên (mục 3)
- [ ] `dxDateBox` dùng `value: new Date(...)` (object) → `DateBox` của Apex nhận **chuỗi ISO** (`"2026-08-02"`/`"2026-08-02T14:30"`), không phải `Date` object — chỗ nào gán `Date` object trực tiếp sẽ hiển thị sai, cần đổi sang chuỗi (mục 6)

### Bước 5 — Testing
- [ ] Load trang không còn lỗi console (đặc biệt `ApexGridV2 is not defined` — thiếu thẻ `<script>` bundle, hoặc thứ tự script sai)
- [ ] Test sort/filter/paging trên từng grid
- [ ] Test inline edit — bấm Edit, đổi giá trị mỗi loại cột (select/tagbox/autocomplete/checkbox/number/date), Save, kiểm tra dữ liệu gửi lên server đúng field name mới
- [ ] Test mở/đóng Popup, kéo thả nếu `dragEnabled`
- [ ] Test chuyển tab trong TabPanel — đặc biệt tab thứ 2 trở đi (kiểm tra lazy render không bị mount lại/gọi API 2 lần)
- [ ] Test trên mobile/tablet nếu UI có responsive
- [ ] Nếu có `ApexChart`/`ApexMap`: mở DevTools Console kiểm tra không có lỗi `Chart is not defined`/`L is not defined` (thiếu CDN) — 2 lỗi này KHÔNG tự nhận biết bằng mắt vì component đã tự hiện khung cảnh báo thay vì crash trắng trang, dễ bị bỏ sót nếu không mở Console

---

## 💡 Tips & Tricks

### 1. Sử dụng state persistence
```javascript
var grid = new ApexGrid("#grid", {
    stateStoreKey: 'my_grid_state'  // Tự động lưu state vào localStorage
});
```

### 2. Custom density
```javascript
var grid = new ApexGrid("#grid", {
    density: 'compact'  // 'compact' | 'normal' | 'comfortable'
});
```

### 3. Row alternate colors
```javascript
var grid = new ApexGrid("#grid", {
    rowAlternate: true  // Tự động thêm class .apx-row-alt
});
```

### 4. Virtual scrolling (cho large datasets)
```javascript
var grid = new ApexGrid("#grid", {
    virtualScrolling: true,
    height: "600px"
});
```

---

## 📞 Support

- **Usage Guide**: `APEX_LIBRARY_USAGE_GUIDE.md`
- **Demo**: `/apex-library/demo.html`
- **Source**: `/apex-library/ui/ApexGrid.js`
