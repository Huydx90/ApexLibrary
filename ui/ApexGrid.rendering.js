/**
 * ApexGrid v2.0 — ApexGrid.rendering.js
 * Mixin: render header/body/footer, frozen-column layout, filter chips.
 * Được gắn vào ApexGrid.prototype bởi ApexGrid.js (xem mixin() trong _gridUtils.js).
 */
import { DataSource } from '../core/DataSource.js';
import { TypeSystem }  from '../core/TypeSystem.js';
import { esc } from './_gridUtils.js';

export class ApexGridRenderingMixin {
  _buildFrozenLeftMap(frozenCols) {
    let leftPos = 0;
    const frozenLeftMap = new Map();
    frozenCols.forEach(col => {
      let width = 40;
      if (col.type === 'selection') width = 40;
      else if (col.type === 'rowNumber') width = 48;
      else if (col.type === 'action') width = 140;
      else if (col.width) width = typeof col.width === 'number' ? col.width : parseInt(col.width, 10) || 100;
      frozenLeftMap.set(col.type === 'custom' ? col.field : col.type, leftPos);
      leftPos += width;
    });
    return { frozenLeftMap, lastFrozenIndex: frozenCols.length - 1 };
  }

  // ── Headers ────────────────────────────────────────────
  _renderHeaders() {
    const headerRow = this._$thead.querySelector('[data-role="header"]');
    const filterRow = this._$thead.querySelector('[data-role="filter"]');
    let hHtml = '', fHtml = '';

    // Get frozen and normal columns
    const { frozenCols, normalCols } = this._getFrozenColumns();

    // Calculate left positions for frozen columns (using shared helper)
    const { frozenLeftMap, lastFrozenIndex } = this._buildFrozenLeftMap(frozenCols);

    // Render frozen columns first (selection, row numbers, custom freeze)
    frozenCols.forEach((col, idx) => {
      const isLastFrozen = idx === lastFrozenIndex;
      const left = frozenLeftMap.get(col.type === 'custom' ? col.field : col.type);
      const lastFrozenClass = isLastFrozen ? ' apx-th-last-frozen' : '';
      
      if (col.type === 'selection') {
        const allChecked = this._state.displayData.length > 0
          && this._state.displayData.every(r =>
              this._state.selectedKeys.has(String(this._getField(r, this.opts.keyField)))
            );
        const someChecked = !allChecked
          && this._state.displayData.some(r =>
              this._state.selectedKeys.has(String(this._getField(r, this.opts.keyField)))
            );
        hHtml += `<th class="apx-th apx-th-sel apx-th-frozen${lastFrozenClass}" style="width:40px;text-align:center;left:${left}px">
          <input type="checkbox" class="apx-sel-all"
            ${allChecked ? 'checked' : ''}
            ${someChecked ? 'data-indeterminate="true"' : ''}>
        </th>`;
        fHtml += `<th class="apx-th-filter apx-th-frozen${lastFrozenClass}" style="left:${left}px"></th>`;
      } else if (col.type === 'rowNumber') {
        hHtml += `<th class="apx-th apx-th-rn apx-th-frozen${lastFrozenClass}" style="left:${left}px"><div class="apx-th-inner">#</div></th>`;
        fHtml += `<th class="apx-th-filter apx-th-frozen${lastFrozenClass}" style="left:${left}px"></th>`;
      } else if (col.type === 'action') {
        hHtml += `<th class="apx-th apx-th-actions apx-th-frozen${lastFrozenClass}" style="width:140px;left:${left}px"><div class="apx-th-inner">Thao tác</div></th>`;
        fHtml += `<th class="apx-th-filter apx-th-frozen${lastFrozenClass}" style="left:${left}px"></th>`;
      } else {
        // Custom frozen column
        const sortEntry = this._state.sort.find(s => s.field === col.field);
        const sortIdx   = this._state.sort.findIndex(s => s.field === col.field);
        const showBadge = this._state.sort.length > 1 && sortIdx !== -1;
        const sortIcon  = col.allowSort
          ? (sortEntry
            ? `<span class="apx-sort-active ${sortEntry.dir === 'asc' ? 'apx-sort-asc' : 'apx-sort-desc'}">${sortEntry.dir === 'asc' ? '▲' : '▼'}${showBadge ? `<sup class="apx-sort-order">${sortIdx + 1}</sup>` : ''}</span>`
            : '<span class="apx-sort-idle">⇅</span>')
          : '';
        const hasFilter = !!this._state.colCheckFilters[col.field];
        const filterBtn = col.allowFilterPopup
          ? `<button class="apx-filter-icon-btn${hasFilter ? ' apx-filter-active' : ''}"
               data-action="open-filter" data-field="${esc(col.field)}" title="Lọc: ${esc(col.caption)}">▾</button>`
          : '';
        const wStyle = col.width ? `width:${typeof col.width === 'number' ? col.width + 'px' : col.width}` : '';
        hHtml += `<th class="apx-th apx-th-frozen${lastFrozenClass}${col.allowSort ? ' apx-sortable' : ''}"
          data-field="${esc(col.field)}" style="${wStyle};left:${left}px"${col.allowSort ? ` title="Click để sắp xếp — giữ Shift để sắp xếp nhiều cột"` : ''}>
          <div class="apx-th-inner">
            <span class="apx-th-label">${esc(col.caption)}</span>
            ${sortIcon}${filterBtn}
          </div>
          ${this.opts.allowColumnResize ? `<div class="apx-col-resizer" data-field="${esc(col.field)}"></div>` : ''}
        </th>`;
        fHtml += col.allowFilter
          ? `<th class="apx-th-filter apx-th-frozen${lastFrozenClass}" style="left:${left}px">
              <input class="apx-col-filter" type="text" data-field="${esc(col.field)}"
                placeholder="${this.opts.lang.filterPlaceholder}"
                value="${esc(this._state.colFilters[col.field] || '')}">
            </th>`
          : `<th class="apx-th-filter apx-th-frozen${lastFrozenClass}" style="left:${left}px"></th>`;
      }
    });

    // Render normal columns
    normalCols.forEach(col => {
      const sortEntry = this._state.sort.find(s => s.field === col.field);
      const sortIdx   = this._state.sort.findIndex(s => s.field === col.field);
      const showBadge = this._state.sort.length > 1 && sortIdx !== -1;
      const sortIcon  = col.allowSort
        ? (sortEntry
          ? `<span class="apx-sort-active ${sortEntry.dir === 'asc' ? 'apx-sort-asc' : 'apx-sort-desc'}">${sortEntry.dir === 'asc' ? '▲' : '▼'}${showBadge ? `<sup class="apx-sort-order">${sortIdx + 1}</sup>` : ''}</span>`
          : '<span class="apx-sort-idle">⇅</span>')
        : '';

      const hasFilter = !!this._state.colCheckFilters[col.field];
      const filterBtn = col.allowFilterPopup
        ? `<button class="apx-filter-icon-btn${hasFilter ? ' apx-filter-active' : ''}"
             data-action="open-filter" data-field="${esc(col.field)}" title="Lọc: ${esc(col.caption)}">▾</button>`
        : '';

      const wStyle = col.width ? `width:${typeof col.width === 'number' ? col.width + 'px' : col.width}` : '';

      hHtml += `<th class="apx-th${col.allowSort ? ' apx-sortable' : ''}"
        data-field="${esc(col.field)}" style="${wStyle}"${col.allowSort ? ` title="Click để sắp xếp — giữ Shift để sắp xếp nhiều cột"` : ''}>
        <div class="apx-th-inner">
          <span class="apx-th-label">${esc(col.caption)}</span>
          ${sortIcon}${filterBtn}
        </div>
        ${this.opts.allowColumnResize ? `<div class="apx-col-resizer" data-field="${esc(col.field)}"></div>` : ''}
      </th>`;

      fHtml += col.allowFilter
        ? `<th class="apx-th-filter">
            <input class="apx-col-filter" type="text" data-field="${esc(col.field)}"
              placeholder="${this.opts.lang.filterPlaceholder}"
              value="${esc(this._state.colFilters[col.field] || '')}">
          </th>`
        : `<th class="apx-th-filter"></th>`;
    });

    // Render action column at the end if not frozen
    if (this.opts.allowEditing || this.opts.allowDeleting) {
      const actionIsFrozen = frozenCols.some(c => c.type === 'action');
      if (!actionIsFrozen) {
        hHtml += `<th class="apx-th apx-th-actions"><div class="apx-th-inner">Thao tác</div></th>`;
        fHtml += `<th class="apx-th-filter"></th>`;
      }
    }

    headerRow.innerHTML = hHtml;
    if (filterRow) filterRow.innerHTML = fHtml;

    // Column resize
    if (this.opts.allowColumnResize) this._bindColResize();

    // Sync frozen column positions from actual DOM after render
    this._syncFrozenPositions();
  }

  // ── Sync Frozen Positions from DOM ─────────────────────
  // Uses getBoundingClientRect() for sub-pixel accurate positions at any
  // zoom level. offsetLeft returns integer pixels (rounded), which creates
  // visible white gaps between sticky columns when zoom != 100%.
  // We compute each column's left relative to the scroll container so that
  // the CSS `left` value exactly matches where the browser places the cell.
  _syncFrozenPositions() {
    requestAnimationFrame(() => {
      const headerRow = this._$thead?.querySelector('.apx-header-row');
      if (!headerRow) return;

      const frozenThs = headerRow.querySelectorAll('.apx-th-frozen');
      if (!frozenThs.length) return;

      // Use the scroll container as our reference origin.
      // getBoundingClientRect gives viewport-relative coords; subtracting
      // the container's left gives scroll-container-relative coords — which
      // is exactly what `position:sticky; left:Xpx` needs.
      // Accumulate exact float widths left-to-right so each column's `left`
      // is the sum of all previous columns' rendered widths (no rounding).
      let accLeft = 0;
      const leftValues = [];

      frozenThs.forEach(th => {
        // Reset to auto so getBoundingClientRect reflects natural layout width
        th.style.left = accLeft + 'px';
        const rect = th.getBoundingClientRect();
        leftValues.push(accLeft);
        accLeft += rect.width; // float width — no rounding loss
      });

      // Apply precise left to header frozen cells
      frozenThs.forEach((th, i) => {
        th.style.left = leftValues[i] + 'px';
      });

      // Apply to filter row (same column order)
      const filterRow = this._$thead.querySelector('.apx-filter-row');
      if (filterRow) {
        filterRow.querySelectorAll('.apx-th-frozen').forEach((td, i) => {
          if (i < leftValues.length) td.style.left = leftValues[i] + 'px';
        });
      }

      // Apply to all body rows
      this._$tbody.querySelectorAll('.apx-row').forEach(row => {
        row.querySelectorAll('.apx-td-frozen').forEach((td, i) => {
          if (i < leftValues.length) td.style.left = leftValues[i] + 'px';
        });
      });
    });
  }

  // ── Get Frozen Columns ─────────────────────────────────
  _getFrozenColumns() {
    const frozenCols = [];
    const normalCols = [];

    // 1. Selection column (if enabled and freezeSelection is true) - FIRST
    if (this.opts.allowSelection && this.opts.freezeSelection !== false) {
      frozenCols.push({ type: 'selection' });
    }

    // 2. Row number column (if enabled and freezeRowNumbers is true) - SECOND
    if (this.opts.showRowNumbers && this.opts.freezeRowNumbers !== false) {
      frozenCols.push({ type: 'rowNumber' });
    }

    // 3. Action column (if enabled and freezeActions is true) - THIRD (right after row number)
    if ((this.opts.allowEditing || this.opts.allowDeleting) && this.opts.freezeActions !== false) {
      frozenCols.push({ type: 'action' });
    }

    // 4. Custom columns with freeze: true - AFTER action column
    this._cols.forEach(col => {
      if (col.freeze) {
        frozenCols.push({ ...col, type: 'custom' });
      } else {
        normalCols.push(col);
      }
    });

    return { frozenCols, normalCols };
  }

  // ── Filter Chips ───────────────────────────────────────
  _renderFilterChips() {
    this._$chips.innerHTML = '';
    Object.entries(this._state.colCheckFilters).forEach(([field, valueSet]) => {
      const col = this._cols.find(c => c.field === field);
      if (!col) return;
      const count   = valueSet.size;
      const preview = [...valueSet].slice(0, 2).map(k => {
        if (k === '__null__') return '(Trống)';
        if (col.lookup?._resolved) return DataSource.getLookupDisplay(k, col.lookup);
        return k;
      }).join(', ') + (count > 2 ? ` +${count - 2}` : '');

      const chip = document.createElement('div');
      chip.className = 'apx-chip';
      chip.innerHTML = `
        <span class="apx-chip-label"><strong>${esc(col.caption)}</strong>: ${esc(preview)}</span>
        <button class="apx-chip-remove" data-field="${esc(field)}">×</button>`;
      this._$chips.appendChild(chip);
    });

    // Bộ lọc nâng cao (grid.applyFilter — từ QueryBuilder / AIParser)
    if (this._state.advFilter) {
      const chip = document.createElement('div');
      chip.className = 'apx-chip apx-chip-adv';
      chip.title = this._describeFilter(this._state.advFilter);
      chip.innerHTML = `
        <span class="apx-chip-label"><strong>${esc(this.opts.lang.advancedFilter || 'Bộ lọc')}</strong>: ${esc(chip.title)}</span>
        <button class="apx-chip-remove" data-adv="1">×</button>`;
      this._$chips.appendChild(chip);
    }

    this._$chips.querySelectorAll('.apx-chip-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.adv) { this.clearAdvancedFilter(); return; }
        delete this._state.colCheckFilters[btn.dataset.field];
        this._state.page = 1;
        this._requery();
        this._renderHeaders();
        this._renderFilterChips();
      });
    });
  }

  // ── Body ───────────────────────────────────────────────
  _renderBody() {
    const s = this._state;
    const tbody = this._$tbody;

    if (this._isVirtual() && s.displayData.length) return this._renderBodyVirtual();

    if (!s.displayData.length && !s.newRowBuffer) {
      tbody.innerHTML = `<tr class="apx-empty-row">
        <td colspan="${this._cols.length + 3}" class="apx-empty-cell">
          <div class="apx-empty-state">📭 ${this.opts.lang.noData}</div>
        </td>
      </tr>`;
      return;
    }

    let html = '';
    if (s.newRowBuffer) html += this._rowEditing(s.newRowBuffer, null, true);

    s.displayData.forEach((row, idx) => {
      const key       = this._getField(row, this.opts.keyField);
      const isEditing = s.editingKey !== null && String(s.editingKey) === String(key);
      const alt       = this.opts.rowAlternate && idx % 2 !== 0 ? ' apx-row-alt' : '';
      html += isEditing
        ? this._rowEditing(s.editBuffer, key, false)
        : this._rowData(row, key, idx, alt);
    });

    tbody.innerHTML = html;

    // _rowData()/_rowEditing() tính `left` cho các cột đóng băng (checkbox,
    // số thứ tự, thao tác...) bằng width GIẢ ĐỊNH cứng trong
    // _buildFrozenLeftMap() (vd action=140px), không phải width thật đã
    // render. Ở lần render đầu tiên, _renderHeaders() chạy sau đó tự gọi
    // _syncFrozenPositions() để đo width thật và sửa lại — nhưng các lần
    // sau (refresh(), phân trang, sau khi save/xóa dòng...) chỉ có
    // _renderBody() chạy, không có bước sửa này, khiến body dùng lại width
    // giả định trong khi header vẫn giữ giá trị đã đo đúng từ trước —
    // lệch nhau, cột thao tác bị đẩy lệch phải và đè lên cột kế bên trên
    // màn hình hẹp (nơi width thật < width giả định). Gọi lại ở đây để mọi
    // lần render body đều đồng bộ theo width thật, không riêng lần đầu.
    this._syncFrozenPositions();
  }

  // Resolve opts.rowClassName(row, key, idx) into a leading-space class string, or ''
  _getRowClassName(row, key, idx) {
    if (typeof this.opts.rowClassName !== 'function') return '';
    try {
      const cls = this.opts.rowClassName(row, key, idx);
      return cls ? ' ' + esc(String(cls)) : '';
    } catch (err) {
      return '';
    }
  }

  // Resolve opts.rowStyle(row, key, idx) — accepts a CSS string or a style
  // object ({ backgroundColor: '#e6ffed' } -> "background-color:#e6ffed;").
  // Returns { attr, bg }: `attr` is a ready-to-use ` style="..."` string (or
  // ''), and `bg` is the extracted background color value (if any), used to
  // force the same color onto frozen cells that would otherwise stay white.
  _getRowStyleInfo(row, key, idx) {
    if (typeof this.opts.rowStyle !== 'function') return { attr: '', bg: null };
    let val;
    try {
      val = this.opts.rowStyle(row, key, idx);
    } catch (err) {
      return { attr: '', bg: null };
    }
    if (!val) return { attr: '', bg: null };

    let css = '';
    let bg = null;
    if (typeof val === 'string') {
      css = val;
      const m = /(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i.exec(val);
      if (m) bg = m[1].trim();
    } else if (typeof val === 'object') {
      css = Object.entries(val)
        .filter(([, v]) => v !== null && v !== undefined && v !== '')
        .map(([k, v]) => `${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}:${v}`)
        .join(';');
      bg = val.backgroundColor || val.background || null;
    }
    return { attr: css ? ` style="${esc(css)}"` : '', bg };
  }

  _rowData(row, key, idx, altClass) {
    let cells = '';

    // Get frozen and normal columns
    const { frozenCols, normalCols } = this._getFrozenColumns();

    // Calculate left positions for frozen columns (using shared helper)
    const { frozenLeftMap, lastFrozenIndex } = this._buildFrozenLeftMap(frozenCols);

    // Calculate actual row number (1-based index across all pages)
    const rowNumber = (this._state.page - 1) * this._state.pageSize + idx + 1;

    // Conditional row formatting: rowClassName + rowStyle (both optional).
    // rowStyle accepts a CSS string OR a style object; either is escaped and
    // safe against a throwing callback (falls back to no styling on error).
    const extraRowClass = this._getRowClassName(row, key, idx);
    const { attr: rowStyleAttr, bg: rowBg } = this._getRowStyleInfo(row, key, idx);

    // Frozen columns (selection/row-number/action/custom-frozen) paint their
    // own opaque background with `!important` in theme.css so their sticky
    // positioning stays readable while scrolling. That background sits on
    // top of the <tr>'s background, so a plain rowStyle color would only be
    // visible on the non-frozen columns. When rowStyle resolves a background
    // color, we re-apply it to each frozen <td> as `!important` inline style
    // (the only thing that can outrank an `!important` stylesheet rule) so
    // the conditional color shows across the whole row, not just part of it.
    const frozenBgAttr = rowBg ? `background:${rowBg} !important;` : '';

    // Render frozen cells first
    frozenCols.forEach((col, frozenIdx) => {
      const isLastFrozen = frozenIdx === lastFrozenIndex;
      const left = frozenLeftMap.get(col.type === 'custom' ? col.field : col.type);
      const lastFrozenClass = isLastFrozen ? ' apx-td-last-frozen' : '';
      
      if (col.type === 'selection') {
        const isSelected = this._state.selectedKeys.has(String(key));
        cells += `<td class="apx-td apx-td-sel apx-td-frozen${lastFrozenClass}" style="text-align:center;width:40px;left:${left}px;${frozenBgAttr}">
          <input type="checkbox" class="apx-sel-row" data-key="${esc(String(key))}"
            ${isSelected ? 'checked' : ''}>
        </td>`;
      } else if (col.type === 'rowNumber') {
        cells += `<td class="apx-td apx-td-rn apx-td-frozen${lastFrozenClass}" style="left:${left}px;${frozenBgAttr}">${rowNumber}</td>`;
      } else if (col.type === 'action') {
        cells += `<td class="apx-td apx-td-actions apx-td-frozen${lastFrozenClass}" style="width:140px;left:${left}px;${frozenBgAttr}">
          ${this.opts.allowEditing  ? `<button class="apx-act-btn apx-act-edit"   data-action="edit"   data-key="${esc(String(key))}">✏ ${this.opts.lang.edit}</button>` : ''}
          ${this.opts.allowDeleting ? `<button class="apx-act-btn apx-act-delete" data-action="delete" data-key="${esc(String(key))}">🗑 ${this.opts.lang.delete}</button>` : ''}
        </td>`;
      } else {
        // Custom frozen column
        const raw = this._getField(row, col.field);
        let display;
        if (col.cellTemplate) {
          display = col.cellTemplate(raw, row);
        } else if (col.editorType === 'checkbox' || col.dataType === 'checkbox') {
          const checked = raw === true || raw === 'true' || raw === 1;
          display = `<input type="checkbox" class="apx-cell-checkbox" data-field="${esc(col.field)}" ${checked ? 'checked' : ''} disabled>`;
        } else if (col.lookup?._resolved) {
          display = esc(String(DataSource.getLookupDisplay(raw, col.lookup) ?? ''));
        } else {
          display = TypeSystem.formatValue(raw, col.dataType, { currency: col.currency, format: col.format });
        }
        cells += `<td class="apx-td apx-td-${col.dataType} ${col.cssClass} apx-td-frozen${lastFrozenClass}"
          style="text-align:${col.align};left:${left}px;${frozenBgAttr}" data-field="${esc(col.field)}">${display}</td>`;
      }
    });

    // Render normal cells
    normalCols.forEach(col => {
      const raw = this._getField(row, col.field);
      let display;

      if (col.cellTemplate) {
        display = col.cellTemplate(raw, row);
      } else if (col.editorType === 'checkbox' || col.dataType === 'checkbox') {
        const checked = raw === true || raw === 'true' || raw === 1;
        display = `<input type="checkbox" class="apx-cell-checkbox" data-field="${esc(col.field)}" ${checked ? 'checked' : ''} disabled>`;
      } else if (col.lookup?._resolved) {
        display = esc(String(DataSource.getLookupDisplay(raw, col.lookup) ?? ''));
      } else {
        display = TypeSystem.formatValue(raw, col.dataType, { currency: col.currency, format: col.format });
      }

      cells += `<td class="apx-td apx-td-${col.dataType} ${col.cssClass}"
        style="text-align:${col.align}" data-field="${esc(col.field)}">${display}</td>`;
    });

    return `<tr class="apx-row${altClass}${extraRowClass}${this._rowExtraClass(key)}"${rowStyleAttr}${this._rowExtraAttrs(key)} data-key="${esc(String(key))}">${cells}</tr>`;
  }

  _rowEditing(buffer, key, isNew) {
    let cells = '';

    // Get frozen and normal columns (same as _rowData)
    const { frozenCols, normalCols } = this._getFrozenColumns();

    // Calculate cumulative left positions for frozen cells (using shared helper)
    const { frozenLeftMap, lastFrozenIndex } = this._buildFrozenLeftMap(frozenCols);

    // Render frozen cells first
    frozenCols.forEach((col, idx) => {
      const isLastFrozen = idx === lastFrozenIndex;
      const left = frozenLeftMap.get(col.type === 'custom' ? col.field : col.type);
      const lastFrozenClass = isLastFrozen ? ' apx-td-last-frozen' : '';
      
      if (col.type === 'selection') {
        cells += `<td class="apx-td apx-td-sel apx-td-frozen${lastFrozenClass}" style="text-align:center;width:40px;left:${left}px"></td>`;
      } else if (col.type === 'rowNumber') {
        cells += `<td class="apx-td apx-td-rn apx-td-frozen${lastFrozenClass}" style="left:${left}px">${isNew ? '★' : ''}</td>`;
      } else if (col.type === 'action') {
        const kAttr = key !== null ? `data-key="${esc(String(key))}"` : 'data-key=""';
        const saveAct  = isNew ? 'save-new' : 'save-edit';
        const cancelAct= isNew ? 'cancel-new' : 'cancel-edit';
        cells += `<td class="apx-td apx-td-actions apx-td-frozen${lastFrozenClass}" style="left:${left}px">
          <button class="apx-act-btn apx-act-save" data-action="${saveAct}" ${kAttr}>✓ ${this.opts.lang.save}</button>
          <button class="apx-act-btn apx-act-cancel" data-action="${cancelAct}">✕ ${this.opts.lang.cancel}</button>
        </td>`;
      } else {
        // Custom frozen column editor
        const val = this._getField(buffer, col.field) ?? '';
        let editor;
        if (!this._isColEditable(col, isNew)) {
          editor = `<span class="apx-cell-ro">${TypeSystem.formatValue(val, col.dataType, { format: col.format })}</span>`;
        } else if (col.editorType === 'checkbox') {
          editor = `<input type="checkbox" class="apx-editor apx-ed-check" data-field="${esc(col.field)}" ${val ? 'checked' : ''}>`;
        } else if (col.lookup?.multiSelect && col.lookup?._resolved) {
          // PHẢI đứng trước nhánh lookup?._resolved bên dưới — nếu không nó
          // sẽ luôn khớp trước và render <select> đơn (cùng bug đã gặp ở
          // ApexGrid.editing.js). Dùng lại cơ chế .apx-multi-combo sẵn có,
          // được mount thành ComboBox multiSelect thật trong _mountMultiEditors.
          const containerId = `apx-ms-${col.field}-${isNew ? 'new' : key}`;
          const initialVal = Array.isArray(val) ? val : (val ? [val] : []);
          editor = `<div id="${containerId}" class="apx-multi-combo" data-field="${esc(col.field)}" data-initial="${esc(JSON.stringify(initialVal))}" style="min-width:120px"></div>`;
        } else if (col.lookup?._resolved) {
          const vExpr = col.lookup._vExpr || 'id';
          const dExpr = col.lookup._dExpr || 'name';
          let displayField = dExpr;
          if (!col.lookup._resolved[0]?.[dExpr]) {
            const possibleFields = ['name', 'Name', 'value', 'Value', 'description', 'Description', 'text', 'Text'];
            for (const field of possibleFields) {
              if (col.lookup._resolved[0]?.[field] !== undefined) { displayField = field; break; }
            }
          }
          let valueField = vExpr;
          if (!col.lookup._resolved[0]?.[vExpr]) {
            const possibleFields = ['id', 'Id', 'ID', 'value', 'Value', 'key', 'Key'];
            for (const field of possibleFields) {
              if (col.lookup._resolved[0]?.[field] !== undefined) { valueField = field; break; }
            }
          }
          let opts = `<option value="">${esc(col.lookup.placeholder || '—')}</option>`;
          opts += col.lookup._resolved.map(item =>
            `<option value="${esc(String(item[valueField]))}"${String(val)===String(item[valueField])?' selected':''}>${esc(String(item[displayField]))}</option>`
          ).join('');
          editor = `<select class="apx-editor apx-ed-sel" data-field="${esc(col.field)}">${opts}</select>`;
        } else {
          const t = (col.editorType === 'number' || col.dataType === 'number' || col.dataType === 'currency') ? 'number' : col.editorType === 'date' ? 'date' : 'text';
          const raw = (t === 'date' && val) ? new Date(val).toISOString().split('T')[0] : val;
          editor = `<input type="${t}" class="apx-editor apx-ed-input" data-field="${esc(col.field)}" value="${esc(String(raw ?? ''))}">`;
        }
        cells += `<td class="apx-td apx-td-editing apx-td-frozen${lastFrozenClass}" style="left:${left}px">${editor}</td>`;
      }
    });

    // Render normal cells
    normalCols.forEach(col => {
      const val  = this._getField(buffer, col.field) ?? '';
      let editor;

      if (!this._isColEditable(col, isNew)) {
        editor = `<span class="apx-cell-ro">${TypeSystem.formatValue(val, col.dataType, { format: col.format })}</span>`;
      } else if (col.editTemplate) {
        editor = col.editTemplate(val, buffer);
      } else if (col.lookup?.multiSelect && col.lookup?._resolved) {
        // Cùng lý do như nhánh cột frozen ở trên: phải đứng trước
        // col.lookup?._resolved để không bị nhánh single-select nuốt mất.
        const containerId = `apx-ms-${col.field}-${isNew ? 'new' : key}`;
        const initialVal = Array.isArray(val) ? val : (val ? [val] : []);
        editor = `<div id="${containerId}" class="apx-multi-combo" data-field="${esc(col.field)}" data-initial="${esc(JSON.stringify(initialVal))}" style="min-width:120px"></div>`;
      } else if (col.lookup?._resolved) {
        const vExpr = col.lookup._vExpr || 'id';
        const dExpr = col.lookup._dExpr || 'name';
        const allowClear = col.lookup.allowClear !== false;
        const placeholder = col.lookup.placeholder || '— Select —';
        
        let displayField = dExpr;
        if (!col.lookup._resolved[0]?.[dExpr]) {
          const possibleFields = ['name', 'Name', 'value', 'Value', 'description', 'Description', 'text', 'Text'];
          for (const field of possibleFields) {
            if (col.lookup._resolved[0]?.[field] !== undefined) { displayField = field; break; }
          }
        }
        
        let valueField = vExpr;
        if (!col.lookup._resolved[0]?.[vExpr]) {
          const possibleFields = ['id', 'Id', 'ID', 'value', 'Value', 'key', 'Key'];
          for (const field of possibleFields) {
            if (col.lookup._resolved[0]?.[field] !== undefined) { valueField = field; break; }
          }
        }
        
        let opts = `<option value="">${esc(placeholder)}</option>`;
        opts += col.lookup._resolved.map(item =>
          `<option value="${esc(String(item[valueField]))}"${String(val)===String(item[valueField])?' selected':''}>${esc(String(item[displayField]))}</option>`
        ).join('');
        
        const hasValue = val !== null && val !== undefined && val !== '';
        const clearBtn = allowClear && hasValue ? `<button type="button" class="apx-clear-btn" data-field="${esc(col.field)}" title="Clear">✕</button>` : '';
        editor = `<div class="apx-editor-wrapper" style="display:flex;align-items:center;gap:4px;">
          <select class="apx-editor apx-ed-sel" data-field="${esc(col.field)}">${opts}</select>
          ${clearBtn}
        </div>`;
      } else if (col.editorType === 'checkbox') {
        editor = `<input type="checkbox" class="apx-editor apx-ed-check" data-field="${esc(col.field)}" ${val ? 'checked' : ''}>`;
      } else if (col.editorType === 'multiselect') {
        const containerId = `apx-ms-${col.field}-${isNew ? 'new' : key}`;
        const initialVal = Array.isArray(val) ? val : (val ? [val] : []);
        editor = `<div id="${containerId}" 
                     class="apx-multi-combo" 
                     data-field="${esc(col.field)}"
                     data-initial="${esc(JSON.stringify(initialVal))}"
                     style="min-width:120px"></div>`;
      } else if (col.editorType === 'tagbox') {
        // Placeholder — được mount thành TagBox thật sau khi hàng đã có trong DOM
        // (xem _mountRichEditors trong ApexGrid.editing.js). Thay editCellTemplate
        // + dxTagBox của DevExpress.
        const containerId = `apx-tb-${col.field}-${isNew ? 'new' : key}`;
        const initialVal = Array.isArray(val) ? val : (val ? [val] : []);
        editor = `<div id="${containerId}"
                     class="apx-rich-editor"
                     data-editor-type="tagbox"
                     data-field="${esc(col.field)}"
                     data-initial="${esc(JSON.stringify(initialVal))}"
                     style="min-width:140px"></div>`;
      } else if (col.editorType === 'autocomplete') {
        // Placeholder — mount thành AutoComplete thật. Thay editCellTemplate
        // + dxAutocomplete của DevExpress.
        const containerId = `apx-ac-${col.field}-${isNew ? 'new' : key}`;
        editor = `<div id="${containerId}"
                     class="apx-rich-editor"
                     data-editor-type="autocomplete"
                     data-field="${esc(col.field)}"
                     data-initial="${esc(JSON.stringify(val ?? null))}"
                     style="min-width:140px"></div>`;
      } else {
        const t   = (col.editorType === 'number' || col.dataType === 'number' || col.dataType === 'currency') ? 'number' : col.editorType === 'date' ? 'date' : col.editorType === 'datetime-local' ? 'datetime-local' : 'text';
        const raw = (t === 'date' && val) ? new Date(val).toISOString().split('T')[0]
                  : (t === 'datetime-local' && val) ? new Date(val).toISOString().slice(0,16) : val;
        editor = `<input type="${t}" class="apx-editor apx-ed-input" data-field="${esc(col.field)}" value="${esc(String(raw))}">`;
      }

      cells += `<td class="apx-td apx-td-editing">${editor}</td>`;
    });

    const kAttr    = key !== null ? `data-key="${esc(String(key))}"` : 'data-key=""';
    const rowCls   = isNew ? 'apx-row apx-row-new' : 'apx-row apx-row-editing';

    return `<tr class="${rowCls}" ${kAttr}>${cells}</tr>`;
  }

  // ── Footer ─────────────────────────────────────────────
  _renderFooter() {
    const s      = this._state;
    const total  = s.totalRows;
    const pages  = Math.max(1, Math.ceil(total / s.pageSize));
    const start  = Math.min((s.page - 1) * s.pageSize + 1, total);
    const end    = Math.min(s.page * s.pageSize, total);
    const L      = this.opts.lang;
    const virtual = this._isVirtual();
    const sizeWrap = this.container.querySelector('.apx-pagesize-wrap');
    if (sizeWrap) sizeWrap.style.display = virtual ? 'none' : '';

    if (virtual) {
      this._$rowInfo.innerHTML = total > 0 ? `<strong>${total}</strong> ${L.rows}` : `0 ${L.rows}`;
      if (this.opts.allowSelection && s.selectedKeys.size > 0) {
        this._$rowInfo.innerHTML += ` &nbsp;·&nbsp; <strong style="color:var(--apx-primary)">✓ ${s.selectedKeys.size} đã chọn</strong>`;
      }
      this._$pager.innerHTML = '';
      return;
    }

    this._$rowInfo.innerHTML = total > 0
      ? `${L.showing} <strong>${start}</strong> ${L.to} <strong>${end}</strong> ${L.of} <strong>${total}</strong> ${L.rows}`
      : `0 ${L.rows}`;

    // Hiển thị count đã chọn
    if (this.opts.allowSelection && this._state.selectedKeys.size > 0) {
      const selCount = this._state.selectedKeys.size;
      this._$rowInfo.innerHTML += ` &nbsp;·&nbsp; <strong style="color:var(--apx-primary)">✓ ${selCount} đã chọn</strong>`;
    }

    if (!this.opts.showPager || pages <= 1) { this._$pager.innerHTML = ''; return; }

    const maxBtns = 7;
    let html = '';

    html += `<button class="apx-page-btn" data-page="1" ${s.page===1?'disabled':''} title="Trang đầu">${L.first}</button>`;
    html += `<button class="apx-page-btn" data-page="${s.page-1}" ${s.page===1?'disabled':''} title="Trước">${L.prev}</button>`;

    let lo = Math.max(1, s.page - Math.floor(maxBtns/2));
    let hi = Math.min(pages, lo + maxBtns - 1);
    if (hi - lo < maxBtns - 1) lo = Math.max(1, hi - maxBtns + 1);

    if (lo > 1) html += `<span class="apx-page-gap">…</span>`;
    for (let p = lo; p <= hi; p++) {
      html += `<button class="apx-page-btn${p===s.page?' apx-page-active':''}" data-page="${p}">${p}</button>`;
    }
    if (hi < pages) html += `<span class="apx-page-gap">…</span>`;

    html += `<button class="apx-page-btn" data-page="${s.page+1}" ${s.page>=pages?'disabled':''} title="Tiếp">${L.next}</button>`;
    html += `<button class="apx-page-btn" data-page="${pages}" ${s.page>=pages?'disabled':''} title="Cuối">${L.last}</button>`;

    this._$pager.innerHTML = html;
  }

  // ── Filter & Paginate ─────────────────────────────────
}
