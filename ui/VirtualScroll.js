/**
 * ApexGrid v2.0 — VirtualScroll.js
 * Engine cuộn ảo: chỉ render những hàng nằm trong viewport.
 * Hỗ trợ 100,000+ dòng mà không lag trình duyệt.
 */
export class VirtualScroll {
  constructor(container, options = {}) {
    this.container  = container;       // phần tử scroll (div.apx-vs-viewport)
    this.opts = {
      rowHeight:    options.rowHeight   || 38,
      buffer:       options.buffer      || 8,    // số hàng đệm trên/dưới viewport
      renderFn:     options.renderFn    || null, // fn(startIdx, endIdx) => HTMLString
      onRangeChange: options.onRangeChange || null,
    };

    this._total       = 0;
    this._startIdx    = 0;
    this._endIdx      = 0;
    this._rafId       = null;
    this._lastScrollTop = 0;

    this._buildDOM();
    this._bindScroll();
  }

  _buildDOM() {
    // Cấu trúc: container > spacer (chiều cao tổng) > content-slab (transform)
    this.container.style.position = 'relative';
    this.container.style.overflow = 'auto';

    this._spacer = document.createElement('div');
    this._spacer.className = 'apx-vs-spacer';
    this._spacer.style.cssText = 'position:absolute;top:0;left:0;width:1px;pointer-events:none;';
    this.container.appendChild(this._spacer);

    this._slab = document.createElement('div');
    this._slab.className = 'apx-vs-slab';
    this._slab.style.cssText = 'position:absolute;top:0;left:0;width:100%;will-change:transform;';
    this.container.appendChild(this._slab);
  }

  _bindScroll() {
    const onScroll = () => {
      if (this._rafId) cancelAnimationFrame(this._rafId);
      this._rafId = requestAnimationFrame(() => this._update());
    };
    this.container.addEventListener('scroll', onScroll, { passive: true });
    this._destroyScroll = () => this.container.removeEventListener('scroll', onScroll);
  }

  /** Cập nhật tổng số hàng (gọi sau mỗi lần data thay đổi) */
  setTotal(total) {
    this._total = total;
    const totalH = total * this.opts.rowHeight;
    this._spacer.style.height = totalH + 'px';
    this.container.style.minHeight = '1px'; // ensure scroll
    this._update();
  }

  /** Buộc re-render không scroll */
  forceRender() {
    this._update(true);
  }

  _update(force = false) {
    const scrollTop    = this.container.scrollTop;
    const viewportH    = this.container.clientHeight;
    const rowH         = this.opts.rowHeight;
    const buf          = this.opts.buffer;

    const startIdx = Math.max(0, Math.floor(scrollTop / rowH) - buf);
    const visCount = Math.ceil(viewportH / rowH);
    const endIdx   = Math.min(this._total, startIdx + visCount + buf * 2);

    // Tránh render lại nếu range không đổi
    if (!force && startIdx === this._startIdx && endIdx === this._endIdx) return;

    this._startIdx = startIdx;
    this._endIdx   = endIdx;

    if (!this.opts.renderFn) return;

    const html    = this.opts.renderFn(startIdx, endIdx);
    const offsetY = startIdx * rowH;

    this._slab.style.transform = `translateY(${offsetY}px)`;
    this._slab.innerHTML = html;

    this.opts.onRangeChange && this.opts.onRangeChange(startIdx, endIdx);
  }

  /** Cuộn đến hàng cụ thể */
  scrollToRow(idx) {
    this.container.scrollTop = idx * this.opts.rowHeight;
  }

  getVisibleRange() {
    return { start: this._startIdx, end: this._endIdx };
  }

  /** Cập nhật chiều cao hàng (khi thay đổi density) */
  setRowHeight(h) {
    this.opts.rowHeight = h;
    this.setTotal(this._total);
  }

  destroy() {
    this._destroyScroll && this._destroyScroll();
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this.container.innerHTML = '';
  }
}
