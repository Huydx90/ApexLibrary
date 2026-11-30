/**
 * ApexGrid v2.0 — ApexGrid.editing.js
 * Mixin: CRUD inline (edit/add/delete row, edit-form dialog), multi-editors.
 * Được gắn vào ApexGrid.prototype bởi ApexGrid.js (xem mixin() trong _gridUtils.js).
 */
import { esc } from './_gridUtils.js';
import { Lookup } from './Lookup.js';
import { Toast } from './NotificationManager.js';

// ── Cascade lookup helpers ──────────────────────────────────────
// col.lookup.dataSource có thể là:
//   - mảng tĩnh (hành vi cũ, giữ nguyên)
//   - hàm (rowData) => mảng  → được gọi lại MỖI LẦN mở form và MỖI LẦN
//     field mà nó cascadeFrom thay đổi giá trị, để trả về option list
//     đúng theo state hiện tại của row đang sửa.
function resolveDynamicDataSource(lookup, rowData) {
  const src = lookup?.dataSource;
  return typeof src === 'function' ? (src(rowData) || []) : (src || []);
}

export class ApexGridEditingMixin {
  _startEdit(key) {
    const row = this._findRow(key);
    if (!row) return;
    
    // If editType is 'form', show dialog form
    if (this.opts.editType === 'form') {
      this._showEditForm(key, row);
      return;
    }
    
    // Inline edit (default behavior)
    this._state.editingKey = key;
    this._state.editBuffer = JSON.parse(JSON.stringify(row));
    this._state.newRowBuffer = null;
    this._renderBody();
    this._mountMultiEditors(key, false);
    setTimeout(() => {
      this._$tbody.querySelector('.apx-row-editing .apx-ed-input, .apx-row-editing .apx-ed-sel')?.focus();
    }, 30);

    // Đồng bộ ban đầu (xem giải thích ở _showEditForm) — áp dụng tương tự
    // cho inline/batch edit.
    if (this.opts.onEditingFieldChanged) {
      this._cols.forEach(col => {
        this.opts.onEditingFieldChanged(col.field, this._getField(this._state.editBuffer, col.field), this._state.editBuffer, true);
      });
    }
  }

  _cancelEdit() {
    this._cleanupMultiEditors(this._state.editingKey, false);
    this._state.editingKey = null;
    this._state.editBuffer = null;
    this._state.editingField = null;
    this._closeEditForm();
    this._renderBody();
  }

  // ── Form Edit Dialog ───────────────────────────────────
  _showEditForm(key, row) {
    // Defensive guard: if a rapid double click/tap re-triggers this before
    // the previous dialog finished mounting, tear it down first instead of
    // stacking a second dialog on top (which looked like "opens twice").
    if (this._$editFormDialog) this._closeEditForm();

    const L = this.opts.lang;
    const buffer = JSON.parse(JSON.stringify(row));
    this._state.editBuffer = buffer;
    this._state.editingKey = key;
    
    // Build form HTML
    let formHtml = '';
    const visibleCols = this._cols.filter(c => c.visible !== false && c.allowEdit !== false);
    
    formHtml = `<div class="apx-edit-form-dialog" data-role="edit-form" style="display:none">
      <div class="apx-dialog apx-edit-dialog">
        <div class="apx-dialog-header">
          <h3 class="apx-dialog-title">${L.edit || 'Sửa'} ${esc(String(this._getField(row, this.opts.keyField)))}</h3>
          <button class="apx-dialog-close" data-action="close-form">×</button>
        </div>
        <div class="apx-dialog-body">
          <div class="apx-edit-form-grid">
            ${visibleCols.map(col => {
              const val = this._getField(buffer, col.field) ?? '';
              const editor = this._renderFormEditor(col, val, buffer);
              return `<div class="apx-edit-form-field">
                <label class="apx-edit-form-label">${esc(col.caption)}</label>
                ${editor}
              </div>`;
            }).join('')}
          </div>
        </div>
        <div class="apx-dialog-footer">
          <button class="apx-btn apx-btn-ghost" data-action="cancel-edit">${L.cancel || 'Hủy'}</button>
          <button class="apx-btn apx-btn-primary" data-action="save-edit-form">${L.save || 'Lưu'}</button>
        </div>
      </div>
    </div>`;
    
    // Append dialog to body
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = formHtml;
    const dialog = tempDiv.firstElementChild;
    document.body.appendChild(dialog);
    this._$editFormDialog = dialog;
    
    // Show dialog
    dialog.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    
    // Bind form events
    this._bindEditFormEvents();

    // Mount các Lookup multi-select (không phải input/select nên không
    // được xử lý bởi listener 'change' chung trong _bindEditFormEvents)
    this._formLookups = {}; // field -> Lookup instance đang sống trong dialog hiện tại
    dialog.querySelectorAll('.apx-ed-multilookup').forEach(el => {
      const col = visibleCols.find(c => c.field === el.dataset.field);
      if (!col) return;
      const instance = new Lookup(el, {
        dataSource: resolveDynamicDataSource(col.lookup, buffer),
        valueExpr: col.lookup._vExpr,
        displayExpr: col.lookup._dExpr,
        multiSelect: true,
        value: this._getField(buffer, col.field) || [],
        title: col.caption,
        onValueChanged: (e) => this._applyMultiLookupValue(col, e.value, instance),
      });
      this._formLookups[col.field] = instance;
    });

    // Focus first input
    setTimeout(() => {
      dialog.querySelector('.apx-editor input, .apx-editor select')?.focus();
    }, 50);

    // Đồng bộ ban đầu: bắn onEditingFieldChanged(..., isInitial=true) cho
    // từng field với giá trị HIỆN TẠI của dòng. Nếu không có bước này, 1
    // cột chỉ set dataSource của cột khác lúc "đổi" giá trị (vd cascade
    // qua setEditorDataSource) sẽ luôn rỗng cho tới khi người dùng chủ
    // động đổi field nguồn — kể cả khi dòng đang sửa đã có sẵn giá trị.
    if (this.opts.onEditingFieldChanged) {
      visibleCols.forEach(col => {
        this.opts.onEditingFieldChanged(col.field, this._getField(buffer, col.field), buffer, true);
      });
    }
  }

  // Ghi giá trị multi-select Lookup vào editBuffer, cho phép col.lookup
  // định nghĩa onSelectionChange(values, rowData) để tự sửa lựa chọn NGAY
  // khi người dùng tick (không đợi submit) — dùng cho case sensor_type=all,
  // mỗi loại cảm biến chỉ giữ lại lựa chọn đầu tiên.
  _applyMultiLookupValue(col, rawValue, instance) {
    let value = Array.isArray(rawValue) ? rawValue.filter(v => v !== '' && v != null) : rawValue;
    if (typeof col.lookup?.onSelectionChange === 'function') {
      const result = col.lookup.onSelectionChange(value, this._state.editBuffer) || {};
      if (Array.isArray(result.value)) {
        value = result.value;
        // Cập nhật lại hiển thị trên Lookup nếu giá trị bị tự động sửa,
        // silent=true để không lặp lại onValueChanged → tránh vòng lặp vô hạn.
        instance?.setValue(value, true);
      }
      if (result.message) Toast.warning(result.message);
    }
    this._setField(this._state.editBuffer, col.field, value);
  }

  // Khi 1 field cascade nguồn (vd sensor_type) đổi giá trị: mọi cột khai
  // báo lookup.cascadeFrom === field phải được tính lại dataSource và
  // reset lựa chọn cũ (vì tập giá trị hợp lệ đã đổi hoàn toàn).
  // Hoạt động cho cả 2 chế độ sửa: form dialog (Lookup tự setDataSource)
  // và inline/batch (không có instance cố định để patch tại chỗ — render
  // lại hàng rồi mount lại multi-editor là cách chắc chắn nhất).
  _refreshCascadedFields(changedField) {
    const isNew = !!this._state.newRowBuffer;
    const key   = isNew ? null : this._state.editingKey;
    const buf   = isNew ? this._state.newRowBuffer : this._state.editBuffer;
    if (!buf) return;

    let needsRemount = false;
    this._cols.forEach(col => {
      if (col.lookup?.cascadeFrom !== changedField) return;
      this._setField(buf, col.field, col.lookup.multiSelect ? [] : null);

      const lookupInstance = this._formLookups?.[col.field];
      if (lookupInstance) {
        // Dialog form: Lookup component tự quản lý danh sách qua setDataSource
        lookupInstance.setDataSource(resolveDynamicDataSource(col.lookup, buf));
        lookupInstance.setValue(col.lookup.multiSelect ? [] : null, true);
      } else {
        // Inline/batch edit: dataSource nằm trong ComboBox (.apx-multi-combo)
        // hoặc <select> tĩnh — render lại hàng rồi mount lại toàn bộ
        // multi-editor của hàng đó để lấy dataSource mới theo buffer mới.
        needsRemount = true;
      }
    });

    if (needsRemount) {
      this._cleanupMultiEditors(key, isNew);
      this._renderBody();
      this._mountMultiEditors(key, isNew);
    }
  }

  // Public API: set dataSource cho 1 cột lookup NGAY LÚC ĐANG SỬA (form
  // dialog hoặc inline/batch), dùng khi cột đó không khai báo sẵn
  // lookup.dataSource/cascadeFrom mà muốn tự tính toán trong callback
  // onEditingFieldChanged của 1 field khác. Ví dụ:
  //   onEditingFieldChanged: (field, value) => {
  //     if (field === 'sensor_type') {
  //       grid.setEditorDataSource('sensor_direction',
  //         value === 'all' ? DIRECTION_OPTIONS_ALL : DIRECTION_OPTIONS_SINGLE);
  //     }
  //   }
  // resetValue=true (mặc định) sẽ xoá lựa chọn hiện tại của field đó, vì
  // tập giá trị hợp lệ vừa đổi hoàn toàn — truyền false nếu muốn tự quản.
  setEditorDataSource(field, dataSource, resetValue = true) {
    const col = this._cols.find(c => c.field === field);
    if (!col) return;
    const isNew = !!this._state.newRowBuffer;
    const buf   = isNew ? this._state.newRowBuffer : this._state.editBuffer;
    if (!buf) return;

    if (resetValue) this._setField(buf, field, col.lookup?.multiSelect ? [] : null);

    const lookupInstance = this._formLookups?.[field];
    if (lookupInstance) {
      lookupInstance.setDataSource(dataSource);
      if (resetValue) lookupInstance.setValue(col.lookup?.multiSelect ? [] : null, true);
      return;
    }

    const key = isNew ? null : this._state.editingKey;
    const instanceKey = `${field}:${isNew ? 'new' : key}`;
    const multiInstance = this._multiInstances?.[instanceKey];
    if (multiInstance) {
      multiInstance.setDataSource(dataSource);
      if (resetValue) multiInstance.setValue?.(col.lookup?.multiSelect ? [] : null, true);
      return;
    }

    // Chưa có instance nào đang mount cho field này (vd <select> tĩnh) —
    // render lại hàng + mount lại multi-editor để lấy dataSource mới.
    // Lưu tạm dataSource vào col.lookup để lần render kế tiếp dùng.
    col.lookup = col.lookup || {};
    col.lookup.dataSource = dataSource;
    this._cleanupMultiEditors(key, isNew);
    this._renderBody();
    this._mountMultiEditors(key, isNew);
  }

  _renderFormEditor(col, val, buffer) {
    let editor;

    // Multi-select lookup PHẢI kiểm tra TRƯỚC nhánh lookup single-select bên
    // dưới, vì cả 2 đều dùng chung điều kiện `col.lookup?._resolved` — nếu
    // để nhánh single-select đứng trước, nó sẽ luôn match trước và cột
    // multiSelect sẽ không bao giờ render đúng dạng.
    if (col.lookup?.multiSelect && col.lookup?._resolved) {
      editor = `<div class="apx-editor apx-ed-multilookup" data-field="${esc(col.field)}"></div>`;
    } else if (col.lookup?._resolved) {
      const vExpr = col.lookup._vExpr || 'id';
      const dExpr = col.lookup._dExpr || 'name';
      const allowClear = col.lookup.allowClear !== false;
      const placeholder = col.lookup.placeholder || '— Chọn —';
      
      let displayField = dExpr;
      if (!col.lookup._resolved[0]?.[dExpr]) {
        const possibleFields = ['name', 'Name', 'value', 'Value', 'description', 'Description', 'text', 'Text'];
        for (const field of possibleFields) {
          if (col.lookup._resolved[0]?.[field] !== undefined) {
            displayField = field;
            break;
          }
        }
      }
      
      let valueField = vExpr;
      if (!col.lookup._resolved[0]?.[vExpr]) {
        const possibleFields = ['id', 'Id', 'ID', 'value', 'Value', 'key', 'Key'];
        for (const field of possibleFields) {
          if (col.lookup._resolved[0]?.[field] !== undefined) {
            valueField = field;
            break;
          }
        }
      }
      
      let opts = `<option value="">${esc(placeholder)}</option>`;
      opts += col.lookup._resolved.map(item =>
        `<option value="${esc(String(item[valueField]))}"${String(val)===String(item[valueField])?' selected':''}>${esc(String(item[displayField]))}</option>`
      ).join('');
      
      editor = `<select class="apx-editor apx-ed-sel" data-field="${esc(col.field)}">${opts}</select>`;
    } else if (col.editorType === 'checkbox' || col.dataType === 'boolean') {
      editor = `<label class="apx-checkbox-label">
        <input type="checkbox" class="apx-editor apx-ed-check" data-field="${esc(col.field)}" ${val ? 'checked' : ''}>
        <span>${val ? 'Có' : 'Không'}</span>
      </label>`;
    } else if (col.editorType === 'date' || col.dataType === 'date') {
      const raw = val ? new Date(val).toISOString().split('T')[0] : '';
      editor = `<input type="date" class="apx-editor apx-ed-input" data-field="${esc(col.field)}" value="${esc(raw)}">`;
    } else if (col.editorType === 'datetime-local' || col.dataType === 'datetime') {
      const raw = val ? new Date(val).toISOString().slice(0, 16) : '';
      editor = `<input type="datetime-local" class="apx-editor apx-ed-input" data-field="${esc(col.field)}" value="${esc(raw)}">`;
    } else if (col.editorType === 'number' || col.dataType === 'number' || col.dataType === 'currency') {
      editor = `<input type="number" class="apx-editor apx-ed-input" data-field="${esc(col.field)}" value="${esc(val ?? '')}" step="${col.dataType === 'currency' ? '1000' : '1'}">`;
    } else {
      editor = `<input type="text" class="apx-editor apx-ed-input" data-field="${esc(col.field)}" value="${esc(val ?? '')}" placeholder="${esc(col.caption)}">`;
    }
    
    return editor;
  }

  _bindEditFormEvents() {
    const dialog = this._$editFormDialog;
    if (!dialog) return;
    
    // Close button
    dialog.querySelector('[data-action="close-form"]')?.addEventListener('click', () => {
      this._closeEditForm();
    });
    
    // Cancel button
    dialog.querySelector('[data-action="cancel-edit"]')?.addEventListener('click', () => {
      this._closeEditForm();
    });
    
    // Save button
    dialog.querySelector('[data-action="save-edit-form"]')?.addEventListener('click', () => {
      this._saveEditForm();
    });
    
    // Editor changes
    dialog.querySelectorAll('.apx-editor').forEach(ed => {
      ed.addEventListener('change', (e) => {
        const field = e.target.dataset.field;
        let val;
        if (e.target.type === 'checkbox') {
          val = e.target.checked;
          // Update label text for checkbox
          const label = e.target.closest('.apx-checkbox-label');
          if (label) {
            label.querySelector('span').textContent = val ? 'Có' : 'Không';
          }
        } else if (e.target.type === 'number') {
          val = e.target.value === '' ? null : Number(e.target.value);
        } else {
          val = e.target.value;
        }
        if (field && this._state.editBuffer) {
          this._setField(this._state.editBuffer, field, val);
          this._refreshCascadedFields(field);
          this.opts.onEditingFieldChanged?.(field, val, this._state.editBuffer, false);
        }
      });
    });
    
    // Close on backdrop click
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        this._closeEditForm();
      }
    });
    
    // Close on Escape
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        this._closeEditForm();
        document.removeEventListener('keydown', onEsc);
      }
    };
    document.addEventListener('keydown', onEsc);
  }

  // col.lookup.onSubmitNormalize(values, rowData) → { value, message } — chạy
  // 1 lần lúc bấm Lưu, dùng cho case cần cảnh báo (toast) trước khi tự sửa,
  // khác với onSelectionChange (chạy live, im lặng) ở trên.
  _normalizeBeforeSave(buf) {
    this._cols.forEach(col => {
      if (typeof col.lookup?.onSubmitNormalize !== 'function') return;
      const current = this._getField(buf, col.field);
      const result = col.lookup.onSubmitNormalize(current, buf) || {};
      if (result.value !== undefined) this._setField(buf, col.field, result.value);
      if (result.message) Toast.warning(result.message);
    });
  }

  _saveEditForm() {
    const key = this._state.editingKey;
    const buf = this._state.editBuffer;
    if (!buf) return;
    this._normalizeBeforeSave(buf);

    const { payload, hasChanges } = this._buildUpdatePayload(key, buf);
    if (!hasChanges) { this._closeEditForm(); this._renderBody(); return; }

    const editAjax = this.opts.editAjax;
    if (!editAjax?.updateUrl) {
      this._commitEdit(buf, payload);  // onRowSaved already called in _commitEdit
      this._closeEditForm();
      return;
    }

    const url = typeof editAjax.updateUrl === 'function'
      ? editAjax.updateUrl(payload, buf) : `${editAjax.updateUrl}/${key}`;

    this._setLoading(true);
    fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...editAjax.headers },
      body: JSON.stringify(payload),
    })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json().catch(() => null); })
      .then(updated => {
        const full = this._mergeServerRow(buf, updated);
        this._commitEdit(full);  // onRowSaved already called in _commitEdit
        this._closeEditForm();
        editAjax.onSuccess?.('update', updated ?? full);
      })
      .catch(err => { editAjax.onError?.('update', err); this.opts.onError?.(err); })
      .finally(() => this._setLoading(false));
  }

  _closeEditForm() {
    // Huỷ các Lookup trong dialog (đóng luôn popup chọn của chúng nếu đang mở)
    Object.values(this._formLookups || {}).forEach(inst => { try { inst.destroy(); } catch (_) { /* đã huỷ */ } });
    this._formLookups = {};
    if (this._$editFormDialog) {
      this._$editFormDialog.remove();
      this._$editFormDialog = null;
    }
    document.body.style.overflow = '';
    this._state.editingKey = null;
    this._state.editBuffer = null;
  }

  _saveEdit(key) {
    const buf = this._state.editBuffer;
    if (!buf) return;
    this._normalizeBeforeSave(buf);
    // editMode 'batch': chỉ ghi tạm, gửi đi khi gọi saveChanges()
    if (this._isBatchMode()) return this._stageBatchEdit(key);
    const editAjax = this.opts.editAjax;
    
    // sendOnlyChangedFields: chỉ gửi cột đã đổi (+ khoá) cho API — giống
    // DevExpress (onRowUpdating.newData / CustomStore.update(key, values)).
    // Grid vẫn giữ dòng ĐẦY ĐỦ để hiển thị.
    const { payload, hasChanges } = this._buildUpdatePayload(key, buf);
    if (!hasChanges) { this._cancelEdit(); return; }   // không đổi gì → không gọi API

    if (!editAjax?.updateUrl) {
      // Non-AJAX mode: CustomStore.update(key, payload) hoặc onRowSaved(payload)
      this._commitEdit(buf, payload);
      return;
    }

    const url = typeof editAjax.updateUrl === 'function'
      ? editAjax.updateUrl(payload, buf) : `${editAjax.updateUrl}/${key}`;

    this._setLoading(true);
    fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...editAjax.headers },
      body: JSON.stringify(payload),
    })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json().catch(() => null); })
      .then(updated => {
        const full = this._mergeServerRow(buf, updated);
        this._commitEdit(full);  // onRowSaved already called in _commitEdit
        editAjax.onSuccess?.('update', updated ?? full);
      })
      .catch(err => { editAjax.onError?.('update', err); this.opts.onError?.(err); })
      .finally(() => this._setLoading(false));
  }

  /**
   * Dữ liệu gửi cho API khi cập nhật dòng `key` có giá trị mới `full`.
   * sendOnlyChangedFields=false → cả dòng. true → { [keyField]: key, ...cột đã đổi }.
   * hasChanges=false khi bật option mà không cột nào đổi.
   */
  _buildUpdatePayload(key, full) {
    if (!this.opts.sendOnlyChangedFields || key === null || key === undefined) {
      return { payload: full, hasChanges: true };
    }
    const original = this._findRow(key);
    if (!original) return { payload: full, hasChanges: true };
    const diff = this._diffRow(original, full);
    const payload = {};
    this._setField(payload, this.opts.keyField, this._getField(full, this.opts.keyField) ?? key);
    Object.assign(payload, diff);
    return { payload, hasChanges: Object.keys(diff).length > 0 };
  }

  /** Các field (cấp 1) của `updated` khác `original` */
  _diffRow(original, updated) {
    const diff = {};
    Object.keys(updated || {}).forEach(k => {
      if (k === this.opts.keyField) return;
      if (!this._valuesEqual(original?.[k], updated[k])) diff[k] = updated[k];
    });
    return diff;
  }

  /**
   * So sánh giá trị cũ / mới của 1 field. Nới lỏng kiểu cho giá trị đơn
   * (select trả "1" cho id số 1), coi null / undefined / '' là như nhau,
   * so sánh sâu mảng & object, Date theo thời điểm.
   */
  _valuesEqual(a, b) {
    if (a === b) return true;
    const empty = v => v === null || v === undefined || v === '';
    if (empty(a) || empty(b)) return empty(a) && empty(b);
    if (Array.isArray(a) || Array.isArray(b)) {
      return Array.isArray(a) && Array.isArray(b) && a.length === b.length
        && a.every((v, i) => this._valuesEqual(v, b[i]));
    }
    if (a instanceof Date || b instanceof Date) {
      return new Date(a).getTime() === new Date(b).getTime();
    }
    if (typeof a === 'object' || typeof b === 'object') {
      if (typeof a !== 'object' || typeof b !== 'object') return false;
      const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
      return [...keys].every(k => this._valuesEqual(a[k], b[k]));
    }
    return String(a) === String(b);
  }

  /** Gộp response của server (có thể chỉ là 1 phần dòng) vào dòng đầy đủ */
  _mergeServerRow(full, response) {
    return (response && typeof response === 'object' && !Array.isArray(response))
      ? { ...full, ...response }
      : full;
  }

  /**
   * @param updated  dòng ĐẦY ĐỦ sau khi sửa — lưu vào grid
   * @param payload  dữ liệu gửi cho CustomStore.update / onRowSaved
   *                 (mặc định = updated; chỉ cột đã đổi khi sendOnlyChangedFields)
   */
  _commitEdit(updated, payload = updated) {
    const key = this._getField(updated, this.opts.keyField);
    const idx = this._state.allData.findIndex(r =>
      String(this._getField(r, this.opts.keyField)) === String(key)
    );
    if (idx !== -1) this._state.allData[idx] = updated;
    this._cleanupMultiEditors(this._state.editingKey, false);
    this._state.editingKey = null;
    this._state.editBuffer = null;
    this._state.editingField = null;
    
    // Show loading BEFORE re-rendering
    this._setLoading(true, this.opts.lang.saving || null);
    this._applyAndRender();

    // Priority: CustomStore (dataSource.store.update) > manual onRowSaved callback.
    // Either way, loading auto-closes once the returned promise settles —
    // success or error — and onRowSaved still fires afterward as a
    // notification hook (e.g. to show a toast) when a store is used.
    if (this._ds?.hasStore?.()) {
      this._runUserCallback(
        () => this._ds.updateRemote(key, payload),
        (resolved) => {
          const saved = this._mergeServerRow(updated, resolved);
          if (saved !== updated && idx !== -1) {
            this._state.allData[idx] = saved;
            this._applyAndRender();
          }
          this.opts.onRowSaved?.(saved, 'update');
        }
      );
    } else {
      this._runUserCallback(() => this.opts.onRowSaved?.(payload, 'update'));
    }
  }

  // Invoke a user callback / store CRUD call (fn) and guarantee the loading
  // overlay closes when it settles — whether it throws synchronously,
  // returns a plain value, or returns a Promise that resolves or rejects
  // (fetch/axios/$.post/CustomStore/async function all covered).
  // onSuccess(resolvedValue), if given, runs only when fn's promise resolves
  // (used to notify onRowSaved/onRowDeleted after a store.insert/update/remove
  // call succeeds, and/or to auto-commit a newly created row).
  _runUserCallback(fn, onSuccess) {
    let result;
    try {
      result = fn();
    } catch (err) {
      this.opts.onError?.(err);
      this._setLoading(false);
      return;
    }
    Promise.resolve(result)
      .then(resolved => { onSuccess?.(resolved); })
      .catch(err => { this.opts.onError?.(err); })
      .finally(() => this._setLoading(false));
  }

  _startAdd() {
    this._state.editingKey  = null;
    this._state.editBuffer  = null;
    const empty = {};
    this._cols.forEach(col => {
      // 1. Explicit defaultValue wins
      if (col.editorOptions?.defaultValue !== undefined) {
        this._setField(empty, col.field, col.editorOptions.defaultValue);
        return;
      }
      // 2. Default theo dataType/editorType
      if (['number', 'currency'].includes(col.dataType)) {
        // Number/currency columns must default to 0 (not null) to avoid JSON serialization errors
        this._setField(empty, col.field, 0);
      } else if (col.dataType === 'boolean' || col.editorType === 'checkbox') {
        // Checkbox columns must default to false (not null) to avoid JSON serialization errors
        this._setField(empty, col.field, false);
      } else if (col.dataType === 'date' || col.dataType === 'datetime') {
        this._setField(empty, col.field, null);
      } else if (col.lookup && col.dataType === 'number') {
        // Number columns with lookup (like dropdown for number IDs) should default to 0
        this._setField(empty, col.field, 0);
      } else {
        this._setField(empty, col.field, '');
      }
    });
    this._state.newRowBuffer = empty;
    this._renderBody();
    this._mountMultiEditors(null, true);
    setTimeout(() => {
      this._$tbody.querySelector('.apx-row-new .apx-ed-input, .apx-row-new .apx-ed-sel')?.focus();
    }, 30);
  }

  _cancelNew() {
    this._cleanupMultiEditors(null, true);
    this._state.newRowBuffer = null;
    this._renderBody();
  }

  _saveNew() {
    const buf = this._state.newRowBuffer;
    if (!buf) return;
    const editAjax = this.opts.editAjax;
    
    // If using editAjax (built-in AJAX), use fetch
    if (editAjax?.createUrl) {
      this._setLoading(true);
      const url = typeof editAjax.createUrl === 'function' ? editAjax.createUrl(buf) : editAjax.createUrl;
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...editAjax.headers },
        body: JSON.stringify(buf),
      })
        .then(r => {
          if (!r.ok) {
            // HTTP error: do NOT commit, keep editing
            throw new Error(`HTTP ${r.status}`);
          }
          return r.json().catch(() => null);
        })
        .then(created => {
          if (created && created.id) {
            // Success: commit the new row (without calling onRowSaved again)
            this._commitNew(created, false);
            editAjax.onSuccess?.('create', created);
          } else {
            // Server returned no/invalid data - keep editing
            throw new Error('Server returned invalid response');
          }
        })
        .catch(err => {
          // On error: do NOT commit, do NOT clear newRowBuffer
          // Keep the row in edit mode so user can fix and retry
          editAjax.onError?.('create', err);
          this.opts.onError?.(err);
        })
        .finally(() => this._setLoading(false));
    } else {
      // Priority: CustomStore (dataSource.store.insert) > manual onRowSaved callback.
      // Keep newRowBuffer during the call so the row stays in edit mode while
      // saving. Once the call's promise resolves successfully, auto-commit
      // the row (insert into data + exit edit mode) using the resolved
      // object (real server ID, if returned) — unless the callback already
      // did it manually via grid.commitNewRow()/grid.clearNewRowBuffer()
      // (checked via the newRowBuffer reference still being this exact buffer).
      this._pendingNewRow = buf;
      this._setLoading(true, this.opts.lang.saving || null);
      const hasStore = this._ds?.hasStore?.();
      this._runUserCallback(
        () => hasStore ? this._ds.insertRemote(buf) : this.opts.onRowSaved?.(buf, 'create'),
        (resolved) => {
          if (this._state.newRowBuffer !== buf) return;
          const created = (resolved && typeof resolved === 'object') ? resolved : buf;
          this._commitNew(created, false);
          if (hasStore) this.opts.onRowSaved?.(created, 'create');
        }
      );
    }
  }

  // Clear new row buffer (called by callback on success)
  _clearNewRowBuffer() {
    this._state.newRowBuffer = null;
    this._pendingNewRow = null;
  }

  _commitNew(created, callOnRowSaved = true) {
    if (!this._getField(created, this.opts.keyField)) {
      const maxId = this._state.allData.reduce((m, r) =>
        Math.max(m, Number(this._getField(r, this.opts.keyField)) || 0), 0);
      this._setField(created, this.opts.keyField, maxId + 1);
    }
    this._state.allData.unshift(created);
    this._state.newRowBuffer = null;
    this._applyAndRender();
    if (callOnRowSaved) {
      this.opts.onRowSaved?.(created, 'create');
    }
  }

  _startDelete(key) {
    this._state.pendingDeleteKey = key;
    this._$backdrop.style.display = 'flex';
  }

  _executeDelete() {
    const row = this._findRow(this._state.pendingDeleteKey);
    // Khoá gốc của dòng (vd số 2), không phải chuỗi "2" lấy từ data-key —
    // store.remove(key) / deleteUrl nhận đúng kiểu như update(key, …)
    const key = row ? (this._getField(row, this.opts.keyField) ?? this._state.pendingDeleteKey) : this._state.pendingDeleteKey;
    this._closeDialog();

    const editAjax = this.opts.editAjax;
    if (!editAjax?.deleteUrl) {
      this._commitDelete(key);
      const hasStore = this._ds?.hasStore?.();
      if (hasStore) {
        this._setLoading(true, this.opts.lang.deleting || null);
        this._runUserCallback(
          () => this._ds.removeRemote(key),
          () => { this.opts.onRowDeleted?.(row); }
        );
      } else if (this.opts.onRowDeleted) {
        this._setLoading(true, this.opts.lang.deleting || null);
        this._runUserCallback(() => this.opts.onRowDeleted(row));
      }
      return;
    }

    const url = typeof editAjax.deleteUrl === 'function'
      ? editAjax.deleteUrl(row) : `${editAjax.deleteUrl}/${key}`;

    this._setLoading(true);
    fetch(url, { method: 'DELETE', headers: editAjax.headers || {} })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); this._commitDelete(key); editAjax.onSuccess?.('delete', row); this.opts.onRowDeleted?.(row); })
      .catch(err => { editAjax.onError?.('delete', err); this.opts.onError?.(err); })
      .finally(() => this._setLoading(false));
  }

  _commitDelete(key) {
    this._state.allData = this._state.allData.filter(r =>
      String(this._getField(r, this.opts.keyField)) !== String(key)
    );
    this._applyAndRender();
  }

  _closeDialog() {
    this._$backdrop.style.display = 'none';
    this._state.pendingDeleteKey = null;
    this._state.pendingDeleteSelectedRows = null;
    
    // Reset dialog messages
    const L = this.opts.lang;
    const dialogTitle = this._$backdrop.querySelector('.apx-dialog-title');
    const dialogMsg = this._$backdrop.querySelector('.apx-dialog-msg');
    dialogTitle.textContent = L.confirmDeleteTitle;
    dialogMsg.textContent = L.confirmDeleteMsg;
  }

  // ── Update Delete Selected Button Visibility ───────────
  _startDeleteSelected() {
    const selectedRows = this.getSelectedRows();
    if (!selectedRows.length) return;
    
    // Store selected rows for deletion
    this._state.pendingDeleteSelectedRows = selectedRows;
    
    // Update dialog message with count
    const L = this.opts.lang;
    const dialogTitle = this._$backdrop.querySelector('.apx-dialog-title');
    const dialogMsg = this._$backdrop.querySelector('.apx-dialog-msg');
    dialogTitle.textContent = L.confirmDeleteSelectedTitle || 'Xác nhận xóa các dòng đã chọn';
    dialogMsg.textContent = (L.confirmDeleteSelectedMsg || 'Bạn có chắc muốn xóa {0} dòng đã chọn?').replace('{0}', selectedRows.length);
    
    // Show dialog
    this._$backdrop.style.display = 'flex';
  }

  _executeDeleteSelected() {
    const rows = this._state.pendingDeleteSelectedRows;
    if (!rows || !rows.length) {
      this._closeDialog();
      return;
    }
    
    this._closeDialog();
    
    // Priority: CustomStore (dataSource.store.remove, called per row) >
    // onRowSelectedDeleted > onRowDeleted fallback per row. Loading stays on
    // until every returned promise settles (success or error), then closes
    // automatically.
    const hasStore = this._ds?.hasStore?.();
    if (hasStore) {
      this._setLoading(true, this.opts.lang.deleting || null);
      this._runUserCallback(
        () => Promise.all(rows.map(row => this._ds.removeRemote(this._getField(row, this.opts.keyField)))),
        () => {
          if (this.opts.onRowSelectedDeleted) this.opts.onRowSelectedDeleted(rows);
          else rows.forEach(row => this.opts.onRowDeleted?.(row));
        }
      );
    } else if (this.opts.onRowSelectedDeleted) {
      this._setLoading(true, this.opts.lang.deleting || null);
      this._runUserCallback(() => this.opts.onRowSelectedDeleted(rows));
    } else if (this.opts.onRowDeleted) {
      // Fallback to onRowDeleted for each row — wait for all to settle
      this._setLoading(true, this.opts.lang.deleting || null);
      this._runUserCallback(() => Promise.all(rows.map(row => this.opts.onRowDeleted(row))));
    }
    
    // Remove rows from data
    const selectedKeys = new Set(rows.map(r => String(this._getField(r, this.opts.keyField))));
    this._state.allData = this._state.allData.filter(r => 
      !selectedKeys.has(String(this._getField(r, this.opts.keyField)))
    );
    
    // Clear selection
    this._state.selectedKeys.clear();
    
    // Re-render
    this._applyAndRender();
    this._renderHeaders();
    
    // Reset dialog messages
    const L = this.opts.lang;
    const dialogTitle = this._$backdrop.querySelector('.apx-dialog-title');
    const dialogMsg = this._$backdrop.querySelector('.apx-dialog-msg');
    dialogTitle.textContent = L.confirmDeleteTitle;
    dialogMsg.textContent = L.confirmDeleteMsg;
  }

  // ── Column Resize ──────────────────────────────────────
  addRow(data = {}) {
    // Ensure keyField is set
    if (!this._getField(data, this.opts.keyField)) {
      // Generate a UUID if no id provided
      const uuid = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        const r = Math.random() * 16;
        const d = new Date().getTime();
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
      });
      this._setField(data, this.opts.keyField, uuid);
    }
    this._state.allData.unshift(data);
    this._applyAndRender();
    this.opts.onRowSaved?.(data, 'create');
  }

  // Update existing row
  updateRow(key, data) {
    const idx = this._state.allData.findIndex(r =>
      String(this._getField(r, this.opts.keyField)) === String(key)
    );
    if (idx !== -1) {
      this._state.allData[idx] = { ...this._state.allData[idx], ...data };
      this._applyAndRender();
      this.opts.onRowSaved?.(this._state.allData[idx], 'update');
    }
  }

  // Delete row by key
  deleteRow(key) {
    const row = this._findRow(key);
    this._state.allData = this._state.allData.filter(r =>
      String(this._getField(r, this.opts.keyField)) !== String(key)
    );
    this._applyAndRender();
    this.opts.onRowDeleted?.(row);
  }

  // Select row by key
  // Mount các editor "sống" trong ô đang edit — ComboBox multi-select,
  // TagBox, AutoComplete — sau khi hàng đã thực sự nằm trong DOM (không thể
  // mount lúc build chuỗi HTML vì widget cần gắn event listener thật).
  // Đây là điểm tương đương gần nhất với "container" của dxDataGrid
  // editCellTemplate bên DevExpress: container ở đó luôn đã live trong DOM,
  // còn editTemplate ở đây chỉ trả về chuỗi HTML nên phải mount muộn hơn.
  // Quét this._state.allData lấy các giá trị DUY NHẤT của 1 field, trả về
  // dạng [{value, name}] để dùng làm dataSource cho AutoComplete/ComboBox —
  // dùng cho editorOptions.deriveFromColumn/deriveFromField (xem
  // _mountMultiEditors). Không phân biệt hoa/thường khi so trùng nhưng vẫn
  // giữ nguyên chữ hoa/thường của giá trị xuất hiện ĐẦU TIÊN trong dữ liệu.
  _deriveColumnValues(field) {
    const seen = new Map(); // key (lowercase) -> giá trị gốc
    for (const row of this._state.allData) {
      const v = this._getField(row, field);
      if (v === null || v === undefined || v === '') continue;
      const key = String(v).toLowerCase();
      if (!seen.has(key)) seen.set(key, v);
    }
    return [...seen.values()]
      .sort((a, b) => String(a).localeCompare(String(b), 'vi'))
      .map(v => ({ value: v, name: v }));
  }

  _mountMultiEditors(key, isNew) {
    const rowSel = isNew ? '.apx-row-new' : '.apx-row-editing';
    const row = this._$tbody.querySelector(rowSel);
    if (!row) return;

    row.querySelectorAll('.apx-multi-combo[data-field], .apx-rich-editor[data-field]').forEach(div => {
      const field = div.dataset.field;
      const col = this._cols.find(c => c.field === field);
      if (!col) return;

      const editorType = div.dataset.editorType || 'multiselect'; // .apx-multi-combo cũ = multiselect
      const instanceKey = `${field}:${isNew ? 'new' : key}`;
      if (this._multiInstances[instanceKey]) {
        try { this._multiInstances[instanceKey].destroy(); } catch(e) {}
        delete this._multiInstances[instanceKey];
      }

      const eOpts = col.editorOptions || {};
      // Với editorType 'autocomplete' + editorOptions.deriveFromColumn (hoặc
      // deriveFromField chỉ định field khác), dataSource KHÔNG khai tĩnh mà
      // được tự tính từ chính dữ liệu grid đang có: quét this._state.allData,
      // lấy các giá trị duy nhất của field đó. Không cần bảng lookup/DB —
      // gõ "zone1" nếu đã tồn tại trong list hiện tại thì gợi ý chọn lại,
      // chưa có thì cho thêm mới (dùng cơ chế allowCustomValue có sẵn của
      // AutoComplete). Danh sách được tính lại MỖI LẦN mở ô edit nên luôn
      // phản ánh đúng dữ liệu hiện tại của bảng (kể cả giá trị vừa lưu).
      const derivedField = eOpts.deriveFromField || (eOpts.deriveFromColumn ? field : null);
      const rowBuffer = isNew ? this._state.newRowBuffer : this._state.editBuffer;
      const dataSource = derivedField
        ? this._deriveColumnValues(derivedField)
        : resolveDynamicDataSource({ dataSource: eOpts.dataSource ?? col.lookup?.dataSource }, rowBuffer);
      const valueExpr = eOpts.valueExpr ?? col.lookup?._vExpr ?? col.lookup?.valueExpr ?? 'value';
      const displayExpr = eOpts.displayExpr ?? col.lookup?._dExpr ?? col.lookup?.displayExpr ?? 'name';

      const writeBack = (val) => {
        const buf = isNew ? this._state.newRowBuffer : this._state.editBuffer;
        if (buf) this._setField(buf, field, val);
      };

      let instance;

      if (editorType === 'tagbox') {
        const initialVal = JSON.parse(div.dataset.initial || '[]');
        instance = new ApexGridV2.TagBox(div, {
          dataSource, valueExpr, displayExpr,
          value: initialVal,
          placeholder: eOpts.placeholder || 'Chọn...',
          searchEnabled: eOpts.searchEnabled !== false,
          onValueChanged: (e) => writeBack(e.value),
        });
        instance._currentValue = [...initialVal];

      } else if (editorType === 'autocomplete') {
        const initialVal = JSON.parse(div.dataset.initial || 'null');
        instance = new ApexGridV2.AutoComplete(div, {
          dataSource, valueExpr, displayExpr,
          value: initialVal,
          placeholder: eOpts.placeholder || 'Gõ để tìm...',
          allowCustomValue: eOpts.allowCustomValue !== false,
          showClearButton: eOpts.showClearButton !== false,
          onValueChanged: (e) => writeBack(e.value),
        });
        instance._currentValue = initialVal;

      } else {
        // multiselect (hành vi cũ, giữ nguyên) — ComboBox multi + nút Áp dụng
        const initialVal = JSON.parse(div.dataset.initial || '[]');
        instance = new ApexGridV2.ComboBox(div, {
          dataSource, valueExpr, displayExpr,
          value: initialVal,
          multiSelect: true,
          multiSelectOptions: {
            showCheckboxes: true,
            showConfirm: true,
            confirmText: eOpts.confirmText || 'Áp dụng',
            cancelText: eOpts.cancelText || 'Hủy',
            placeholder: eOpts.placeholder || 'Chọn...',
          },
          onConfirm: (e) => {
            let vals = (e.values || []).filter(v => v && v !== '');
            if (typeof col.lookup?.onSelectionChange === 'function') {
              const result = col.lookup.onSelectionChange(vals, rowBuffer) || {};
              if (Array.isArray(result.value)) {
                vals = result.value;
                instance.setValue?.(vals, true);
              }
              if (result.message) Toast.warning(result.message);
            }
            instance._currentValue = vals;
            writeBack(vals);
          },
        });
        instance._currentValue = [...initialVal];
      }

      this._multiInstances[instanceKey] = instance;
    });
  }

  _cleanupMultiEditors(key, isNew) {
    const prefix = isNew ? 'new' : String(key);
    Object.keys(this._multiInstances).forEach(k => {
      if (k.endsWith(':' + prefix)) {
        try { this._multiInstances[k].destroy(); } catch(e) {}
        delete this._multiInstances[k];
      }
    });
  }

  // ═══════════════════════════════════════════════════════════
  // IMPORT CLIPBOARD SUPPORT
  // ═══════════════════════════════════════════════════════════

}
