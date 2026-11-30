/**
 * ApexGrid v2.0 — ApexGrid.modes.js
 * Các chế độ hoạt động tuỳ chọn của grid:
 *
 *   - virtualScrolling: true   → chỉ render các dòng nằm trong vùng nhìn
 *                                thấy (dữ liệu local, cần opts.height)
 *   - editMode: 'cell'         → bấm vào ô để sửa đúng ô đó; Enter / bấm ra
 *                                ngoài → lưu ngay, Esc → huỷ
 *   - editMode: 'batch'        → sửa từng ô như 'cell' nhưng thay đổi được
 *                                gom lại; bấm "Lưu thay đổi" để gửi 1 lần
 *   - allowRowDrag: true       → kéo-thả dòng để sắp xếp lại thứ tự
 *                                (dữ liệu local, khi không sort)
 *
 * Mixin này được copy vào ApexGrid.prototype (xem cuối ApexGrid.js).
 */
import { cssEsc } from './_gridUtils.js';

// Popup của editor được gắn vào <body> — bấm vào đó KHÔNG coi là "bấm ra ngoài"
const FLOATING_EDITOR_SEL = '.apx-ddb-popup, .apx-datepicker-popup, #apx-toast-root, .apx-filter-popup';

export class ApexGridModesMixin {
  // ══════════════════════════════════════════════════════════
  // Chung
  // ══════════════════════════════════════════════════════════
  _bindModeEvents() {
    // ── Virtual scroll: render lại cửa sổ dòng khi cuộn ──
    this._$tableWrap.addEventListener('scroll', () => {
      if (!this._isVirtual()) return;
      if (this._vsRaf) return;
      this._vsRaf = requestAnimationFrame(() => {
        this._vsRaf = null;
        // Đang sửa dòng → giữ nguyên DOM (tránh mất editor / dữ liệu đang gõ)
        if (this._state.editingKey !== null || this._state.newRowBuffer) return;
        const { start, end } = this._vsRange();
        if (start !== this._vsStart || end !== this._vsEnd) this._renderBody();
      });
    }, { passive: true });

    // ── onCellClick + cell / batch editing ──
    this._$tbody.addEventListener('click', e => {
      this._fireCellClick(e);
      this._onCellModeClick(e);
    });
    this._$tbody.addEventListener('keydown', e => {
      if (!this._isCellEditMode() || this._state.editingKey === null) return;
      if (!e.target.closest('.apx-row-editing')) return;
      if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
        e.preventDefault();
        this._commitCellEdit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this._cancelEdit();
      }
    });
    this._cellOutsideHandler = e => {
      if (!this._isCellEditMode() || this._state.editingKey === null) return;
      if (e.target.closest?.('.apx-row-editing')) return;
      if (e.target.closest?.(FLOATING_EDITOR_SEL)) return;
      // Bấm vào 1 ô dữ liệu khác của grid → _onCellModeClick tự commit rồi
      // mở ô mới; ở đây chỉ xử lý bấm ra ngoài vùng dữ liệu.
      if (this._$tbody.contains(e.target) && e.target.closest('td[data-field]')) return;
      this._commitCellEdit();
    };
    document.addEventListener('mousedown', this._cellOutsideHandler, true);

    // ── Batch toolbar ──
    this._$toolbar.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'batch-save')   this.saveChanges();
      if (btn.dataset.action === 'batch-cancel') this.cancelChanges();
    });

    // ── Row drag ──
    this._bindRowDrag();
  }

  _unbindModeEvents() {
    if (this._cellOutsideHandler) {
      document.removeEventListener('mousedown', this._cellOutsideHandler, true);
      this._cellOutsideHandler = null;
    }
    if (this._vsRaf) { cancelAnimationFrame(this._vsRaf); this._vsRaf = null; }
  }

  // ══════════════════════════════════════════════════════════
  // Virtual scrolling
  // ══════════════════════════════════════════════════════════
  /** true khi đang render ảo (local data + opts.height) */
  _isVirtual() {
    if (!this.opts.virtualScrolling) return false;
    if (this._isRemoteOps()) {
      this._warnOnce('vs-remote', '[ApexGrid] virtualScrolling không áp dụng khi remoteOperations=true → dùng phân trang.');
      return false;
    }
    if (!this.opts.height) {
      this._warnOnce('vs-height', '[ApexGrid] virtualScrolling cần opts.height (vd "500px") → dùng phân trang.');
      return false;
    }
    return true;
  }

  _warnOnce(id, msg) {
    this._warned ??= new Set();
    if (this._warned.has(id)) return;
    this._warned.add(id);
    console.warn(msg);
  }

  _vsRowHeight() { return this._vsMeasuredH || this.opts.rowHeight || 38; }

  _vsRange() {
    const total  = this._state.displayData.length;
    const rowH   = this._vsRowHeight();
    const wrap   = this._$tableWrap;
    const thead  = this._$thead?.offsetHeight || 0;
    const buffer = this.opts.virtualBuffer ?? 10;
    const top    = Math.max(0, wrap.scrollTop - thead);
    const viewH  = wrap.clientHeight || 600;
    const start  = Math.max(0, Math.floor(top / rowH) - buffer);
    const end    = Math.min(total, Math.ceil((top + viewH) / rowH) + buffer);
    return { start, end };
  }

  _spacerRow(height) {
    if (height <= 0) return '';
    const span = this._$thead?.querySelector('tr')?.children.length || this._cols.length + 3;
    return `<tr class="apx-vs-spacer" aria-hidden="true"><td colspan="${span}" style="height:${height}px;padding:0;border:0"></td></tr>`;
  }

  _renderBodyVirtual() {
    const s     = this._state;
    const rowH  = this._vsRowHeight();
    const { start, end } = this._vsRange();
    this._vsStart = start;
    this._vsEnd   = end;

    let html = '';
    if (s.newRowBuffer) html += this._rowEditing(s.newRowBuffer, null, true);
    html += this._spacerRow(start * rowH);
    for (let idx = start; idx < end; idx++) {
      const row = s.displayData[idx];
      const key = this._getField(row, this.opts.keyField);
      const isEditing = s.editingKey !== null && String(s.editingKey) === String(key);
      const alt = this.opts.rowAlternate && idx % 2 !== 0 ? ' apx-row-alt' : '';
      html += isEditing ? this._rowEditing(s.editBuffer, key, false) : this._rowData(row, key, idx, alt);
    }
    html += this._spacerRow((s.displayData.length - end) * rowH);
    this._$tbody.innerHTML = html;

    // Đo chiều cao thật của 1 dòng (density/CSS có thể khác opts.rowHeight)
    // → hiệu chỉnh 1 lần để thanh cuộn và vị trí spacer khớp.
    if (!this._vsMeasuredH) {
      const first = this._$tbody.querySelector('tr.apx-row:not(.apx-row-new)');
      const h = first?.getBoundingClientRect().height;
      if (h && Math.abs(h - rowH) > 1) {
        this._vsMeasuredH = h;
        return this._renderBodyVirtual();
      }
    }
    this._syncFrozenPositions();
  }

  /** Cuộn tới dòng theo key (virtual) — tiện cho API ngoài */
  scrollToRow(key) {
    const idx = this._state.displayData.findIndex(r => String(this._getField(r, this.opts.keyField)) === String(key));
    if (idx < 0) return false;
    if (this._isVirtual()) {
      this._$tableWrap.scrollTop = idx * this._vsRowHeight();
      this._renderBody();
    } else {
      this._$tbody.querySelector(`.apx-row[data-key="${cssEsc(key)}"]`)?.scrollIntoView?.({ block: 'nearest' });
    }
    return true;
  }

  // ══════════════════════════════════════════════════════════
  // Cell / batch editing
  // ══════════════════════════════════════════════════════════
  _isCellEditMode() {
    return (this.opts.editMode === 'cell' || this.opts.editMode === 'batch')
      && this.opts.allowEditing && this.opts.editType !== 'form';
  }
  _isBatchMode() { return this.opts.editMode === 'batch' && this.opts.editType !== 'form'; }

  /** Cột có được render editor không (cell mode: chỉ ô đang sửa) */
  _isColEditable(col, isNew) {
    if (!col.allowEdit) return false;
    if (isNew) return true;
    const f = this._state.editingField;
    return !f || f === col.field;
  }

  /** opts.onCellClick({ row, key, field, value, column, event }) */
  _fireCellClick(e) {
    if (typeof this.opts.onCellClick !== 'function') return;
    if (e.target.closest('[data-action], .apx-row-editing, .apx-row-new')) return;
    const td = e.target.closest('td[data-field]');
    const tr = e.target.closest('.apx-row[data-key]');
    if (!td || !tr) return;
    const row = this._findRow(tr.dataset.key);
    if (!row) return;
    const field = td.dataset.field;
    this.opts.onCellClick({
      row, key: tr.dataset.key, field,
      value: this._getField(row, field),
      column: this._cols.find(c => c.field === field) || null,
      event: e,
    });
  }

  _onCellModeClick(e) {
    if (!this._isCellEditMode()) return;
    if (e.target.closest('[data-action], .apx-sel-row, .apx-row-editing, .apx-row-new')) return;
    const td = e.target.closest('td[data-field]');
    const tr = e.target.closest('.apx-row[data-key]');
    if (!td || !tr) return;
    const col = this._cols.find(c => c.field === td.dataset.field);
    if (!col || !col.allowEdit) return;
    const key = tr.dataset.key;

    if (this._state.editingKey !== null) {
      const pendingAjax = !this._isBatchMode() && this.opts.editAjax?.updateUrl;
      this._commitCellEdit();
      // Lưu qua AJAX là bất đồng bộ — đợi xong mới cho mở ô khác
      if (pendingAjax) return;
    }
    this._startCellEdit(key, col.field);
  }

  _startCellEdit(key, field) {
    const row = this._findRow(key);
    if (!row) return;
    this._state.editingField = field;
    this._startEdit(key);                       // dùng lại luồng inline edit
    setTimeout(() => {
      let ed = this._$tbody.querySelector(`.apx-row-editing [data-field="${cssEsc(field)}"]`);
      if (ed && !/^(INPUT|SELECT|TEXTAREA)$/.test(ed.tagName)) ed = ed.querySelector('input, select, textarea');
      ed?.focus();
      ed?.select?.();
    }, 40);
  }

  /** Kết thúc ô đang sửa: batch → ghi tạm; cell → lưu như nút ✓ */
  _commitCellEdit() {
    const key = this._state.editingKey;
    if (key === null) return;
    const original = this._findRow(key);
    const buf      = this._state.editBuffer;
    // Không đổi gì → chỉ đóng editor, không gọi lưu
    if (original && buf && JSON.stringify(original) === JSON.stringify(buf)) {
      this._cancelEdit();
      return;
    }
    this._saveEdit(key);
  }

  // ── Batch ──────────────────────────────────────────────
  /** Gọi từ _saveEdit khi editMode='batch': cập nhật local, chưa gửi đi */
  _stageBatchEdit(key) {
    const buf = this._state.editBuffer;
    const idx = this._state.allData.findIndex(r => String(this._getField(r, this.opts.keyField)) === String(key));
    this._cleanupMultiEditors(key, false);
    if (idx !== -1) {
      this._batchChanges ??= new Map();
      const k = String(key);
      if (!this._batchChanges.has(k)) {
        this._batchChanges.set(k, { original: JSON.parse(JSON.stringify(this._state.allData[idx])) });
      }
      this._state.allData[idx] = buf;
      // Sửa xong mà trùng bản gốc → không còn là thay đổi
      if (JSON.stringify(this._batchChanges.get(k).original) === JSON.stringify(buf)) {
        this._batchChanges.delete(k);
      }
    }
    this._state.editingKey   = null;
    this._state.editBuffer   = null;
    this._state.editingField = null;
    this._applyAndRender();
    this._updateBatchToolbar();
  }

  hasChanges() { return !!this._batchChanges?.size; }

  /**
   * Danh sách dòng đã sửa (batch): [{ key, data, values }]
   *   data   — dòng đầy đủ hiện tại
   *   values — dữ liệu sẽ gửi API: cả dòng, hoặc chỉ cột đã đổi (+ khoá)
   *            khi sendOnlyChangedFields = true
   */
  getChanges() {
    if (!this._batchChanges) return [];
    return [...this._batchChanges.entries()].map(([k, { original }]) => {
      const data = this._findRow(k);
      if (!data) return null;
      let values = data;
      if (this.opts.sendOnlyChangedFields) {
        values = {};
        this._setField(values, this.opts.keyField, this._getField(data, this.opts.keyField));
        Object.assign(values, this._diffRow(original, data));
      }
      return { key: k, data, values };
    }).filter(Boolean);
  }

  /**
   * Gửi toàn bộ thay đổi (batch). Thứ tự ưu tiên:
   *   1. dataSource.store.update(key, row) cho từng dòng (CustomStore)
   *   2. editAjax.updateUrl — PUT từng dòng
   *   3. opts.onRowsSaved(rows, 'update') — 1 lần cho cả lô
   *   4. opts.onRowSaved(row, 'update') — từng dòng
   * Thành công → xoá danh sách thay đổi. Lỗi → giữ lại để thử lưu lại.
   */
  saveChanges() {
    if (this._state.editingKey !== null) this._commitCellEdit();
    const changes = this.getChanges();
    if (!changes.length) return Promise.resolve([]);
    const rows   = changes.map(c => c.data);     // dòng đầy đủ (giữ trên grid)
    const values = changes.map(c => c.values);   // gửi API (theo sendOnlyChangedFields)
    const editAjax = this.opts.editAjax;

    let run;
    if (this._ds?.hasStore?.()) {
      run = () => Promise.all(changes.map(c => this._ds.updateRemote(c.key, c.values)));
    } else if (editAjax?.updateUrl) {
      run = () => Promise.all(changes.map(c => {
        const url = typeof editAjax.updateUrl === 'function' ? editAjax.updateUrl(c.values, c.data) : `${editAjax.updateUrl}/${c.key}`;
        return fetch(url, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', ...editAjax.headers },
          body: JSON.stringify(c.values),
        }).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json().catch(() => c.values); });
      }));
    } else if (typeof this.opts.onRowsSaved === 'function') {
      run = () => this.opts.onRowsSaved(values, 'update');
    } else {
      run = () => Promise.all(values.map(v => this.opts.onRowSaved?.(v, 'update')));
    }

    this._setLoading(true, this.opts.lang.saving || null);
    let result;
    try { result = run(); } catch (err) { result = Promise.reject(err); }
    return Promise.resolve(result)
      .then(res => {
        this._batchChanges.clear();
        this._applyAndRender();
        this._updateBatchToolbar();
        if (this._ds?.hasStore?.()) rows.forEach(r => this.opts.onRowSaved?.(r, 'update'));
        editAjax?.updateUrl && editAjax.onSuccess?.('update', rows);
        return res;
      })
      .catch(err => {
        if (editAjax?.updateUrl) editAjax.onError?.('update', err);
        this.opts.onError?.(err);
        throw err;
      })
      .finally(() => this._setLoading(false));
  }

  /** Huỷ mọi thay đổi chưa lưu (batch) — khôi phục dữ liệu gốc */
  cancelChanges() {
    if (this._state.editingKey !== null) this._cancelEdit();
    if (!this._batchChanges?.size) return;
    this._batchChanges.forEach(({ original }, k) => {
      const idx = this._state.allData.findIndex(r => String(this._getField(r, this.opts.keyField)) === k);
      if (idx !== -1) this._state.allData[idx] = original;
    });
    this._batchChanges.clear();
    this._applyAndRender();
    this._updateBatchToolbar();
  }

  _updateBatchToolbar() {
    const n = this._batchChanges?.size || 0;
    const saveBtn   = this._$toolbar.querySelector('[data-action="batch-save"]');
    const cancelBtn = this._$toolbar.querySelector('[data-action="batch-cancel"]');
    if (saveBtn) {
      saveBtn.style.display = n ? '' : 'none';
      saveBtn.textContent = `💾 ${this.opts.lang.saveChanges || 'Lưu thay đổi'} (${n})`;
    }
    if (cancelBtn) cancelBtn.style.display = n ? '' : 'none';
  }

  _isRowModified(key) { return !!this._batchChanges?.has(String(key)); }

  // ══════════════════════════════════════════════════════════
  // Row drag & drop
  // ══════════════════════════════════════════════════════════
  _canRowDrag() {
    return !!this.opts.allowRowDrag
      && !this._isRemoteOps()
      && !this._state.sort.length
      && this._state.editingKey === null
      && !this._state.newRowBuffer;
  }

  /** Thuộc tính thêm cho <tr> dữ liệu (draggable + class đã sửa) */
  _rowExtraAttrs(key) {
    return this._canRowDrag() ? ' draggable="true"' : '';
  }
  _rowExtraClass(key) {
    let cls = '';
    if (this._isRowModified(key)) cls += ' apx-row-modified';
    if (this._canRowDrag()) cls += ' apx-row-draggable';
    return cls;
  }

  _bindRowDrag() {
    const tbody = this._$tbody;
    let dragKey = null;
    const clearMarks = () => tbody.querySelectorAll('.apx-drop-before, .apx-drop-after')
      .forEach(el => el.classList.remove('apx-drop-before', 'apx-drop-after'));

    tbody.addEventListener('dragstart', e => {
      if (!this._canRowDrag()) return;
      const tr = e.target.closest?.('.apx-row[data-key]');
      if (!tr) return;
      dragKey = tr.dataset.key;
      tr.classList.add('apx-row-dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', dragKey); } catch (_) { /* IE */ }
    });
    tbody.addEventListener('dragover', e => {
      if (dragKey === null) return;
      const tr = e.target.closest('.apx-row[data-key]');
      if (!tr || tr.dataset.key === dragKey) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const r = tr.getBoundingClientRect();
      const after = e.clientY > r.top + r.height / 2;
      clearMarks();
      tr.classList.add(after ? 'apx-drop-after' : 'apx-drop-before');
    });
    tbody.addEventListener('dragleave', e => {
      if (!tbody.contains(e.relatedTarget)) clearMarks();
    });
    tbody.addEventListener('drop', e => {
      if (dragKey === null) return;
      const tr = e.target.closest('.apx-row[data-key]');
      e.preventDefault();
      if (tr && tr.dataset.key !== dragKey) {
        const after = tr.classList.contains('apx-drop-after');
        this.moveRow(dragKey, tr.dataset.key, after ? 'after' : 'before');
      }
      clearMarks();
    });
    tbody.addEventListener('dragend', () => {
      tbody.querySelector('.apx-row-dragging')?.classList.remove('apx-row-dragging');
      clearMarks();
      dragKey = null;
    });
  }

  /**
   * Di chuyển dòng `fromKey` tới trước/sau dòng `toKey` (local data).
   * Gọi opts.onRowReordered({ row, fromIndex, toIndex, data }).
   */
  moveRow(fromKey, toKey, position = 'before') {
    const data = this._state.allData;
    const keyOf = r => String(this._getField(r, this.opts.keyField));
    const from = data.findIndex(r => keyOf(r) === String(fromKey));
    if (from === -1) return false;
    const [row] = data.splice(from, 1);
    let to = data.findIndex(r => keyOf(r) === String(toKey));
    if (to === -1) { data.splice(from, 0, row); return false; }
    if (position === 'after') to += 1;
    data.splice(to, 0, row);
    // Giữ mảng dataSource gốc cùng thứ tự (refresh() đọc lại từ đây)
    if (Array.isArray(this.opts.dataSource) && this.opts.dataSource !== data) {
      this.opts.dataSource.splice(0, this.opts.dataSource.length, ...data);
    }
    this._applyAndRender();
    this.opts.onRowReordered?.({ row, fromIndex: from, toIndex: to, data: [...data] });
    return true;
  }
}
