/**
 * ApexGrid v2.0 — NotificationManager.js
 * Toast, Alert Dialog, Progress Bar, Badge, Tooltip — dùng chung toàn bộ thư viện.
 */

import { esc } from '../core/TypeSystem.js';

let _container = null;
let _toastQueue = [];
let _isProcessing = false;

function getContainer() {
  if (!_container) {
    _container = document.createElement('div');
    _container.id = 'apx-toast-root';
    _container.style.cssText =
      'position:fixed;bottom:22px;right:22px;z-index:99999;display:flex;flex-direction:column-reverse;gap:8px;pointer-events:none;';
    document.body.appendChild(_container);
  }
  return _container;
}

// ═══════════════════════════════════════════════════════════
// TOAST
// ═══════════════════════════════════════════════════════════
export class Toast {
  /**
   * @param {object|string} opts
   * opts.message  - text (được escape — an toàn khi chứa dữ liệu từ server)
   * opts.html     - true → message/icon/action.label được hiểu là HTML
   *                 (chỉ dùng với nội dung bạn kiểm soát, KHÔNG dùng với
   *                 dữ liệu từ người dùng/server — nguy cơ XSS)
   * opts.type     - 'success'|'error'|'warning'|'info'
   * opts.duration - ms (default 3000, 0 = permanent)
   * opts.icon     - override icon
   * opts.action   - { label, onClick }
   */
  static show(opts) {
    if (typeof opts === 'string') opts = { message: opts };
    const {
      message  = '',
      type     = 'info',
      duration = 3000,
      icon,
      action,
      html     = false,
      id       = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    } = opts;
    const t = v => (html ? String(v ?? '') : esc(v));

    const icons = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
    const colors = {
      success: { border: '#16a34a', icon: '#16a34a', bg: '#f0fdf4' },
      error:   { border: '#dc2626', icon: '#dc2626', bg: '#fef2f2' },
      warning: { border: '#d97706', icon: '#d97706', bg: '#fffbeb' },
      info:    { border: '#2563eb', icon: '#2563eb', bg: '#eff6ff' },
    };
    const c = colors[type] || colors.info;

    const el = document.createElement('div');
    el.className = `apx-toast apx-toast-${type}`;
    el.dataset.id = id;
    el.style.cssText = `
      display:flex;align-items:flex-start;gap:10px;padding:11px 14px;
      background:#fff;color:#1e293b;border-radius:10px;
      font-family:'DM Sans','Segoe UI',system-ui,sans-serif;font-size:13px;font-weight:500;
      box-shadow:0 8px 28px rgba(0,0,0,.14),0 2px 8px rgba(0,0,0,.07);
      min-width:240px;max-width:360px;pointer-events:all;
      border-left:3px solid ${c.border};
      transform:translateX(20px);opacity:0;
      transition:transform .22s cubic-bezier(.34,1.4,.64,1),opacity .22s ease;
    `;

    el.innerHTML = `
      <span style="color:${c.icon};font-size:15px;font-weight:800;flex-shrink:0;line-height:1.4">
        ${icon ? t(icon) : icons[type]}
      </span>
      <span style="flex:1;line-height:1.5">${t(message)}</span>
      ${action ? `<button class="apx-toast-action" style="flex-shrink:0;padding:3px 9px;border-radius:5px;border:1.5px solid ${c.border};background:transparent;color:${c.icon};font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;">${t(action.label)}</button>` : ''}
      <button class="apx-toast-close" style="flex-shrink:0;background:transparent;border:none;color:#94a3b8;cursor:pointer;font-size:14px;line-height:1;padding:0;margin-left:2px;">&times;</button>
    `;

    const close = () => {
      el.style.transform = 'translateX(20px)';
      el.style.opacity   = '0';
      setTimeout(() => el.remove(), 250);
    };

    el.querySelector('.apx-toast-close').addEventListener('click', close);
    el.querySelector('.apx-toast-action')?.addEventListener('click', () => { action.onClick?.(); close(); });

    getContainer().appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.transform = 'translateX(0)';
      el.style.opacity   = '1';
    }));

    if (duration > 0) setTimeout(close, duration);
    return { close, id };
  }

  static success(msg, opts = {}) { return Toast.show({ message: msg, type: 'success', ...opts }); }
  static error(msg, opts = {})   { return Toast.show({ message: msg, type: 'error',   ...opts }); }
  static warning(msg, opts = {}) { return Toast.show({ message: msg, type: 'warning', ...opts }); }
  static info(msg, opts = {})    { return Toast.show({ message: msg, type: 'info',    ...opts }); }

  static dismiss(id) {
    const el = [...document.querySelectorAll('[data-id]')].find(e => e.dataset.id === String(id));
    if (el) { el.style.opacity = '0'; setTimeout(() => el.remove(), 250); }
  }

  static dismissAll() {
    getContainer().querySelectorAll('.apx-toast').forEach(el => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 250);
    });
  }
}

// ═══════════════════════════════════════════════════════════
// CONFIRM DIALOG
// ═══════════════════════════════════════════════════════════
export class ConfirmDialog {
  /**
   * @returns {Promise<boolean>}
   */
  static show(opts = {}) {
    const {
      title   = 'Xác nhận',
      message = 'Bạn có chắc muốn thực hiện thao tác này?',
      okText  = 'Đồng ý',
      cancelText = 'Hủy',
      type    = 'warning',  // 'warning'|'danger'|'info'
      width   = 380,
      html    = false,      // true → title/message là HTML (chỉ nội dung tin cậy)
    } = opts;
    const t = v => (html ? String(v ?? '') : esc(v));

    return new Promise(resolve => {
      const icons   = { warning: '⚠', danger: '🗑', info: 'ℹ' };
      const colors  = { warning: '#d97706', danger: '#dc2626', info: '#2563eb' };
      const color   = colors[type] || colors.warning;

      const backdrop = document.createElement('div');
      backdrop.style.cssText =
        'position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.45);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;animation:apx-fade-in .15s ease;';

      backdrop.innerHTML = `
        <div style="background:#fff;border-radius:14px;padding:30px 32px;width:${width}px;max-width:calc(100vw-32px);text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.25);animation:apx-dialog-in .2s cubic-bezier(.34,1.56,.64,1);">
          <div style="font-size:36px;margin-bottom:14px">${icons[type] || '⚠'}</div>
          <div style="font-size:17px;font-weight:800;color:#0f172a;margin-bottom:8px;font-family:'DM Sans','Segoe UI',system-ui,sans-serif">${t(title)}</div>
          <div style="font-size:13.5px;color:#64748b;margin-bottom:26px;line-height:1.6;font-family:'DM Sans','Segoe UI',system-ui,sans-serif">${t(message)}</div>
          <div style="display:flex;gap:10px;justify-content:center">
            <button class="apx-dlg-cancel" style="padding:9px 22px;border-radius:8px;border:1.5px solid #e2e8f0;background:#fff;color:#475569;font-family:inherit;font-size:13.5px;font-weight:700;cursor:pointer;min-width:90px;">${esc(cancelText)}</button>
            <button class="apx-dlg-ok" style="padding:9px 22px;border-radius:8px;border:1.5px solid ${color};background:${color};color:#fff;font-family:inherit;font-size:13.5px;font-weight:700;cursor:pointer;min-width:90px;">${esc(okText)}</button>
          </div>
        </div>`;

      let closed = false;
      const onKey = e => { if (e.key === 'Escape') close(false); };
      const close = (result) => {
        if (closed) return;
        closed = true;
        // Gỡ listener phím trong mọi trường hợp đóng (trước đây chỉ gỡ khi
        // bấm Escape → rò 1 listener mỗi lần đóng bằng chuột)
        document.removeEventListener('keydown', onKey);
        backdrop.style.opacity = '0';
        setTimeout(() => { backdrop.remove(); resolve(result); }, 200);
      };

      backdrop.querySelector('.apx-dlg-ok').addEventListener('click',     () => close(true));
      backdrop.querySelector('.apx-dlg-cancel').addEventListener('click', () => close(false));
      backdrop.addEventListener('click', e => { if (e.target === backdrop) close(false); });
      document.addEventListener('keydown', onKey);

      // Inject keyframe if not exists
      if (!document.querySelector('#apx-anim-style')) {
        const s = document.createElement('style');
        s.id = 'apx-anim-style';
        s.textContent = `
          @keyframes apx-fade-in    { from{opacity:0} to{opacity:1} }
          @keyframes apx-dialog-in  { from{transform:scale(.85) translateY(20px);opacity:0} to{transform:scale(1) translateY(0);opacity:1} }
        `;
        document.head.appendChild(s);
      }

      document.body.appendChild(backdrop);
      setTimeout(() => backdrop.querySelector('.apx-dlg-ok')?.focus(), 50);
    });
  }

  static confirm(message, title) { return ConfirmDialog.show({ message, title, type: 'warning' }); }
  static danger(message, title)  { return ConfirmDialog.show({ message, title, type: 'danger', okText: 'Xóa' }); }
}

// ═══════════════════════════════════════════════════════════
// PROGRESS BAR
// ═══════════════════════════════════════════════════════════
export class ProgressBar {
  constructor(container, opts = {}) {
    this.el = typeof container === 'string' ? document.querySelector(container) : container;
    this.opts = { value: 0, min: 0, max: 100, showLabel: true, color: '#2563eb', height: 8, animated: true, ...opts };
    this._value = this.opts.value;
    this._build();
  }

  _build() {
    this.el.innerHTML = `
      <div class="apx-progress-wrap" style="position:relative;height:${this.opts.height}px;background:#e2e8f0;border-radius:9999px;overflow:hidden;">
        <div class="apx-progress-bar" style="height:100%;width:${this._pct()}%;background:${this.opts.color};border-radius:9999px;transition:width .4s ease;${this.opts.animated ? 'background-size:200% 100%;animation:apx-progress-stripe 1.5s linear infinite;' : ''}"></div>
      </div>
      ${this.opts.showLabel ? `<div class="apx-progress-label" style="text-align:right;font-size:11.5px;color:#64748b;margin-top:4px;font-family:'DM Sans',system-ui,sans-serif;font-variant-numeric:tabular-nums">${this._pct()}%</div>` : ''}`;

    if (this.opts.animated && !document.querySelector('#apx-progress-style')) {
      const s = document.createElement('style');
      s.id = 'apx-progress-style';
      s.textContent = `@keyframes apx-progress-stripe{0%{background-position:200% 0}100%{background-position:-200% 0}}`;
      document.head.appendChild(s);
    }
  }

  _pct() { return Math.round(((this._value - this.opts.min) / (this.opts.max - this.opts.min)) * 100); }

  setValue(v) {
    this._value = Math.max(this.opts.min, Math.min(this.opts.max, v));
    const bar   = this.el.querySelector('.apx-progress-bar');
    const lbl   = this.el.querySelector('.apx-progress-label');
    if (bar) bar.style.width = this._pct() + '%';
    if (lbl) lbl.textContent = this._pct() + '%';
  }

  increment(step = 1) { this.setValue(this._value + step); }
  complete()          { this.setValue(this.opts.max); }
  reset()             { this.setValue(this.opts.min); }
  getValue()          { return this._value; }
}

// ═══════════════════════════════════════════════════════════
// TOOLTIP
// ═══════════════════════════════════════════════════════════
export class Tooltip {
  static _el = null;

  static init() {
    if (this._el) return;
    this._el = document.createElement('div');
    this._el.id = 'apx-tooltip';
    this._el.style.cssText =
      'position:fixed;z-index:99998;padding:5px 10px;background:#1e293b;color:#f1f5f9;border-radius:6px;font-family:"DM Sans",system-ui,sans-serif;font-size:12px;font-weight:500;pointer-events:none;opacity:0;transition:opacity .15s ease;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,.2);';
    document.body.appendChild(this._el);

    document.addEventListener('mouseover', e => {
      const target = e.target.closest('[data-tip]');
      if (!target) return;
      this._el.textContent = target.dataset.tip;
      this._el.style.opacity = '1';
    });
    document.addEventListener('mousemove', e => {
      if (!this._el.style.opacity || this._el.style.opacity === '0') return;
      this._el.style.top  = (e.clientY - 34) + 'px';
      this._el.style.left = (e.clientX - this._el.offsetWidth / 2) + 'px';
    });
    document.addEventListener('mouseout', e => {
      if (e.target.closest('[data-tip]')) this._el.style.opacity = '0';
    });
  }

  /** Attach tooltip to an element */
  static attach(el, text) {
    el.dataset.tip = text;
    this.init();
  }
}

// Auto-init tooltip on DOMContentLoaded — chỉ khi có DOM (cho phép import
// bundle trên Node/SSR/test runner mà không ném "document is not defined")
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Tooltip.init());
  } else {
    Tooltip.init();
  }
}

// ═══════════════════════════════════════════════════════════
// BADGE  (counter indicator)
// ═══════════════════════════════════════════════════════════
export class Badge {
  constructor(el, opts = {}) {
    this.el = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = { value: 0, max: 99, color: '#2563eb', visible: true, dot: false, ...opts };
    this._build();
  }

  _build() {
    this.el.style.position = 'relative';
    this._badge = document.createElement('span');
    this._badge.className = 'apx-badge';
    this._update();
    this.el.appendChild(this._badge);
  }

  _update() {
    const { value, max, color, dot } = this.opts;
    const display = dot ? '' : (value > max ? `${max}+` : String(value));
    const size    = dot ? '8px' : (display.length > 2 ? '18px' : '18px');

    this._badge.style.cssText = `
      position:absolute;top:-6px;right:-6px;
      min-width:${size};height:${size};
      background:${color};color:#fff;
      border-radius:9999px;
      font-family:'DM Sans',system-ui,sans-serif;
      font-size:10px;font-weight:800;
      display:${this.opts.visible && (value > 0 || dot) ? 'flex' : 'none'};
      align-items:center;justify-content:center;
      padding:${dot ? '0' : '0 5px'};
      border:2px solid #fff;
      animation:apx-badge-pop .2s cubic-bezier(.34,1.6,.64,1);
      pointer-events:none;
    `;
    this._badge.textContent = display;

    if (!document.querySelector('#apx-badge-style')) {
      const s = document.createElement('style');
      s.id = 'apx-badge-style';
      s.textContent = `@keyframes apx-badge-pop{from{transform:scale(0)}to{transform:scale(1)}}`;
      document.head.appendChild(s);
    }
  }

  setValue(v) { this.opts.value = v; this._update(); }
  show()      { this.opts.visible = true;  this._update(); }
  hide()      { this.opts.visible = false; this._update(); }
  setDot(v)   { this.opts.dot = !!v; this._update(); }
  increment() { this.setValue(this.opts.value + 1); }
  reset()     { this.setValue(0); }
}
