/**
 * ApexGrid v2.0 — RangeSlider.js
 * Dual-handle range slider. Thay dxRangeSlider.
 * Kéo 2 handle "start"/"end" trên 1 thanh trượt để chọn khoảng giá trị.
 *
 * Usage:
 *   new RangeSlider('#slider', {
 *     min: 0, max: 100, step: 1,
 *     start: 20, end: 80,
 *     tooltip: true,
 *     onValueChanged: (e) => console.log(e.start, e.end),
 *   });
 *
 * DevExpress → Apex:
 *   $(sel).dxRangeSlider(opts)   → new RangeSlider(sel, opts)
 *   opts.start / opts.end        → giữ nguyên tên
 *   onValueChanged(e)            → e.start, e.end (không còn e.value mảng)
 */

export class RangeSlider {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      min: 0,
      max: 100,
      step: 1,
      start: 0,
      end: 100,
      tooltip: true,
      disabled: false,
      format: (v) => String(v),
      onValueChanged: null,
      ...opts,
    };
    this._start = this._clamp(this.opts.start);
    this._end   = this._clamp(this.opts.end);
    this._activeHandle = null;
    this._build();
  }

  _clamp(v) {
    const { min, max, step } = this.opts;
    const snapped = Math.round((v - min) / step) * step + min;
    return Math.min(max, Math.max(min, snapped));
  }

  _pct(v) {
    const { min, max } = this.opts;
    return max === min ? 0 : ((v - min) / (max - min)) * 100;
  }

  _build() {
    this.el.innerHTML = `
      <div class="apx-rs-wrap${this.opts.disabled ? ' apx-disabled' : ''}">
        <div class="apx-rs-track">
          <div class="apx-rs-range"></div>
          <div class="apx-rs-handle apx-rs-handle-start" tabindex="0" role="slider"></div>
          <div class="apx-rs-handle apx-rs-handle-end" tabindex="0" role="slider"></div>
        </div>
      </div>`;
    this._$track  = this.el.querySelector('.apx-rs-track');
    this._$range  = this.el.querySelector('.apx-rs-range');
    this._$hStart = this.el.querySelector('.apx-rs-handle-start');
    this._$hEnd   = this.el.querySelector('.apx-rs-handle-end');

    this._renderPositions();

    this._$hStart.addEventListener('mousedown', (e) => this._startDrag(e, 'start'));
    this._$hEnd.addEventListener('mousedown', (e) => this._startDrag(e, 'end'));
    this._$hStart.addEventListener('touchstart', (e) => this._startDrag(e.touches[0], 'start'), { passive: true });
    this._$hEnd.addEventListener('touchstart', (e) => this._startDrag(e.touches[0], 'end'), { passive: true });

    this._$hStart.addEventListener('keydown', (e) => this._keyNudge(e, 'start'));
    this._$hEnd.addEventListener('keydown', (e) => this._keyNudge(e, 'end'));

    this._moveHandler = (e) => this._onDrag(e.touches ? e.touches[0] : e);
    this._upHandler = () => this._endDrag();
  }

  _keyNudge(e, which) {
    if (this.opts.disabled) return;
    const { step } = this.opts;
    let delta = 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = step;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -step;
    else return;
    e.preventDefault();
    if (which === 'start') this._setStart(this._start + delta);
    else this._setEnd(this._end + delta);
    this._fireChange();
  }

  _startDrag(pointerLike, which) {
    if (this.opts.disabled) return;
    this._activeHandle = which;
    document.addEventListener('mousemove', this._moveHandler);
    document.addEventListener('mouseup', this._upHandler);
    document.addEventListener('touchmove', this._moveHandler, { passive: true });
    document.addEventListener('touchend', this._upHandler);
    this.el.querySelector(`.apx-rs-handle-${which}`).classList.add('apx-rs-active');
  }

  _onDrag(pointerLike) {
    if (!this._activeHandle) return;
    const rect = this._$track.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (pointerLike.clientX - rect.left) / rect.width));
    const raw = this.opts.min + ratio * (this.opts.max - this.opts.min);
    if (this._activeHandle === 'start') this._setStart(raw);
    else this._setEnd(raw);
  }

  _endDrag() {
    if (!this._activeHandle) return;
    this.el.querySelector(`.apx-rs-handle-${this._activeHandle}`).classList.remove('apx-rs-active');
    this._activeHandle = null;
    document.removeEventListener('mousemove', this._moveHandler);
    document.removeEventListener('mouseup', this._upHandler);
    document.removeEventListener('touchmove', this._moveHandler);
    document.removeEventListener('touchend', this._upHandler);
    this._fireChange();
  }

  _setStart(v) { this._start = Math.min(this._clamp(v), this._end); this._renderPositions(); }
  _setEnd(v)   { this._end   = Math.max(this._clamp(v), this._start); this._renderPositions(); }

  _renderPositions() {
    const pStart = this._pct(this._start);
    const pEnd   = this._pct(this._end);
    this._$hStart.style.left = pStart + '%';
    this._$hEnd.style.left   = pEnd + '%';
    this._$range.style.left  = pStart + '%';
    this._$range.style.width = (pEnd - pStart) + '%';
    this._$hStart.setAttribute('aria-valuenow', this._start);
    this._$hEnd.setAttribute('aria-valuenow', this._end);
    if (this.opts.tooltip) {
      this._$hStart.setAttribute('data-tip', this.opts.format(this._start));
      this._$hEnd.setAttribute('data-tip', this.opts.format(this._end));
    }
  }

  _fireChange() {
    this.opts.onValueChanged?.({ start: this._start, end: this._end, component: this });
  }

  // ── Public API ───────────────────────────────────────────
  getValue()  { return { start: this._start, end: this._end }; }
  setValue(v, silent = false) {
    if (!v) return;
    this._start = this._clamp(v.start ?? this._start);
    this._end   = this._clamp(v.end ?? this._end);
    this._renderPositions();
    if (!silent) this._fireChange();
  }
  setDisabled(v) {
    this.opts.disabled = v;
    this.el.querySelector('.apx-rs-wrap')?.classList.toggle('apx-disabled', v);
  }
  destroy() {
    document.removeEventListener('mousemove', this._moveHandler);
    document.removeEventListener('mouseup', this._upHandler);
    this.el.innerHTML = '';
  }
}

export default RangeSlider;
