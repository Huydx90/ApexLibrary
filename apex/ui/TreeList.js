/**
 * ApexGrid v2.0 — TreeList.js
 * Thay dxTreeList. EXTENDS ApexGrid (kế thừa toàn bộ sort/filter/search/
 * edit/export/column-chooser có sẵn) — chỉ thêm logic:
 *   1. Gom dữ liệu phẳng (flat array + parentIdField) thành cây
 *   2. Flatten cây theo thứ tự DFS, tôn trọng trạng thái mở/đóng từng node
 *   3. Sau khi ApexGrid render xong <tbody>, chèn thêm indent + nút mở/đóng
 *      vào ô đầu tiên của mỗi hàng (post-render DOM pass — không đụng vào
 *      ApexGrid.rendering.js để tránh rủi ro regression cho ApexGrid gốc)
 *
 * ⚠️ GIỚI HẠN ĐÃ BIẾT (đọc trước khi dùng cho use-case cần edit nhiều):
 *   - Mỗi hàng hiển thị là 1 BẢN SAO (spread) của row gốc trong allData
 *     (để gắn thêm __apxLevel/__apxHasChildren mà không sửa data gốc).
 *     Điều này có nghĩa: sửa trực tiếp field trên object hàng đang hiển thị
 *     sẽ KHÔNG tự động ghi ngược vào allData. Inline edit qua cơ chế
 *     edit-buffer bình thường của ApexGrid (dùng key để tra cứu, không
 *     dùng object reference) vẫn hoạt động đúng, nhưng nếu bạn có code tự
 *     viết thao tác trực tiếp trên object hàng lấy từ onRowClick/cellTemplate,
 *     nhớ đây là bản sao.
 *   - Không phân trang (showPager mặc định false) — hiện toàn bộ cây, cuộn
 *     thay vì phân trang, vì phân trang theo hàng phẳng sẽ cắt ngang cây
 *     giữa chừng (không có ý nghĩa với UI dạng cây).
 *   - Sort áp dụng toàn cục lên danh sách đã làm phẳng (giống ApexGrid gốc),
 *     KHÔNG sort riêng trong từng nhóm anh em rồi giữ cây — nếu cần sort
 *     "trong phạm vi từng cấp cha" (đúng hành vi dxTreeList mặc định), đây
 *     là việc cần làm thêm sau, chưa có trong bản này.
 *
 * DevExpress → Apex:
 *   $(sel).dxTreeList(opts)         → new TreeList(sel, opts)
 *   opts.parentIdExpr               → opts.parentIdField
 *   opts.keyExpr                    → opts.keyField (giữ tên như ApexGrid)
 *   opts.autoExpandAll              → giữ nguyên tên
 *   opts.expandedRowKeys            → giữ nguyên tên
 *   treeList.expandRow(key)/.collapseRow(key)/.expandAll()/.collapseAll() → giữ nguyên tên
 */
import { ApexGrid } from './ApexGrid.js';

export class TreeList extends ApexGrid {
  constructor(el, opts = {}) {
    super(el, {
      showPager: false,   // mặc định tắt — xem giới hạn đã biết ở đầu file
      indentSize: 22,
      parentIdField: 'parentId',
      rootValue: null,
      autoExpandAll: true,
      expandedRowKeys: [],
      ...opts,
    });
    // KHÔNG gán _expandedKeys/_autoExpandAll ở đây — xem _ensureTreeState().
    // Lý do: ApexGrid._init() là async nhưng khi dataSource là mảng thuần
    // và KHÔNG truyền `columns`, _ingestData()→_applyAndRender() (override
    // bên dưới) chạy ĐỒNG BỘ ngay trong super(), tức là TRƯỚC KHI dòng code
    // này kịp chạy. Gán field ở đây sẽ bị ghi đè bởi giá trị "chưa kịp khởi
    // tạo" nếu _applyAndRender() đã lỡ chạy trước và tự lazy-init rồi.
    // → Dùng lazy-init (??=) ngay trong _applyAndRender() thay vì ở đây.
  }

  _ensureTreeState() {
    if (this._expandedKeys) return;
    this._expandedKeys = new Set((this.opts.expandedRowKeys || []).map(String));
    this._autoExpandAll = this.opts.autoExpandAll !== false && !(this.opts.expandedRowKeys || []).length;
  }

  // ── Override: build cây trước khi filter/sort/paginate/render ──
  _applyAndRender() {
    this._ensureTreeState();
    const s = this._state;
    const keyField    = this.opts.keyField;
    const parentField = this.opts.parentIdField;
    const rootKey      = this.opts.rootValue === undefined || this.opts.rootValue === null ? '__root__' : String(this.opts.rootValue);

    // 1. Nhóm theo parentId
    const childrenMap = new Map();
    s.allData.forEach(row => {
      const pid = this._getField(row, parentField);
      const pidKey = (pid === null || pid === undefined || pid === '') ? '__root__' : String(pid);
      if (!childrenMap.has(pidKey)) childrenMap.set(pidKey, []);
      childrenMap.get(pidKey).push(row);
    });

    // 2. Tính tập key cần hiện nếu đang filter/search (lan lên tổ tiên để
    //    không "cắt cụt" cây khi 1 node con khớp điều kiện)
    const matchSet = this._computeTreeMatch(s, childrenMap, rootKey);

    // 3. Flatten theo DFS, tôn trọng expand state
    const flat = [];
    const walk = (pidKey, level) => {
      const children = childrenMap.get(pidKey) || [];
      children.forEach(row => {
        const key = String(this._getField(row, keyField));
        const hasChildren = (childrenMap.get(key) || []).length > 0;
        const visible = !matchSet || matchSet.has(key);
        if (visible) {
          flat.push({ ...row, __apxLevel: level, __apxHasChildren: hasChildren, __apxKey: key });
        }
        const expanded = this._autoExpandAll || this._expandedKeys.has(key);
        if (hasChildren && expanded) walk(key, level + 1);
      });
    };
    walk(rootKey, 0);

    s.totalRows   = flat.length;
    s.displayData = flat; // TreeList: không phân trang — xem giới hạn đã biết đầu file

    this._renderBody();
    this._renderFooter();
    this._decorateTreeRows();

    this.opts.onDataLoaded && this.opts.onDataLoaded(s.displayData);
  }

  _computeTreeMatch(s, childrenMap, rootKey) {
    const hasCheckFilter = Object.keys(s.colCheckFilters).length > 0;
    const hasTextFilter  = Object.values(s.colFilters).some(v => v);
    const hasSearch      = !!s.globalSearch;
    if (!hasCheckFilter && !hasTextFilter && !hasSearch) return null;

    let matched = [...s.allData];
    Object.entries(s.colCheckFilters).forEach(([field, valSet]) => {
      matched = matched.filter(row => {
        const raw = this._getField(row, field);
        const key = (raw === null || raw === undefined) ? '__null__' : String(raw);
        return valSet.has(key);
      });
    });
    const textFilters = Object.entries(s.colFilters).filter(([, v]) => v);
    if (textFilters.length) {
      matched = matched.filter(row =>
        textFilters.every(([field, term]) =>
          String(this._getField(row, field) ?? '').toLowerCase().includes(term.toLowerCase())
        )
      );
    }
    if (s.globalSearch) {
      const kw = s.globalSearch.toLowerCase();
      matched = matched.filter(row =>
        this._cols.some(col => String(this._getField(row, col.field) ?? '').toLowerCase().includes(kw))
      );
    }

    // Lan lên tổ tiên + tự động mở đường dẫn để nhìn thấy kết quả
    const byKey = new Map(s.allData.map(r => [String(this._getField(r, this.opts.keyField)), r]));
    const resultKeys = new Set();
    matched.forEach(row => {
      let cur = row;
      while (cur) {
        const key = String(this._getField(cur, this.opts.keyField));
        if (resultKeys.has(key)) break;
        resultKeys.add(key);
        this._expandedKeys.add(key);
        const pid = this._getField(cur, this.opts.parentIdField);
        cur = (pid === null || pid === undefined || pid === '') ? null : byKey.get(String(pid));
      }
    });
    return resultKeys;
  }

  _decorateTreeRows() {
    if (!this._$tbody) return;
    const byKey = new Map(this._state.displayData.map(r => [r.__apxKey, r]));
    this._$tbody.querySelectorAll('tr.apx-row').forEach(tr => {
      const key = tr.dataset.key;
      const meta = byKey.get(key);
      if (!meta) return;
      const firstCell = tr.querySelector('td');
      if (!firstCell) return;
      firstCell.classList.add('apx-tree-cell');
      firstCell.style.paddingLeft = `${8 + meta.__apxLevel * this.opts.indentSize}px`;

      const toggle = document.createElement(meta.__apxHasChildren ? 'button' : 'span');
      toggle.className = 'apx-tree-toggle' + (meta.__apxHasChildren ? '' : ' apx-tree-toggle-leaf');
      if (meta.__apxHasChildren) {
        toggle.type = 'button';
        const expanded = this._autoExpandAll || this._expandedKeys.has(key);
        toggle.textContent = expanded ? '▾' : '▸';
        toggle.setAttribute('aria-label', expanded ? 'Thu gọn' : 'Mở rộng');
        toggle.addEventListener('click', (e) => {
          e.stopPropagation();
          this.toggleExpand(key);
        });
      }
      firstCell.insertBefore(toggle, firstCell.firstChild);
    });
  }

  // ── Public API ───────────────────────────────────────────
  toggleExpand(key) {
    this._ensureTreeState();
    key = String(key);
    if (this._autoExpandAll) {
      // Chuyển từ "mở tất" sang theo dõi state thủ công: coi như đang mở
      // hết, rồi bỏ đúng key vừa bấm ra khỏi tập mở.
      this._autoExpandAll = false;
      this._expandedKeys = new Set(
        this._state.allData.map(r => String(this._getField(r, this.opts.keyField)))
      );
    }
    if (this._expandedKeys.has(key)) this._expandedKeys.delete(key);
    else this._expandedKeys.add(key);
    this._applyAndRender();
  }
  expandRow(key)   { this._ensureTreeState(); this._expandedKeys.add(String(key)); this._applyAndRender(); }
  collapseRow(key) { this._ensureTreeState(); this._expandedKeys.delete(String(key)); this._applyAndRender(); }
  expandAll()      { this._ensureTreeState(); this._autoExpandAll = true; this._expandedKeys.clear(); this._applyAndRender(); }
  collapseAll()    { this._ensureTreeState(); this._autoExpandAll = false; this._expandedKeys.clear(); this._applyAndRender(); }
  isRowExpanded(key) { this._ensureTreeState(); return this._autoExpandAll || this._expandedKeys.has(String(key)); }
}

export default TreeList;
