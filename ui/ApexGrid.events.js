/**
 * ApexGrid v2.0 — ApexGrid.events.js
 * Mixin: bind sự kiện DOM (click/dblclick/change/sort), column resize, drag-pan.
 * Được gắn vào ApexGrid.prototype bởi ApexGrid.js (xem mixin() trong _gridUtils.js).
 */
import { debounce } from './_gridUtils.js';

export class ApexGridEventsMixin {
  _bindEvents() {
    // Re-sync frozen column positions when container is resized or browser
    // zoom changes (zoom fires a resize on the container via ResizeObserver).
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => {
        this._syncFrozenPositions();
      });
      this._resizeObserver.observe(this._$tableWrap);
    }

    // Virtual scroll / cell & batch editing / row drag (ApexGrid.modes.js)
    this._bindModeEvents();

    // Drag-to-Pan: bind once here (not on every header re-render) to avoid
    // stacking duplicate pointerdown/pointermove listeners on the persistent
    // table-wrap element, which was causing accidental click-swallowing
    // (e.g. sort-header clicks silently doing nothing after a few interactions).
    this._initDragPan();

    // Toolbar
    this._$toolbar.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'add')           this._startAdd();
      if (btn.dataset.action === 'refresh')       this.refresh();
      if (btn.dataset.action === 'export')        this.exportCSV();
      if (btn.dataset.action === 'delete-selected') this._startDeleteSelected();
      if (btn.dataset.action === 'column-chooser') this._openColumnChooser();
      if (btn.dataset.action === 'import-clipboard') this._openImportClipboard();
    });

    // Header: sort + filter popup
    this._$thead.addEventListener('click', e => {
      const filterBtn = e.target.closest('.apx-filter-icon-btn[data-action="open-filter"]');
      if (filterBtn) {
        e.stopPropagation();
        const col = this._cols.find(c => c.field === filterBtn.dataset.field);
        if (col) this._filterMgr.open(filterBtn, col);
        return;
      }
      // Thả chuột sau khi kéo đổi độ rộng cột sinh ra 1 click trên tiêu đề —
      // không được coi là bấm để sort (trước đây kéo cột = sort luôn cột đó)
      if (this._suppressHeaderClick) return;
      const th = e.target.closest('.apx-sortable');
      if (th && !e.target.closest('.apx-filter-icon-btn')) this._onSort(th.dataset.field, e.shiftKey || e.ctrlKey || e.metaKey);
    });

    // Column text filter (debounced)
    this._$thead.addEventListener('input', debounce(e => {
      const inp = e.target.closest('.apx-col-filter');
      if (!inp) return;
      this._state.colFilters[inp.dataset.field] = inp.value.trim();
      this._state.page = 1;
      this._requery();
    }, 300));

    // Body actions
    this._$tbody.addEventListener('click', e => this._onBodyClick(e));
    this._$tbody.addEventListener('dblclick', e => this._onBodyDblClick(e));
    this._$tbody.addEventListener('change', e => this._onEditorChange(e));
    this._$tbody.addEventListener('input',  e => this._onEditorChange(e));
    
    // Clear button for lookup columns with allowClear
    this._$tbody.addEventListener('click', e => {
      const clearBtn = e.target.closest('.apx-clear-btn');
      if (clearBtn) {
        const field = clearBtn.dataset.field;
        const select = clearBtn.parentElement.querySelector('.apx-ed-sel');
        if (select) {
          select.value = '';
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    });

    // Global search
    this._$searchInput?.addEventListener('input', debounce(e => {
      this._state.globalSearch = e.target.value.trim();
      this._state.page = 1;
      this._requery();
    }, 300));

    // Pager
    this._$pager.addEventListener('click', e => {
      const btn = e.target.closest('.apx-page-btn');
      if (btn && !btn.disabled) {
        this._state.page = parseInt(btn.dataset.page);
        this._requery();
      }
    });

    // Page size
    this._$pagesizeSel?.addEventListener('change', e => {
      this._state.pageSize = parseInt(e.target.value);
      this._state.page     = 1;
      this._stateMgr?.savePageSize(this._state.pageSize);
      this._requery();
    });

    // Dialog
    this._$backdrop.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'confirm-delete') {
        // Check if we're deleting selected rows or single row
        if (this._state.pendingDeleteSelectedRows) {
          this._executeDeleteSelected();
        } else {
          this._executeDelete();
        }
      }
      if (btn.dataset.action === 'cancel-delete')  this._closeDialog();
    });

    // Checkbox select all
    this._$thead.addEventListener('change', e => {
      const cb = e.target.closest('.apx-sel-all');
      if (!cb) return;
      if (cb.checked) {
        this._state.displayData.forEach(r =>
          this._state.selectedKeys.add(String(this._getField(r, this.opts.keyField)))
        );
      } else {
        this._state.displayData.forEach(r =>
          this._state.selectedKeys.delete(String(this._getField(r, this.opts.keyField)))
        );
      }
      this._renderBody();
      this._renderFooter();
      this._renderHeaders();
      this._updateHeaderCheckbox();
      this._updateDeleteSelectedButton();
      this.opts.onSelectionChanged?.(this.getSelectedRows());
    });

    // Checkbox từng row
    this._$tbody.addEventListener('change', e => {
      const cb = e.target.closest('.apx-sel-row');
      if (!cb) return;
      const key = cb.dataset.key;
      if (cb.checked) this._state.selectedKeys.add(key);
      else            this._state.selectedKeys.delete(key);
      this._renderHeaders();
      this._renderFooter();
      this._updateDeleteSelectedButton();
      this.opts.onSelectionChanged?.(this.getSelectedRows());
    });
  }

  // ── Row Click Event Handler (with dblclick suppression) ───────────
  _onBodyClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) {
      const row = e.target.closest('.apx-row[data-key]');
      if (!row) return;

      // Click thứ 1: lưu lại, chờ xem có click thứ 2 không (trong 250ms)
      if (this._clickTimer) {
        // Click thứ 2 đến trước timeout → sẽ là dblclick, bỏ qua single click
        clearTimeout(this._clickTimer);
        this._clickTimer = null;
        this._pendingClickEvent = null;
        return;
      }

      // Lưu pending event, chờ 250ms
      this._pendingClickEvent = e;
      this._clickTimer = setTimeout(() => {
        this._clickTimer = null;
        const savedEvent = this._pendingClickEvent;
        this._pendingClickEvent = null;
        // Chỉ fire onRowClick khi chắc chắn là single click
        if (savedEvent && this.opts.onRowClick) {
          const keyRow = savedEvent.target.closest('.apx-row[data-key]');
          if (keyRow) {
            this.opts.onRowClick(this._findRow(keyRow.dataset.key), savedEvent);
          }
        }
      }, 250);
      return;
    }

    const { action, key } = btn.dataset;

    // Guard against the same action+key firing twice in rapid succession
    // (fast double-tap on touch devices, or an accidental duplicate event) —
    // this was the root cause of edit/delete/filter dialogs appearing to
    // "flash open twice".
    const fireId = `${action}:${key}`;
    if (this._lastActionFireId === fireId && (performance.now() - (this._lastActionFireAt || 0)) < 400) {
      return;
    }
    this._lastActionFireId = fireId;
    this._lastActionFireAt = performance.now();

    // Nút ✏ luôn sửa cả dòng (kể cả khi editMode='cell'/'batch')
    if (action === 'edit')        { this._state.editingField = null; this._startEdit(key); }
    if (action === 'delete')      this._startDelete(key);
    if (action === 'save-edit')   this._saveEdit(key);
    if (action === 'cancel-edit') this._cancelEdit();
    if (action === 'save-new')    this._saveNew();
    if (action === 'cancel-new')  this._cancelNew();
  }

  _onBodyDblClick(e) {
    const row = e.target.closest('.apx-row[data-key]');
    if (!row) return;

    const key = row.dataset.key;

    // Clear pending single click timer (nếu có)
    if (this._clickTimer) {
      clearTimeout(this._clickTimer);
      this._clickTimer = null;
      this._pendingClickEvent = null;
    }

    // Toggle selection: nếu đang select thì unselect và ngược lại
    if (this.opts.allowSelection) {
      if (this._state.selectedKeys.has(String(key))) {
        // Đang selected → unselect
        this._state.selectedKeys.delete(String(key));
      } else {
        // Chưa selected → select
        this._state.selectedKeys.add(String(key));
      }
      this._renderBody();
      this._renderHeaders();
      this._renderFooter();
      this._updateDeleteSelectedButton();
      this.opts.onSelectionChanged?.(this.getSelectedRows());
    }

    // Fire double click event
    if (this.opts.onRowDblClick) {
      this.opts.onRowDblClick(this._findRow(key), e);
    }
  }

  _onEditorChange(e) {
    const ed = e.target.closest('[data-field]');
    if (!ed) return;
    const field = ed.dataset.field;
    const isNew = !!this._state.newRowBuffer && !!e.target.closest('.apx-row-new');
    const buf   = isNew ? this._state.newRowBuffer : this._state.editBuffer;
    if (!buf) return;

    let val;
    if (ed.type === 'checkbox') val = ed.checked;
    else if (ed.type === 'number') {
      if (ed.value === '') {
        // Giữ 0 cho cột number/currency, null cho các loại khác
        const col = this._cols.find(c => c.field === field);
        val = (col && ['number','currency'].includes(col.dataType)) ? 0 : null;
      } else {
        val = Number(ed.value);
      }
    }
    else val = ed.value;

    this._setField(buf, field, val);
    this._refreshCascadedFields(field);
    this.opts.onEditingFieldChanged?.(field, val, buf, false);
  }

  // additive = true → keep existing sort entries and add/toggle this field
  // (triggered by Shift/Ctrl+click, or always when opts.allowMultiSort is on)
  _onSort(field, additive = false) {
    const s       = this._state;
    const isMulti = additive || this.opts.allowMultiSort;
    const idx     = s.sort.findIndex(e => e.field === field);

    if (!isMulti) {
      // Single-sort mode: clicking any column resets sort to just this one
      if (idx === -1)                       s.sort = [{ field, dir: 'asc' }];
      else if (s.sort[idx].dir === 'asc')   s.sort = [{ field, dir: 'desc' }];
      else                                  s.sort = [];
    } else {
      // Multi-sort mode: toggle this field's direction, keep the others
      if (idx === -1)                       s.sort.push({ field, dir: 'asc' });
      else if (s.sort[idx].dir === 'asc')   s.sort[idx].dir = 'desc';
      else                                  s.sort.splice(idx, 1);
    }
    s.page = 1;
    this._stateMgr?.saveSort(s.sort);
    this._requery();
    this._renderHeaders();
  }

  // ── Data Load ──────────────────────────────────────────
  async refresh() {
    if (Array.isArray(this.opts.dataSource)) {
      this._ingestData(this.opts.dataSource, this.opts.dataSource.length, true);
      return;
    }
    // Mỗi lần refresh có 1 seq riêng; response về muộn của lần trước bị bỏ
    // qua để không đè kết quả mới (vd gõ tìm kiếm / bấm trang liên tục).
    const seq = this._refreshSeq = (this._refreshSeq || 0) + 1;
    this._setLoading(true);
    try {
      const remoteOps = this._isRemoteOps();
      const params = {
        skip:   (this._state.page - 1) * this._state.pageSize,
        take:   this._state.pageSize,
        search: this._state.globalSearch,
        filter: this._buildRemoteFilter(remoteOps),
        sort:   this._state.sort,
        requireTotalCount: true,
      };
      const { data, totalCount } = await this._ds.load(params);
      if (seq !== this._refreshSeq || this._destroyed) return;   // response cũ
      this._ingestData(data, totalCount, false);
    } catch (err) {
      if (seq === this._refreshSeq) this.opts.onError && this.opts.onError(err);
    } finally {
      if (seq === this._refreshSeq && !this._destroyed) this._setLoading(false);
    }
  }

  /**
   * Filter gửi lên server. Ô lọc text → 'contains'; khi remoteOperations
   * bật, bộ lọc checkbox (popup) cũng được gửi dưới dạng 'anyof' (trước
   * đây bị bỏ qua, chỉ lọc trên trang hiện tại ở client).
   */
  _buildRemoteFilter(includeCheckFilters) {
    const colType = f => this._cols.find(c => c.field === f)?.dataType;
    const rules = Object.entries(this._state.colFilters)
      .filter(([, v]) => v)
      .map(([field, v]) => ({ field, op: 'contains', value: v }));
    if (includeCheckFilters) {
      Object.entries(this._state.colCheckFilters).forEach(([field, set]) => {
        if (!set) return;
        const values = [...set].map(k => (k === '__null__' ? null : k));
        rules.push({ field, op: 'anyof', value: values, dataType: colType(field) });
      });
      // Bộ lọc nâng cao (applyFilter) — gửi như 1 nhóm lồng { logic, rules }
      if (this._state.advFilter) rules.push(JSON.parse(JSON.stringify(this._state.advFilter)));
    }
    return rules;
  }

  _bindColResize() {
    this.container.querySelectorAll('.apx-col-resizer').forEach(handle => {
      let startX, startW, th;
      const onMouseMove = e => {
        const newW = Math.max(60, startW + e.clientX - startX);
        th.style.width = newW + 'px';
      };
      const onMouseUp = () => {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        // Chặn click sinh ra ngay sau lần thả chuột này (xem handler click thead)
        this._suppressHeaderClick = true;
        setTimeout(() => { this._suppressHeaderClick = false; }, 0);
        // Ghi độ rộng mới vào định nghĩa cột → lần render header sau vẫn giữ
        const field = th.dataset.field;
        const col = field && this._cols.find(c => c.field === field);
        if (col) col.width = th.offsetWidth;
        const widths = {};
        this.container.querySelectorAll('.apx-th[data-field]').forEach(t => {
          widths[t.dataset.field] = t.offsetWidth;
        });
        this._stateMgr?.saveColumnWidths(widths);
      };
      handle.addEventListener('mousedown', e => {
        e.stopPropagation();
        th     = handle.closest('th');
        startX = e.clientX;
        startW = th.offsetWidth;
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
      });
    });
  }

  _initDragPan() {
    const wrap = this._$tableWrap;
    let isPanning   = false;
    let startX      = 0;
    let startY      = 0;
    let scrollLeft0 = 0;
    let scrollTop0  = 0;
    let pointerId   = null;
    let moved       = false;       // track if actual movement happened
    let THRESHOLD   = 4;           // px — ignore tiny wobbles
    let velX = 0, velY = 0;        // for momentum
    let lastX = 0, lastY = 0;
    let rafId = null;

    const startMomentum = () => {
      const friction = 0.88;
      const tick = () => {
        if (Math.abs(velX) < 0.5 && Math.abs(velY) < 0.5) return;
        wrap.scrollLeft += velX;
        wrap.scrollTop  += velY;
        velX *= friction;
        velY *= friction;
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    };

    wrap.addEventListener('pointerdown', e => {
      // Only primary button (left-click) or touch; skip on interactive elements
      if (e.button > 0) return;
      const tag = e.target.tagName;
      if (['INPUT','SELECT','BUTTON','TEXTAREA','A'].includes(tag)) return;
      if (e.target.closest('[data-action],[data-role="resizer"],.apx-col-resizer,.apx-filter-icon-btn,.apx-sel-cb,.apx-sel-all')) return;
      // Dòng kéo-thả được (allowRowDrag) → để HTML5 drag & drop xử lý
      if (e.target.closest('tr[draggable="true"]')) return;

      cancelAnimationFrame(rafId);
      isPanning   = true;
      moved       = false;
      pointerId   = e.pointerId;
      startX      = e.clientX;
      startY      = e.clientY;
      lastX       = e.clientX;
      lastY       = e.clientY;
      scrollLeft0 = wrap.scrollLeft;
      scrollTop0  = wrap.scrollTop;
      velX = velY = 0;
      // KHÔNG setPointerCapture ở đây: capture ngay từ pointerdown khiến
      // sự kiện click sau đó có target là .apx-table-wrap thay vì ô được
      // bấm → onRowClick / dblclick chọn dòng / sửa ô không bao giờ chạy
      // khi bấm chuột thật. Chỉ capture khi đã thực sự kéo (pointermove).
    }, { passive: false });

    wrap.addEventListener('pointermove', e => {
      if (!isPanning || e.pointerId !== pointerId) return;

      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!moved && Math.abs(dx) < THRESHOLD && Math.abs(dy) < THRESHOLD) return;
      if (!moved) {
        // Bắt đầu kéo thật → giờ mới capture pointer và tắt cuộn native
        try { wrap.setPointerCapture(e.pointerId); } catch (_) { /* pointer đã nhả */ }
        wrap.style.touchAction = 'none';
        wrap.classList.add('apx-panning');
      }
      moved = true;

      wrap.scrollLeft = scrollLeft0 - dx;
      wrap.scrollTop  = scrollTop0  - dy;

      // track velocity for momentum
      velX = lastX - e.clientX;
      velY = lastY - e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;

      e.preventDefault();
    }, { passive: false });

    const endPan = e => {
      if (!isPanning || e.pointerId !== pointerId) return;
      isPanning = false;
      // Restore native scroll so mouse wheel vertical still works after pan
      wrap.style.touchAction = '';
      wrap.classList.remove('apx-panning');

      if (moved) {
        startMomentum();
        // Swallow the subsequent click so sort/row-click don't fire
        wrap.addEventListener('click', stopClick, { capture: true, once: true });
      }
    };

    const stopClick = e => { e.stopPropagation(); };

    wrap.addEventListener('pointerup',     endPan);
    wrap.addEventListener('pointercancel', endPan);
  }

  // ── Export CSV ─────────────────────────────────────────
}
