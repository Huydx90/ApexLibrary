/**
 * ApexGrid v2.0 — ScrollView.js
 * Thay dxScrollView. Về bản chất chỉ là CSS `overflow:auto` (class
 * `.apx-scroll-view` trong theme.css) — component này chỉ là 1 wrapper
 * MỎNG cung cấp API `.scrollTo()`/`.refresh()`/`.content()` cho code cũ
 * đang gọi `.dxScrollView("instance")` rồi dùng các method đó, để không
 * phải viết lại toàn bộ logic scroll bằng tay.
 *
 * Đa số trường hợp KHÔNG cần dùng class này — chỉ cần thêm class
 * `apx-scroll-view` vào phần tử là đủ (xem mục "ScrollView Migration"
 * trong MIGRATION_GUIDE). Chỉ dùng `new ScrollView(...)` khi code cũ có
 * gọi `scrollTo()`/sự kiện `onScroll`/`onReachBottom` (infinite scroll).
 *
 * Usage:
 *   new ScrollView('#scrollContainer', {
 *     onReachBottom: () => loadMore(),
 *     onScroll: (e) => console.log(e.scrollTop),
 *   });
 *
 * DevExpress → Apex:
 *   $(sel).dxScrollView(opts).dxScrollView("instance")   → new ScrollView(sel, opts)
 *   scrollView.scrollTo(top)                              → giữ nguyên
 *   scrollView.content()                                  → giữ nguyên (trả về element chứa nội dung)
 *   reachBottomText / pullDownToRefresh                    → không hỗ trợ (native browser scroll,
 *                                                             không có UI kéo-để-làm-mới)
 */

export class ScrollView {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      onScroll: null,
      onReachBottom: null,
      reachBottomOffset: 20, // px còn cách đáy bao nhiêu thì coi là "chạm đáy"
      ...opts,
    };
    this.el.classList.add('apx-scroll-view');
    this._reachedBottom = false;

    this._onScrollHandler = (e) => this._handleScroll(e);
    this.el.addEventListener('scroll', this._onScrollHandler);
  }

  _handleScroll(e) {
    const el = this.el;
    this.opts.onScroll?.({ scrollTop: el.scrollTop, scrollLeft: el.scrollLeft, component: this });

    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceToBottom <= this.opts.reachBottomOffset) {
      if (!this._reachedBottom) {
        this._reachedBottom = true;
        this.opts.onReachBottom?.({ component: this });
      }
    } else {
      this._reachedBottom = false;
    }
  }

  // ── Public API (khớp tên với dxScrollView) ──────────────
  scrollTo(top) { this.el.scrollTop = top; return this; }
  scrollToElement(child) { child?.scrollIntoView?.({ block: 'nearest' }); return this; }
  scrollHeight() { return this.el.scrollHeight; }
  content() { return this.el; }
  refresh() { this._handleScroll(); return this; }
  destroy() { this.el.removeEventListener('scroll', this._onScrollHandler); }
}

export default ScrollView;
