/**
 * ApexGrid v2.0 — ApexChart.js
 * Thay dxChart. KHÔNG tự vẽ chart từ đầu — wrap Chart.js (biểu đồ line/bar/
 * area/spline/scatter, multi-axis, zoom/pan) vì tự viết lại toàn bộ hệ
 * thống trục/legend/tooltip/zoom từ số 0 sẽ rất tốn công và dễ sai mà
 * không mang lại lợi ích gì so với dùng thư viện đã được kiểm chứng rộng
 * rãi.
 *
 * BẮT BUỘC include Chart.js trước khi dùng class này (không tự động tải):
 *   <script src="https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.4/chart.umd.min.js"></script>
 *
 * Muốn zoom/pan (opts.zoomAndPan) thì include thêm plugin (tùy chọn —
 * không có plugin thì opts.zoomAndPan bị bỏ qua, không lỗi):
 *   <script src="https://cdnjs.cloudflare.com/ajax/libs/chartjs-plugin-zoom/2.0.1/chartjs-plugin-zoom.min.js"></script>
 *
 * Usage (API cố tình đặt gần giống dxChart để dễ migrate):
 *   new ApexChart('#chart1', {
 *     dataSource: [{ month: 'T1', revenue: 120, cost: 80 }, ...],
 *     commonSeriesSettings: { argumentField: 'month', type: 'line' },
 *     series: [
 *       { valueField: 'revenue', name: 'Doanh thu' },
 *       { valueField: 'cost', name: 'Chi phí', type: 'bar', axis: 'secondary' },
 *     ],
 *     valueAxis: [{ name: 'primary' }, { name: 'secondary', position: 'right' }],
 *     legend: { visible: true },
 *     zoomAndPan: { argumentAxis: 'both' },
 *   });
 *
 * DevExpress → Apex:
 *   $(sel).dxChart(opts)              → new ApexChart(sel, opts)
 *   opts.dataSource/series/commonSeriesSettings/argumentAxis/valueAxis/
 *   legend/tooltip                     → giữ gần như nguyên tên & shape
 *   opts.zoomAndPan                    → cần thêm plugin chartjs-plugin-zoom (xem trên)
 *   chart.option('dataSource', data)  → dùng để nạp dữ liệu mới, animate lại
 */

import { TypeSystem } from '../core/TypeSystem.js';

const CHART_TYPE_MAP = {
  line:            { type: 'line',  fill: false, tension: 0 },
  spline:          { type: 'line',  fill: false, tension: 0.35 },
  area:            { type: 'line',  fill: true,  tension: 0 },
  splinearea:      { type: 'line',  fill: true,  tension: 0.35 },
  bar:             { type: 'bar',   fill: false, tension: 0 },
  stackedbar:      { type: 'bar',   fill: false, tension: 0, stack: 'apx-stack' },
  fullstackedbar:  { type: 'bar',   fill: false, tension: 0, stack: 'apx-stack' },
  scatter:         { type: 'scatter', fill: false, tension: 0 },
};

const PALETTE = ['#2563eb','#7c3aed','#db2777','#dc2626','#d97706','#16a34a','#0891b2','#9333ea'];

export class ApexChart {
  constructor(el, opts = {}) {
    this.el = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      dataSource: [],
      commonSeriesSettings: { argumentField: 'arg', type: 'line' },
      series: [],                 // [{ valueField, argumentField?, name, type?, color?, axis? }]
      argumentAxis: {},           // { title, label: { format } }
      valueAxis: {},              // objeto ou array (multi-axis): { name, position:'left'|'right', title }
      legend: { visible: true, position: 'outside' },
      tooltip: { enabled: true },
      zoomAndPan: null,           // { argumentAxis: 'none'|'pan'|'zoom'|'both', valueAxis: '...' }
      title: null,
      height: null,
      onPointClick: null,
      ...opts,
    };

    if (typeof window.Chart === 'undefined') {
      this.el.innerHTML = `<div class="apx-chart-error">⚠ Chart.js chưa được include. Thêm
        &lt;script src="https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.4/chart.umd.min.js"&gt;&lt;/script&gt;
        trước khi dùng ApexChart.</div>`;
      return;
    }

    this._build();
  }

  _resolveSeriesDef(s) {
    const common = this.opts.commonSeriesSettings || {};
    return {
      argumentField: s.argumentField || common.argumentField || 'arg',
      valueField:    s.valueField,
      name:          s.name || s.valueField,
      type:          s.type || common.type || 'line',
      color:         s.color || null,
      axis:          s.axis || null,   // tên value axis (khớp valueAxis[].name) cho trục phụ
    };
  }

  _valueAxes() {
    const va = this.opts.valueAxis;
    if (Array.isArray(va) && va.length) return va;
    if (va && typeof va === 'object') return [{ name: 'primary', ...va }];
    return [{ name: 'primary' }];
  }

  _build() {
    this.el.innerHTML = '';
    if (this.opts.title) {
      const t = document.createElement('div');
      t.className = 'apx-chart-title';
      t.textContent = typeof this.opts.title === 'string' ? this.opts.title : this.opts.title.text;
      this.el.appendChild(t);
    }
    this._canvas = document.createElement('canvas');
    if (this.opts.height) this._canvas.style.height = this.opts.height + 'px';
    this.el.appendChild(this._canvas);

    const seriesDefs = (this.opts.series.length ? this.opts.series : [{}]).map(s => this._resolveSeriesDef(s));
    const argField = seriesDefs[0].argumentField;
    const labels = this.opts.dataSource.map(row => row[argField]);
    this._labels = labels; // dùng bởi _buildArgumentScale() để format nhãn trục X
    const valueAxes = this._valueAxes();

    const datasets = seriesDefs.map((s, i) => {
      const cfg = CHART_TYPE_MAP[s.type] || CHART_TYPE_MAP.line;
      const color = s.color || PALETTE[i % PALETTE.length];
      const axisIdx = s.axis ? valueAxes.findIndex(a => a.name === s.axis) : 0;
      return {
        type: cfg.type,
        label: s.name,
        data: this.opts.dataSource.map(row => row[s.valueField]),
        borderColor: color,
        backgroundColor: cfg.fill ? color + '33' : color,
        fill: cfg.fill,
        tension: cfg.tension,
        stack: cfg.stack,
        yAxisID: `y${axisIdx >= 0 ? axisIdx : 0}`,
        pointRadius: cfg.type === 'scatter' ? 4 : 2,
      };
    });

    const scales = { x: this._buildArgumentScale() };
    valueAxes.forEach((ax, i) => {
      scales[`y${i}`] = this._buildValueScale(ax, i);
    });

    const pluginsCfg = {
      legend: { display: !!(this.opts.legend?.visible ?? true), position: this._legendPos() },
      tooltip: { enabled: this.opts.tooltip?.enabled !== false },
    };
    if (this.opts.zoomAndPan) {
      const zp = this.opts.zoomAndPan;
      const enabledOnArg = zp.argumentAxis && zp.argumentAxis !== 'none';
      const enabledOnVal = zp.valueAxis && zp.valueAxis !== 'none';
      pluginsCfg.zoom = {
        pan:  { enabled: enabledOnArg || enabledOnVal, mode: enabledOnArg && enabledOnVal ? 'xy' : enabledOnArg ? 'x' : 'y' },
        zoom: {
          wheel: { enabled: enabledOnArg || enabledOnVal },
          pinch: { enabled: enabledOnArg || enabledOnVal },
          mode: enabledOnArg && enabledOnVal ? 'xy' : enabledOnArg ? 'x' : 'y',
        },
      };
      // Nếu chartjs-plugin-zoom chưa được include, Chart.js im lặng bỏ qua
      // option 'zoom' không xác định — không throw lỗi, chỉ đơn giản
      // không có tính năng zoom (fail gracefully).
    }

    this._chart = new window.Chart(this._canvas, {
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales,
        plugins: pluginsCfg,
        onClick: this.opts.onPointClick ? (evt, elements) => {
          if (!elements.length) return;
          const el0 = elements[0];
          const row = this.opts.dataSource[el0.index];
          this.opts.onPointClick({ target: { argument: row?.[argField], value: row?.[seriesDefs[el0.datasetIndex]?.valueField] }, row, component: this });
        } : undefined,
      },
    });
  }

  _legendPos() {
    const p = this.opts.legend?.position;
    if (p === 'outside' || !p) return 'top';
    return p; // 'top' | 'bottom' | 'left' | 'right'
  }

  _buildArgumentScale() {
    const ax = this.opts.argumentAxis || {};
    const fmt = ax.label?.format;
    return {
      title: { display: !!ax.title, text: ax.title?.text || ax.title || '' },
      ticks: fmt ? {
        // Chart.js truyền index của tick — dùng index để tra lại nhãn gốc
        // đã lưu ở this._labels (KHÔNG dùng this.el._labelsCache — biến đó
        // không tồn tại, đây chính là bug cũ khiến format luôn ra undefined).
        callback: (value, index) => this._fmt(this._labels?.[index], fmt),
      } : undefined,
    };
  }

  _buildValueScale(ax, index) {
    return {
      position: ax.position || (index === 0 ? 'left' : 'right'),
      title: { display: !!ax.title, text: (typeof ax.title === 'string' ? ax.title : ax.title?.text) || ax.name || '' },
      grid: { drawOnChartArea: index === 0 },
    };
  }

  _fmt(rawLabel, format) {
    if (rawLabel === undefined || rawLabel === null) return rawLabel;
    const d = new Date(rawLabel);
    // Chỉ format như ngày nếu rawLabel thực sự parse được thành ngày hợp lệ
    // (argumentField có thể là category/string thường — không ép format
    // trong trường hợp đó, trả nguyên giá trị).
    return isNaN(d) ? rawLabel : TypeSystem.formatDate(d, format);
  }

  // ── Public API (đặt tên gần giống instance method của dxChart) ──
  option(name, value) {
    if (arguments.length === 1) return this.opts[name];
    this.opts[name] = value;
    if (name === 'dataSource') this._updateData(value);
    else if (name === 'series' || name === 'commonSeriesSettings' || name === 'valueAxis' || name === 'argumentAxis') {
      // Đổi cấu trúc (số lượng series, trục...) thì bắt buộc phải rebuild lại
      // toàn bộ — không có cách nào "update" nhẹ cho việc này.
      this._rebuild();
    }
    return this;
  }

  /**
   * Cập nhật dữ liệu tại chỗ (KHÔNG destroy canvas) để Chart.js tự animate
   * transition mượt, tránh nhấp nháy. Chỉ ghi đè labels + data của từng
   * dataset rồi gọi chart.update() — đây là cách Chart.js khuyến nghị để
   * cập nhật dữ liệu định kỳ (xem https://www.chartjs.org/docs/latest/developers/updates.html).
   *
   * Nếu chart chưa tồn tại (chưa build lần nào, hoặc Chart.js chưa include)
   * thì fallback về build đầy đủ.
   */
  _updateData(newDataSource) {
    if (!this._chart) { this._build(); return; }

    const seriesDefs = (this.opts.series.length ? this.opts.series : [{}]).map(s => this._resolveSeriesDef(s));
    const argField = seriesDefs[0].argumentField;
    const labels = newDataSource.map(row => row[argField]);
    this._labels = labels;

    // Nếu số lượng series thay đổi so với lúc build (ví dụ series được thêm/bớt
    // động qua dataSource khác cấu trúc) thì không thể update an toàn — rebuild.
    if (this._chart.data.datasets.length !== seriesDefs.length) {
      this._rebuild();
      return;
    }

    this._chart.data.labels = labels;
    seriesDefs.forEach((s, i) => {
      this._chart.data.datasets[i].data = newDataSource.map(row => row[s.valueField]);
    });

    this._chart.update();
  }

  _rebuild() {
    this._chart?.destroy();
    this._build();
  }

  /** Truy cập trực tiếp instance Chart.js gốc — dùng khi cần API nâng cao mà ApexChart chưa bọc */
  getChartInstance() { return this._chart; }

  render() { this._rebuild(); return this; }
  refresh() { this._rebuild(); return this; }
  resetZoom() { this._chart?.resetZoom?.(); return this; }
  exportTo() { console.warn('ApexChart.exportTo: dùng Chart.js API gốc — getChartInstance().toBase64Image()'); }
  destroy() { this._chart?.destroy(); this.el.innerHTML = ''; }
}

export default ApexChart;
