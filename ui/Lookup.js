/**
 * ApexGrid v2.0 — Lookup.js
 * Picker dạng popup toàn màn hình nhỏ (không phải dropdown inline như
 * ComboBox) — bấm vào ô hiển thị sẽ mở 1 ApexPopup có ô tìm kiếm + danh
 * sách, chọn xong bấm "Xong". Phù hợp danh sách dài hoặc màn hình mobile
 * hẹp. Thay dxLookup.
 *
 * Usage:
 *   new Lookup('#lookup1', {
 *     dataSource: 'GetAgv',
 *     valueExpr: 'name', displayExpr: 'name',
 *     value: null,
 *     multiSelect: false,
 *     searchEnabled: true,
 *     title: 'Chọn AGV',
 *     placeholder: 'Chọn AGV...',
 *     onValueChanged: (e) => console.log(e.value),
 *   });
 *
 * DevExpress → Apex:
 *   $(sel).dxLookup(opts)   → new Lookup(sel, opts)
 *   opts.title              → title của popup (giữ nguyên tên)
 *   opts.pageLoadMode       → không cần, Lookup luôn tải hết dataSource 1 lần
 *                              (giống ComboBox) — dùng ComboBox nếu cần ảo hoá
 *                              danh sách cực lớn.
 */
import { DataSource } from '../core/DataSource.js';
import { ApexPopup }  from './ApexPopup.js';

const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

export class Lookup {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      dataSource: [],
      valueExpr: 'value',
      displayExpr: 'name',
      value: null,
      multiSelect: false,
      searchEnabled: true,
      title: 'Chọn',
      placeholder: 'Chọn...',
      searchPlaceholder: 'Tìm kiếm...',
      doneText: 'Xong',
      clearText: 'Xóa',
      showClearButton: true,
      disabled: false,
      onValueChanged: null,
      ...opts,
    };
    this._value = this.opts.multiSelect
      ? (Array.isArray(this.opts.value) ? [...this.opts.value] : [])
      : (this.opts.value ?? null);
    this._items = [];
    this._filtered = [];
    this._pendingValue = this._value; // giá trị đang chọn trong popup, chưa "Xong"
    this._build();
    this._loadItems();
  }

  async _loadItems(force = false) {
    this._items = await DataSource.resolveLookup({
      dataSource: this.opts.dataSource,
      valueExpr: this.opts.valueExpr,
      displayExpr: this.opts.displayExpr,
    }, { force });
    this._updateDisplay();
  }

  _build() {
    this.el.innerHTML = `
      <div class="apx-input-group apx-lookup-group">
        <input class="apx-input apx-lookup-input" type="text" readonly
          placeholder="${esc(this.opts.placeholder)}"
          ${this.opts.disabled ? 'disabled' : ''}>
        <div class="apx-input-icons">
          <button type="button" class="apx-icon-btn apx-clear-btn apx-lookup-clear" style="display:none" title="Xóa">✕</button>
          <button type="button" class="apx-icon-btn apx-picker-btn apx-lookup-toggle" title="Mở">▾</button>
        </div>
      </div>`;
    this._$input = this.el.querySelector('.apx-lookup-input');
    this._$group = this.el.querySelector('.apx-lookup-group');
    this._$clear = this.el.querySelector('.apx-lookup-clear');

    const openHandler = () => { if (!this.opts.disabled) this._openPicker(); };
    this._$input.addEventListener('click', openHandler);
    this.el.querySelector('.apx-lookup-toggle').addEventListener('click', openHandler);
    this._$clear.addEventListener('click', (e) => { e.stopPropagation(); this.setValue(this.opts.multiSelect ? [] : null); });
  }

  _displayFor(val) {
    const item = this._items.find(i => String(i[this.opts.valueExpr]) === String(val));
    return item ? item[this.opts.displayExpr] : val;
  }

  _updateDisplay() {
    if (!this._$input) return;
    let text = '';
    if (this.opts.multiSelect) {
      const vals = this._value || [];
      text = vals.length ? `Đã chọn ${vals.length}: ${vals.map(v => this._displayFor(v)).join(', ')}` : '';
    } else {
      text = this._value != null ? (this._displayFor(this._value) ?? '') : '';
    }
    this._$input.value = text;
    this._$clear.style.display = (this.opts.showClearButton && (this.opts.multiSelect ? (this._value || []).length : this._value != null)) ? '' : 'none';
  }

  _openPicker() {
    // Đang mở rồi → không tạo thêm popup (trước đây mỗi lần gọi đều tạo 1
    // ApexPopup mới, nên sự kiện mở chạy 2 lần sẽ chồng 2 dialog lên nhau)
    if (this._activePopup) {
      if (this._activePopup._visible) return;
      this._activePopup.dispose();
      this._activePopup = null;
    }
    this._pendingValue = this.opts.multiSelect ? [...(this._value || [])] : this._value;
    this._filtered = [...this._items];

    // Reload dataSource mỗi lần mở picker nếu là nguồn động (URL/hàm) —
    // đảm bảo luôn lấy dữ liệu mới nhất, không dùng lại cache/kết quả cũ.
    // Mảng tĩnh (vd: option list cascade đã tính sẵn) thì bỏ qua.
    if (this.opts.reloadOnOpen !== false && this.opts.dataSource != null && !Array.isArray(this.opts.dataSource)) {
      this._loadItems(true).then(() => {
        this._filtered = [...this._items];
        if (this._activePopup) this._renderPicker(this._activePopup._contentEl, this._activePopup);
      });
    }

    // KHAI BÁO TRƯỚC bằng `let` (không gán ngay) — ApexPopup._build() gọi
    // contentTemplate/toolbarItems[].onClick ĐỒNG BỘ ngay trong constructor
    // (trước khi "new ApexPopup(...)" trả về), nên nếu dùng `const popup =
    // new ApexPopup(...)` thì các closure bên dưới tham chiếu `popup` sẽ rơi
    // vào TDZ → "Cannot access 'popup' before initialization". Đây là bug
    // đã gặp và fix trước đó — quay lại 1 lần nữa ở đây, giữ nguyên cách
    // fix cũ (let + gán sau) để tránh tái diễn.
    let popup;
    popup = new ApexPopup(document.createElement('div'), {
      width: 380,
      height: 480,
      title: this.opts.title,
      showTitle: true,
      dragEnabled: false,
      closeOnOutsideClick: true,
      contentTemplate: (container) => this._renderPicker(container, popup),
      toolbarItems: [
        { toolbar: 'bottom', location: 'before', text: this.opts.clearText, onClick: () => {
          this._pendingValue = this.opts.multiSelect ? [] : null;
          this._renderPicker(popup._contentEl, popup);
        }},
        { toolbar: 'bottom', location: 'after', text: this.opts.doneText, onClick: () => {
          this.setValue(this._pendingValue);
          popup.hide();
          popup.dispose();
        }},
      ],
      // Đóng bằng cách nào (Xong, ×, Esc, bấm ra ngoài) cũng gỡ popup khỏi
      // DOM — trước đây chỉ ẩn, mỗi lần mở để lại 1 overlay trong <body>.
      onHidden: () => {
        if (this._activePopup === popup) this._activePopup = null;
        popup.dispose();
      },
    });
    this._activePopup = popup;
    popup.show();
  }

  _renderPicker(container, popup) {
    container.innerHTML = `
      ${this.opts.searchEnabled ? `<input type="text" class="apx-input apx-lookup-search" placeholder="${esc(this.opts.searchPlaceholder)}">` : ''}
      <div class="apx-lookup-list-wrap"><div class="apx-lookup-list"></div></div>`;
    const listEl = container.querySelector('.apx-lookup-list');
    const renderList = () => {
      listEl.innerHTML = this._filtered.map(item => {
        const val = item[this.opts.valueExpr];
        const text = item[this.opts.displayExpr];
        const selected = this.opts.multiSelect
          ? this._pendingValue.some(v => String(v) === String(val))
          : String(this._pendingValue) === String(val);
        return `<div class="apx-lookup-item${selected ? ' apx-lookup-selected' : ''}" data-value="${esc(String(val))}">
          ${this.opts.multiSelect ? `<span class="apx-lookup-cb">${selected ? '✓' : ''}</span>` : ''}
          <span>${esc(text)}</span>
        </div>`;
      }).join('') || `<div class="apx-lookup-empty">Không có dữ liệu</div>`;
    };
    renderList();

    listEl.addEventListener('click', (e) => {
      const row = e.target.closest('.apx-lookup-item');
      if (!row) return;
      const val = row.dataset.value;
      const item = this._items.find(i => String(i[this.opts.valueExpr]) === val);
      const realVal = item ? item[this.opts.valueExpr] : val;
      if (this.opts.multiSelect) {
        const idx = this._pendingValue.findIndex(v => String(v) === String(realVal));
        if (idx === -1) this._pendingValue.push(realVal); else this._pendingValue.splice(idx, 1);
        renderList();
      } else {
        this._pendingValue = realVal;
        this.setValue(this._pendingValue);
        popup.hide();
        popup.dispose();
      }
    });

    const searchInp = container.querySelector('.apx-lookup-search');
    searchInp?.addEventListener('input', () => {
      const q = searchInp.value.trim().toLowerCase();
      this._filtered = !q ? [...this._items] : this._items.filter(i =>
        String(i[this.opts.displayExpr]).toLowerCase().includes(q));
      renderList();
    });
  }

  // ── Public API ───────────────────────────────────────────
  getValue() { return this._value; }
  setValue(v, silent = false) {
    this._value = this.opts.multiSelect ? (Array.isArray(v) ? v : []) : v;
    this._updateDisplay();
    if (!silent) this.opts.onValueChanged?.({ value: this._value, component: this });
  }
  async setDataSource(ds) {
    this.opts.dataSource = ds;
    await this._loadItems(true);
  }
  setDisabled(v) { this.opts.disabled = v; if (this._$input) this._$input.disabled = v; }
  reset() { this.setValue(this.opts.multiSelect ? [] : (this.opts.value ?? null), true); }
  focus() { this._$input?.focus(); }
  destroy() {
    // Đóng & gỡ popup đang mở (nếu có) — tránh overlay mồ côi trong <body>
    if (this._activePopup) {
      const p = this._activePopup;
      this._activePopup = null;
      p.dispose();
    }
    this.el.innerHTML = '';
  }
}

export default Lookup;
