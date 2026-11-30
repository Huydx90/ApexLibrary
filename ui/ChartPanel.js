/**
 * ApexGrid v2.0 — ChartPanel.js
 * Micro-charts thuần SVG: Sparkline (line/area/bar), Donut, Progress Bar.
 * Dùng inline trong grid cells (cellTemplate) hoặc standalone.
 * Zero dependency — tất cả bằng SVG thuần.
 */

import { esc } from '../core/TypeSystem.js';

// ── Tiny palette ─────────────────────────────────────────────
const PALETTE = [
  '#2563eb','#7c3aed','#db2777','#dc2626',
  '#d97706','#16a34a','#0891b2','#9333ea',
];

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  return el;
}

function minMax(data) {
  const nums = data.filter(v => v != null && !isNaN(v));
  return { min: Math.min(...nums), max: Math.max(...nums) };
}

function scaleY(val, min, max, h, pad = 3) {
  if (max === min) return h / 2;
  return pad + ((1 - (val - min) / (max - min)) * (h - pad * 2));
}

// ═══════════════════════════════════════════════════════════
// SPARKLINE  (line / area / bar)
// ═══════════════════════════════════════════════════════════
export class Sparkline {
  /**
   * @param {HTMLElement|string} container
   * @param {object} opts
   *   opts.data       number[]
   *   opts.type       'line' | 'area' | 'bar'
   *   opts.color      hex string
   *   opts.width      number (px)
   *   opts.height     number (px)
   *   opts.lineWidth  number
   *   opts.showDots   boolean
   *   opts.showTooltip boolean
   *   opts.animate    boolean
   */
  constructor(container, opts = {}) {
    this.el = typeof container === 'string' ? document.querySelector(container) : container;
    this.opts = {
      data:        opts.data        || [],
      type:        opts.type        || 'line',
      color:       opts.color       || PALETTE[0],
      width:       opts.width       || 120,
      height:      opts.height      || 36,
      lineWidth:   opts.lineWidth   || 2,
      showDots:    opts.showDots    !== false,
      showTooltip: opts.showTooltip !== false,
      animate:     opts.animate     !== false,
      fillOpacity: opts.fillOpacity || 0.15,
    };
    this._render();
  }

  _render() {
    const { data, type, color, width, height, lineWidth, showDots, animate, fillOpacity } = this.opts;
    if (!data.length) { this.el.innerHTML = ''; return; }

    const { min, max } = minMax(data);
    const n    = data.length;
    const step = width / Math.max(n - 1, 1);
    const pad  = 3;

    const svg = svgEl('svg', { width, height, style: 'display:block;overflow:visible' });

    if (type === 'bar') {
      const bw = Math.max(1, step * 0.6);
      data.forEach((v, i) => {
        if (v == null) return;
        const barH = Math.max(2, ((v - min) / (Math.max(max - min, 1))) * (height - pad * 2));
        const x    = i * step - bw / 2;
        const y    = height - pad - barH;
        const rect = svgEl('rect', {
          x, y, width: bw, height: barH,
          fill: color, rx: 1,
          opacity: animate ? 0 : 1,
        });
        if (animate) {
          rect.style.transition = `opacity .3s ease ${i * 20}ms, height .4s ease ${i * 20}ms`;
          requestAnimationFrame(() => requestAnimationFrame(() => { rect.setAttribute('opacity', 1); }));
        }
        svg.appendChild(rect);
      });
    } else {
      // Compute points
      const pts = data.map((v, i) => ({
        x: i * step,
        y: v != null ? scaleY(v, min, max, height, pad) : null,
      }));

      const valid = pts.filter(p => p.y != null);
      if (!valid.length) { this.el.innerHTML = ''; return; }

      // Line path
      const d = valid.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

      if (type === 'area') {
        const areaD = `${d} L ${valid[valid.length - 1].x} ${height - pad} L ${valid[0].x} ${height - pad} Z`;
        svg.appendChild(svgEl('path', {
          d: areaD,
          fill: color,
          'fill-opacity': fillOpacity,
          stroke: 'none',
        }));
      }

      const line = svgEl('path', {
        d,
        fill: 'none',
        stroke: color,
        'stroke-width': lineWidth,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      });

      if (animate) {
        const len = line.getTotalLength?.() || 500;
        line.style.strokeDasharray = len;
        line.style.strokeDashoffset = len;
        line.style.transition = 'stroke-dashoffset .6s ease';
        requestAnimationFrame(() => requestAnimationFrame(() => { line.style.strokeDashoffset = 0; }));
      }
      svg.appendChild(line);

      // Last value dot
      if (showDots && valid.length) {
        const last = valid[valid.length - 1];
        svg.appendChild(svgEl('circle', {
          cx: last.x, cy: last.y, r: 3,
          fill: color, stroke: '#fff', 'stroke-width': 1.5,
        }));
      }
    }

    this.el.innerHTML = '';
    this.el.appendChild(svg);

    // Tooltip
    if (this.opts.showTooltip) this._bindTooltip(svg, data, min, max, width, height);
  }

  _bindTooltip(svg, data, min, max, w, h) {
    const n    = data.length;
    const step = w / Math.max(n - 1, 1);
    const tip  = document.createElement('div');
    tip.style.cssText = 'position:fixed;padding:4px 8px;background:#1e293b;color:#f1f5f9;border-radius:5px;font-size:11px;font-family:"DM Sans",system-ui;pointer-events:none;opacity:0;transition:opacity .12s;z-index:9999;white-space:nowrap';
    document.body.appendChild(tip);

    svg.addEventListener('mousemove', (e) => {
      const rect = svg.getBoundingClientRect();
      const x    = e.clientX - rect.left;
      const idx  = Math.round(x / step);
      if (idx >= 0 && idx < n && data[idx] != null) {
        tip.textContent = typeof data[idx] === 'number'
          ? data[idx].toLocaleString('vi-VN')
          : data[idx];
        tip.style.left    = (e.clientX + 10) + 'px';
        tip.style.top     = (e.clientY - 28) + 'px';
        tip.style.opacity = '1';
      }
    });
    svg.addEventListener('mouseleave', () => { tip.style.opacity = '0'; });
  }

  setData(data) {
    this.opts.data = data;
    this._render();
  }

  /** Factory for grid cellTemplate */
  static cellTemplate(field, opts = {}) {
    return (val, row) => {
      const div = document.createElement('div');
      div.style.cssText = 'display:inline-block;vertical-align:middle';
      const sp = new Sparkline(div, { ...opts, data: Array.isArray(val) ? val : [val] });
      return div.outerHTML;
    };
  }
}

// ═══════════════════════════════════════════════════════════
// DONUT CHART
// ═══════════════════════════════════════════════════════════
export class DonutChart {
  /**
   * @param {HTMLElement|string} container
   * @param {object} opts
   *   opts.data       [{ label, value, color? }]
   *   opts.size       number (px) — diameter
   *   opts.thickness  number (px) — ring thickness
   *   opts.showLegend boolean
   *   opts.centerText string | null
   *   opts.animate    boolean
   */
  constructor(container, opts = {}) {
    this.el = typeof container === 'string' ? document.querySelector(container) : container;
    this.opts = {
      data:        opts.data        || [],
      size:        opts.size        || 140,
      thickness:   opts.thickness   || 28,
      showLegend:  opts.showLegend  !== false,
      centerText:  opts.centerText  || null,
      centerSub:   opts.centerSub   || '',
      animate:     opts.animate     !== false,
      gap:         opts.gap         || 2,
    };
    this._render();
  }

  _render() {
    const { data, size, thickness, showLegend, centerText, centerSub, animate, gap } = this.opts;
    if (!data.length) { this.el.innerHTML = ''; return; }

    const total  = data.reduce((s, d) => s + (d.value || 0), 0);
    if (!total)  { this.el.innerHTML = ''; return; }

    const r      = (size - thickness) / 2;
    const cx     = size / 2;
    const cy     = size / 2;
    const circ   = 2 * Math.PI * r;

    const wrap   = document.createElement('div');
    wrap.style.cssText = `display:flex;align-items:center;gap:16px;flex-wrap:wrap;font-family:'DM Sans',system-ui,sans-serif`;

    const svg    = svgEl('svg', { width: size, height: size, viewBox: `0 0 ${size} ${size}` });

    // Background ring
    svg.appendChild(svgEl('circle', {
      cx, cy, r,
      fill: 'none',
      stroke: '#f1f5f9',
      'stroke-width': thickness,
    }));

    let offset = -Math.PI / 2; // start from top
    const gapRad = gap / r;

    data.forEach((seg, i) => {
      const color = seg.color || PALETTE[i % PALETTE.length];
      const frac  = (seg.value || 0) / total;
      const arc   = frac * 2 * Math.PI - (data.length > 1 ? gapRad : 0);
      const dash  = arc * r;
      const start = offset + (data.length > 1 ? gapRad / 2 : 0);

      const arc_el = svgEl('circle', {
        cx, cy, r,
        fill: 'none',
        stroke: color,
        'stroke-width': thickness,
        'stroke-dasharray': `${dash} ${circ}`,
        'stroke-dashoffset': -start * r,
        'stroke-linecap': 'round',
      });

      if (animate) {
        arc_el.style.strokeDasharray = `0 ${circ}`;
        arc_el.style.transition = `stroke-dasharray .6s ease ${i * 80}ms`;
        requestAnimationFrame(() => requestAnimationFrame(() => {
          arc_el.style.strokeDasharray = `${dash} ${circ}`;
        }));
      }

      // Hover
      arc_el.style.cursor = 'pointer';
      arc_el.addEventListener('mouseenter', () => { arc_el.style.opacity = '.75'; arc_el.style.strokeWidth = thickness + 4; });
      arc_el.addEventListener('mouseleave', () => { arc_el.style.opacity = '1';   arc_el.style.strokeWidth = thickness; });

      svg.appendChild(arc_el);
      offset += arc + (data.length > 1 ? gapRad : 0);
    });

    // Center text
    if (centerText !== null) {
      const textEl = svgEl('text', { x: cx, y: cy - 4, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-family': "'DM Sans',system-ui", 'font-size': size / 7, 'font-weight': '800', fill: '#0f172a' });
      textEl.textContent = centerText;
      svg.appendChild(textEl);
      if (centerSub) {
        const sub = svgEl('text', { x: cx, y: cy + size / 8, 'text-anchor': 'middle', 'font-family': "'DM Sans',system-ui", 'font-size': size / 10, fill: '#94a3b8' });
        sub.textContent = centerSub;
        svg.appendChild(sub);
      }
    }

    wrap.appendChild(svg);

    // Legend
    if (showLegend) {
      const legend = document.createElement('div');
      legend.style.cssText = 'display:flex;flex-direction:column;gap:6px;font-size:12px';
      data.forEach((seg, i) => {
        const color = seg.color || PALETTE[i % PALETTE.length];
        const pct   = ((seg.value / total) * 100).toFixed(1);
        const row   = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;gap:7px';
        row.innerHTML = `
          <span style="width:10px;height:10px;border-radius:50%;background:${color};flex-shrink:0"></span>
          <span style="color:#374151;font-weight:600;white-space:nowrap">${esc(seg.label)}</span>
          <span style="color:#94a3b8;margin-left:auto;padding-left:12px;font-variant-numeric:tabular-nums">${pct}%</span>`;
        legend.appendChild(row);
      });
      wrap.appendChild(legend);
    }

    this.el.innerHTML = '';
    this.el.appendChild(wrap);
  }

  setData(data) { this.opts.data = data; this._render(); }
}

// ═══════════════════════════════════════════════════════════
// MINI BAR CHART (grouped/stacked)
// ═══════════════════════════════════════════════════════════
export class MiniBarChart {
  constructor(container, opts = {}) {
    this.el = typeof container === 'string' ? document.querySelector(container) : container;
    this.opts = {
      data:       opts.data       || [],  // [{ label, values: [n, n, ...] }] or [{ label, value }]
      colors:     opts.colors     || PALETTE,
      width:      opts.width      || 260,
      height:     opts.height     || 140,
      barPad:     opts.barPad     || 0.2,
      showLabels: opts.showLabels !== false,
      showValues: opts.showValues !== false,
      horizontal: opts.horizontal || false,
      animate:    opts.animate    !== false,
    };
    this._render();
  }

  _render() {
    const { data, colors, width, height, barPad, showLabels, showValues, animate } = this.opts;
    if (!data.length) { this.el.innerHTML = ''; return; }

    const padL = 8, padR = 8, padT = 16, padB = showLabels ? 28 : 12;
    const innerW = width  - padL - padR;
    const innerH = height - padT - padB;

    // Normalize: support both {label, value} and {label, values:[]}
    const normalized = data.map(d => ({
      label:  d.label || '',
      values: Array.isArray(d.values) ? d.values : [d.value || 0],
    }));

    const seriesCount = Math.max(...normalized.map(d => d.values.length));
    const allVals     = normalized.flatMap(d => d.values).filter(v => v != null);
    const maxVal      = Math.max(...allVals, 1);
    const groupW      = innerW / normalized.length;
    const barW        = (groupW * (1 - barPad)) / seriesCount;

    const svg = svgEl('svg', { width, height, style: 'overflow:visible;display:block' });
    const g   = svgEl('g',   { transform: `translate(${padL},${padT})` });

    // Grid lines
    [0.25, 0.5, 0.75, 1].forEach(f => {
      const y = innerH * (1 - f);
      const line = svgEl('line', { x1: 0, x2: innerW, y1: y, y2: y, stroke: '#f1f5f9', 'stroke-width': 1 });
      g.appendChild(line);
    });

    normalized.forEach((group, gi) => {
      const groupX = gi * groupW + groupW * barPad / 2;

      group.values.forEach((val, si) => {
        if (val == null) return;
        const barH  = Math.max(2, (val / maxVal) * innerH);
        const x     = groupX + si * barW;
        const y     = innerH - barH;
        const color = colors[si % colors.length];

        const rect  = svgEl('rect', {
          x, y: animate ? innerH : y,
          width: barW - 1, height: animate ? 0 : barH,
          fill: color, rx: 2,
        });

        if (animate) {
          rect.style.transition = `y .45s ease ${(gi * seriesCount + si) * 40}ms, height .45s ease ${(gi * seriesCount + si) * 40}ms`;
          requestAnimationFrame(() => requestAnimationFrame(() => {
            rect.setAttribute('y', y);
            rect.setAttribute('height', barH);
          }));
        }
        g.appendChild(rect);

        // Value label on top
        if (showValues && barH > 14) {
          const vt = svgEl('text', {
            x: x + (barW - 1) / 2, y: y - 3,
            'text-anchor': 'middle',
            'font-size': 9,
            'font-family': "'DM Sans',system-ui",
            fill: '#64748b',
          });
          vt.textContent = val >= 1000
            ? (val / 1000000 >= 1 ? (val/1000000).toFixed(1) + 'M' : (val/1000).toFixed(0) + 'K')
            : val;
          g.appendChild(vt);
        }
      });

      // X label
      if (showLabels) {
        const lbl = svgEl('text', {
          x: groupX + (groupW * (1 - barPad)) / 2, y: innerH + 14,
          'text-anchor': 'middle',
          'font-size': 10,
          'font-family': "'DM Sans',system-ui",
          fill: '#94a3b8',
        });
        lbl.textContent = group.label.length > 8 ? group.label.slice(0, 7) + '…' : group.label;
        g.appendChild(lbl);
      }
    });

    svg.appendChild(g);
    this.el.innerHTML = '';
    this.el.appendChild(svg);
  }

  setData(data) { this.opts.data = data; this._render(); }
}

// ═══════════════════════════════════════════════════════════
// CHART PANEL  (full summary panel with multiple charts)
// ═══════════════════════════════════════════════════════════
export class ChartPanel {
  /**
   * Render a stats + chart panel above/below a grid.
   * @param {HTMLElement|string} container
   * @param {object} opts
   *   opts.title    string
   *   opts.metrics  [{ label, value, change, color, sparkData, sparkType }]
   *   opts.charts   [{ type:'donut'|'bar', title, ... }]
   */
  constructor(container, opts = {}) {
    this.el = typeof container === 'string' ? document.querySelector(container) : container;
    this.opts = { title: '', metrics: [], charts: [], ...opts };
    this._render();
  }

  _render() {
    const { title, metrics, charts } = this.opts;
    this.el.innerHTML = '';
    this.el.className += ' apx-chart-panel';

    if (title) {
      const h = document.createElement('div');
      h.className = 'apx-cp-title';
      h.textContent = title;
      this.el.appendChild(h);
    }

    // Metric cards
    if (metrics.length) {
      const grid = document.createElement('div');
      grid.className = 'apx-cp-metrics';
      metrics.forEach(m => {
        const card = document.createElement('div');
        card.className = 'apx-cp-metric';
        const isPos  = typeof m.change === 'number' ? m.change >= 0 : true;
        const chgStr = m.change != null ? `${isPos ? '▲' : '▼'} ${Math.abs(m.change)}%` : '';
        card.innerHTML = `
          <div class="apx-cp-metric-label">${esc(m.label)}</div>
          <div class="apx-cp-metric-value" style="color:${esc(m.color || '#0f172a')}">${esc(m.value)}</div>
          ${chgStr ? `<div class="apx-cp-metric-change ${isPos ? 'pos' : 'neg'}">${chgStr}</div>` : ''}
          <div class="apx-cp-metric-spark" id="sp_${Math.random().toString(36).slice(2,8)}"></div>
        `;
        grid.appendChild(card);

        if (m.sparkData?.length) {
          const spEl = card.querySelector('.apx-cp-metric-spark');
          new Sparkline(spEl, {
            data:   m.sparkData,
            type:   m.sparkType || 'area',
            color:  m.color || PALETTE[0],
            width:  120,
            height: 32,
            showDots: false,
          });
        }
      });
      this.el.appendChild(grid);
    }

    // Chart area
    if (charts.length) {
      const row = document.createElement('div');
      row.className = 'apx-cp-charts';
      charts.forEach(ch => {
        const card = document.createElement('div');
        card.className = 'apx-cp-chart-card';
        if (ch.title) {
          const t = document.createElement('div');
          t.className = 'apx-cp-chart-title';
          t.textContent = ch.title;
          card.appendChild(t);
        }
        const wrap = document.createElement('div');
        card.appendChild(wrap);
        row.appendChild(card);

        if (ch.type === 'donut') {
          new DonutChart(wrap, ch);
        } else if (ch.type === 'bar' || ch.type === 'minbar') {
          new MiniBarChart(wrap, ch);
        } else if (ch.type === 'sparkline') {
          new Sparkline(wrap, ch);
        }
      });
      this.el.appendChild(row);
    }
  }

  update(opts) {
    Object.assign(this.opts, opts);
    this._render();
  }
}
