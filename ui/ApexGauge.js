/**
 * ApexGrid v2.0 — ApexGauge.js
 * CircularGauge, LinearGauge, BarGauge — thay dxCircularGauge/dxLinearGauge/
 * dxBarGauge.
 *
 * LƯU Ý VỀ QUYẾT ĐỊNH KỸ THUẬT: roadmap gốc đề xuất "wrap thư viện có sẵn
 * (ví dụ gauge.js) thay vì tự vẽ SVG". Môi trường viết code này KHÔNG có
 * mạng để cài/kiểm chứng API thực tế của 1 thư viện gauge cụ thể, và cũng
 * không có trình duyệt thật để test hình vẽ ra đúng hay không — wrap một
 * thư viện mà không kiểm chứng được có rủi ro cao hơn là tự vẽ SVG bằng
 * công thức hình học đơn giản (arc/needle chỉ là lượng giác cơ bản, có thể
 * suy luận và kiểm tra đúng-sai một cách tường minh). Vì vậy 3 gauge này
 * được viết thuần SVG, KHÔNG phụ thuộc thư viện ngoài — khác với ApexChart/
 * ApexMap (được wrap Chart.js/Leaflet vì đó là những API rất ổn định, phổ
 * biến, đã có nhiều năm kinh nghiệm huấn luyện, rủi ro sai lệch thấp hơn
 * nhiều). Nếu bạn vẫn muốn dùng gauge.js hoặc thư viện khác, có thể thay
 * thế nội dung `_render()` của từng class mà không đổi API public.
 *
 * DevExpress → Apex:
 *   $(sel).dxCircularGauge(opts)   → new CircularGauge(sel, opts)
 *   $(sel).dxLinearGauge(opts)     → new LinearGauge(sel, opts)
 *   $(sel).dxBarGauge(opts)        → new BarGauge(sel, opts)
 *   opts.scale.startValue/endValue → opts.min / opts.max
 *   opts.rangeContainer.ranges     → opts.ranges: [{ from, to, color }]
 *   opts.value                     → giữ nguyên
 */

const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  return el;
}

function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

// ══════════════════════════════════════════════════════════════
// CIRCULAR GAUGE — cung 270°, bắt đầu ở góc dưới-trái (135°), quét
// theo chiều kim đồng hồ đến góc dưới-phải (405° = 45°).
// ══════════════════════════════════════════════════════════════
const CG_START_DEG = 135;
const CG_SWEEP_DEG = 270;

function cgPoint(cx, cy, r, deg) {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function cgArcPath(cx, cy, r, fromDeg, toDeg) {
  const p1 = cgPoint(cx, cy, r, fromDeg);
  const p2 = cgPoint(cx, cy, r, toDeg);
  const largeArc = (toDeg - fromDeg) % 360 > 180 ? 1 : 0;
  return `M ${p1.x} ${p1.y} A ${r} ${r} 0 ${largeArc} 1 ${p2.x} ${p2.y}`;
}

export class CircularGauge {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      value: 0,
      min: 0,
      max: 100,
      size: 220,
      title: null,
      subtitle: null,
      unit: '',
      ranges: [],           // [{ from, to, color }]
      tickInterval: null,   // mặc định tự chia 4 khoảng
      trackColor: '#e2e8f0',
      needleColor: '#1e293b',
      valueColor: '#0f172a',
      decimals: 0,
      onValueChanged: null,
      ...opts,
    };
    this._value = clamp(this.opts.value, this.opts.min, this.opts.max);
    this._render();
  }

  _valueToDeg(v) {
    const f = (v - this.opts.min) / (this.opts.max - this.opts.min || 1);
    return CG_START_DEG + clamp(f, 0, 1) * CG_SWEEP_DEG;
  }

  _render() {
    const { size, min, max, ranges, title, subtitle, unit, decimals } = this.opts;
    const cx = size / 2, cy = size / 2 + size * 0.06;
    const r = size * 0.38;
    const trackW = size * 0.07;

    this.el.innerHTML = '';
    if (title) {
      const t = document.createElement('div');
      t.className = 'apx-gauge-title';
      t.textContent = title;
      this.el.appendChild(t);
    }

    const svg = svgEl('svg', { width: size, height: size * 0.86, viewBox: `0 0 ${size} ${size * 0.86}` });

    svg.appendChild(svgEl('path', {
      d: cgArcPath(cx, cy, r, CG_START_DEG, CG_START_DEG + CG_SWEEP_DEG),
      fill: 'none', stroke: this.opts.trackColor, 'stroke-width': trackW, 'stroke-linecap': 'round',
    }));

    ranges.forEach(rg => {
      const fromDeg = this._valueToDeg(rg.from);
      const toDeg   = this._valueToDeg(rg.to);
      svg.appendChild(svgEl('path', {
        d: cgArcPath(cx, cy, r, fromDeg, toDeg),
        fill: 'none', stroke: rg.color, 'stroke-width': trackW * 0.55, 'stroke-linecap': 'butt',
      }));
    });

    const tickInterval = this.opts.tickInterval || (max - min) / 4;
    for (let v = min; v <= max + 1e-9; v += tickInterval) {
      const deg = this._valueToDeg(v);
      const pOuter = cgPoint(cx, cy, r + trackW * 0.9, deg);
      const label = svgEl('text', {
        x: pOuter.x, y: pOuter.y, 'font-size': size * 0.045, fill: '#94a3b8',
        'text-anchor': 'middle', 'dominant-baseline': 'middle',
      });
      label.textContent = Math.round(v);
      svg.appendChild(label);
    }

    const valDeg = this._valueToDeg(this._value);
    const needleTip = cgPoint(cx, cy, r - trackW * 0.3, valDeg);
    this._needle = svgEl('line', {
      x1: cx, y1: cy, x2: needleTip.x, y2: needleTip.y,
      stroke: this.opts.needleColor, 'stroke-width': size * 0.014, 'stroke-linecap': 'round',
    });
    svg.appendChild(this._needle);
    svg.appendChild(svgEl('circle', { cx, cy, r: size * 0.03, fill: this.opts.needleColor }));

    this.el.appendChild(svg);

    const valBox = document.createElement('div');
    valBox.className = 'apx-gauge-value';
    valBox.style.color = this.opts.valueColor;
    valBox.textContent = `${this._value.toFixed(decimals)}${unit}`;
    this.el.appendChild(valBox);
    if (subtitle) {
      const sub = document.createElement('div');
      sub.className = 'apx-gauge-subtitle';
      sub.textContent = subtitle;
      this.el.appendChild(sub);
    }
  }

  getValue() { return this._value; }
  setValue(v, silent = false) {
    this._value = clamp(v, this.opts.min, this.opts.max);
    this._render();
    if (!silent) this.opts.onValueChanged?.({ value: this._value, component: this });
  }
  option(name, value) {
    if (arguments.length === 1) return this.opts[name];
    this.opts[name] = value;
    if (name === 'value') { this.setValue(value); return this; }
    this._render();
    return this;
  }
  destroy() { this.el.innerHTML = ''; }
}

// ══════════════════════════════════════════════════════════════
// LINEAR GAUGE — thanh ngang, dải màu theo range + con trỏ tại value
// ══════════════════════════════════════════════════════════════
export class LinearGauge {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      value: 0,
      min: 0,
      max: 100,
      width: 320,
      height: 70,
      title: null,
      unit: '',
      ranges: [],
      trackColor: '#e2e8f0',
      pointerColor: '#1e293b',
      decimals: 0,
      showMinMaxLabels: true,
      onValueChanged: null,
      ...opts,
    };
    this._value = clamp(this.opts.value, this.opts.min, this.opts.max);
    this._render();
  }

  _pct(v) {
    const { min, max } = this.opts;
    return clamp((v - min) / (max - min || 1), 0, 1) * 100;
  }

  _render() {
    const { width, title, unit, decimals, min, max, showMinMaxLabels, ranges } = this.opts;
    this.el.innerHTML = '';
    this.el.style.width = width + 'px';

    if (title) {
      const t = document.createElement('div');
      t.className = 'apx-gauge-title';
      t.textContent = title;
      this.el.appendChild(t);
    }

    const valRow = document.createElement('div');
    valRow.className = 'apx-lg-value-row';
    valRow.innerHTML = `<span class="apx-lg-value">${this._value.toFixed(decimals)}${esc(unit)}</span>`;
    this.el.appendChild(valRow);

    const track = document.createElement('div');
    track.className = 'apx-lg-track';
    track.style.background = this.opts.trackColor;

    ranges.forEach(rg => {
      const band = document.createElement('div');
      band.className = 'apx-lg-band';
      band.style.left = this._pct(rg.from) + '%';
      band.style.width = (this._pct(rg.to) - this._pct(rg.from)) + '%';
      band.style.background = rg.color;
      track.appendChild(band);
    });

    const pointer = document.createElement('div');
    pointer.className = 'apx-lg-pointer';
    pointer.style.left = this._pct(this._value) + '%';
    pointer.style.background = this.opts.pointerColor;
    track.appendChild(pointer);
    this._pointer = pointer;

    this.el.appendChild(track);

    if (showMinMaxLabels) {
      const labels = document.createElement('div');
      labels.className = 'apx-lg-minmax';
      labels.innerHTML = `<span>${min}</span><span>${max}</span>`;
      this.el.appendChild(labels);
    }
  }

  getValue() { return this._value; }
  setValue(v, silent = false) {
    this._value = clamp(v, this.opts.min, this.opts.max);
    this._render();
    if (!silent) this.opts.onValueChanged?.({ value: this._value, component: this });
  }
  option(name, value) {
    if (arguments.length === 1) return this.opts[name];
    this.opts[name] = value;
    if (name === 'value') { this.setValue(value); return this; }
    this._render();
    return this;
  }
  destroy() { this.el.innerHTML = ''; }
}

// ══════════════════════════════════════════════════════════════
// BAR GAUGE — so sánh nhiều giá trị trên cùng 1 thang đo. DevExpress
// mặc định vẽ dxBarGauge dạng vòng cung đồng tâm; ở đây chọn dạng
// thanh ngang xếp chồng (đơn giản hơn, dễ suy luận đúng hình học,
// vẫn thể hiện đúng bản chất "so sánh nhiều giá trị / 1 thang đo").
// ══════════════════════════════════════════════════════════════
export class BarGauge {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      values: [],       // number[]
      labels: [],       // string[] cùng độ dài values (tuỳ chọn)
      min: 0,
      max: 100,
      width: 320,
      barHeight: 14,
      gap: 8,
      colors: ['#2563eb','#7c3aed','#db2777','#16a34a','#d97706'],
      title: null,
      decimals: 0,
      ...opts,
    };
    this._values = [...this.opts.values];
    this._render();
  }

  _pct(v) {
    const { min, max } = this.opts;
    return clamp((v - min) / (max - min || 1), 0, 1) * 100;
  }

  _render() {
    const { width, title, colors, barHeight, gap, labels, decimals } = this.opts;
    this.el.innerHTML = '';
    this.el.style.width = width + 'px';

    if (title) {
      const t = document.createElement('div');
      t.className = 'apx-gauge-title';
      t.textContent = title;
      this.el.appendChild(t);
    }

    const wrap = document.createElement('div');
    wrap.className = 'apx-bg-wrap';
    wrap.style.gap = gap + 'px';

    this._values.forEach((v, i) => {
      const row = document.createElement('div');
      row.className = 'apx-bg-row';

      if (labels[i]) {
        const lbl = document.createElement('div');
        lbl.className = 'apx-bg-label';
        lbl.textContent = labels[i];
        row.appendChild(lbl);
      }

      const track = document.createElement('div');
      track.className = 'apx-bg-track';
      track.style.height = barHeight + 'px';
      const fill = document.createElement('div');
      fill.className = 'apx-bg-fill';
      fill.style.width = this._pct(v) + '%';
      fill.style.background = colors[i % colors.length];
      track.appendChild(fill);
      row.appendChild(track);

      const valLbl = document.createElement('div');
      valLbl.className = 'apx-bg-value';
      valLbl.textContent = v.toFixed(decimals);
      row.appendChild(valLbl);

      wrap.appendChild(row);
    });

    this.el.appendChild(wrap);
  }

  getValues() { return [...this._values]; }
  setValues(values) { this._values = [...values]; this._render(); }
  option(name, value) {
    if (arguments.length === 1) return this.opts[name];
    this.opts[name] = value;
    if (name === 'values') { this.setValues(value); return this; }
    this._render();
    return this;
  }
  destroy() { this.el.innerHTML = ''; }
}
