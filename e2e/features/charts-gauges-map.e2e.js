// @ts-check
/**
 * Biểu đồ & hiển thị: Sparkline, DonutChart, MiniBarChart, ChartPanel,
 * CircularGauge, LinearGauge, BarGauge, ApexChart (Chart.js), ApexMap (Leaflet).
 * Chart.js / Leaflet được phục vụ từ node_modules (xem e2e/server.cjs).
 */
const { test, expect } = require('./_helpers');

test.describe('Micro-chart SVG', () => {
  test('Sparkline (line / bar), setData', async ({ page }) => {
    const [a, b] = await page.evaluate(() => {
      const a = mount(), b = mount();
      window.sp = new ApexGridV2.Sparkline(a, { data: [5, 9, 3, 12, 7], type: 'line', animate: false });
      new ApexGridV2.Sparkline(b, { data: [1, 2, 3], type: 'bar', animate: false });
      return [a, b];
    });
    await expect(page.locator(`${a} svg`)).toHaveCount(1);
    await expect(page.locator(`${a} svg path, ${a} svg polyline`).first()).toBeAttached();
    await expect(page.locator(`${b} svg rect`)).toHaveCount(3);
    await page.evaluate(() => sp.setData([1, 1, 1, 1, 1, 1, 1, 1]));
    await expect(page.locator(`${a} svg`)).toHaveCount(1);
  });

  test('DonutChart: mỗi phần 1 cung, chú thích có phần trăm', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount();
      new ApexGridV2.DonutChart(s, { data: [{ label: 'A', value: 50 }, { label: 'B', value: 30 }, { label: 'C', value: 20 }], centerText: '100', animate: false });
      return s;
    });
    await expect(page.locator(`${sel} svg circle, ${sel} svg path`)).not.toHaveCount(0);
    await expect(page.locator(sel)).toContainText('50.0%');
    await expect(page.locator(sel)).toContainText('100');
  });

  test('MiniBarChart & ChartPanel', async ({ page }) => {
    const [a, b] = await page.evaluate(() => {
      const a = mount(), b = mount();
      new ApexGridV2.MiniBarChart(a, { data: [{ label: 'T1', value: 10 }, { label: 'T2', value: 20 }], animate: false });
      new ApexGridV2.ChartPanel(b, {
        title: 'Tổng quan',
        metrics: [{ label: 'Doanh thu', value: '1,2 tỷ', change: 12, sparkData: [1, 3, 2, 5] }, { label: 'Đơn hàng', value: 340, change: -3 }],
      });
      return [a, b];
    });
    await expect(page.locator(`${a} svg rect`).first()).toBeAttached();
    await expect(page.locator(a)).toContainText('T2');
    await expect(page.locator(b)).toContainText('Doanh thu');
    await expect(page.locator(b)).toContainText('▲ 12%');
    await expect(page.locator(b)).toContainText('▼ 3%');
  });
});

test.describe('Gauge', () => {
  test('Circular / Linear: setValue chặn trong min–max', async ({ page }) => {
    const [c, l] = await page.evaluate(() => {
      const c = mount(), l = mount();
      window.cg = new ApexGridV2.CircularGauge(c, { value: 68, min: 0, max: 100, unit: '°C', decimals: 0 });
      window.lg = new ApexGridV2.LinearGauge(l, { value: 72, min: 0, max: 100, unit: '%' });
      return [c, l];
    });
    await expect(page.locator(c)).toContainText('68');
    await page.evaluate(() => { cg.setValue(90); lg.setValue(150); });
    expect(await page.evaluate(() => cg.getValue())).toBe(90);
    await expect(page.locator(c)).toContainText('90');
    expect(await page.evaluate(() => lg.getValue())).toBeLessThanOrEqual(100);
    await expect(page.locator(l)).toContainText('%');
  });

  test('BarGauge: nhiều giá trị + nhãn, setValues', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount();
      window.bg = new ApexGridV2.BarGauge(s, { values: [82, 67, 91], labels: ['Line A', 'Line B', 'Line C'], min: 0, max: 100 });
      return s;
    });
    await expect(page.locator(sel)).toContainText('Line B');
    await page.evaluate(() => bg.setValues([10, 20, 30]));
    expect(await page.evaluate(() => bg.getValues())).toEqual([10, 20, 30]);
  });
});

test.describe('ApexChart (Chart.js)', () => {
  test('line + bar 2 trục, đổi dataSource', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount('div', 'width:600px;height:320px');
      window.ch = new ApexGridV2.ApexChart(s, {
        dataSource: [{ m: 'T1', rev: 120, cost: 90 }, { m: 'T2', rev: 145, cost: 95 }, { m: 'T3', rev: 132, cost: 100 }],
        commonSeriesSettings: { argumentField: 'm', type: 'line' },
        series: [{ valueField: 'rev', name: 'Doanh thu' }, { valueField: 'cost', name: 'Chi phí', type: 'bar', axis: 'secondary' }],
        valueAxis: [{ name: 'primary' }, { name: 'secondary', position: 'right' }],
        legend: { visible: true },
      });
      return s;
    });
    await expect(page.locator(`${sel} canvas`)).toHaveCount(1);
    const info = await page.evaluate(() => {
      const c = ch.getChartInstance();
      return { labels: c.data.labels, sets: c.data.datasets.map(d => [d.label, d.type ?? c.config.type, d.data]) };
    });
    expect(info.labels).toEqual(['T1', 'T2', 'T3']);
    expect(info.sets[0]).toEqual(['Doanh thu', 'line', [120, 145, 132]]);
    expect(info.sets[1][0]).toBe('Chi phí');
    expect(info.sets[1][1]).toBe('bar');
    await page.evaluate(() => ch.option('dataSource', [{ m: 'T9', rev: 1, cost: 2 }]));
    expect(await page.evaluate(() => ch.getChartInstance().data.labels)).toEqual(['T9']);
  });
});

test.describe('ApexMap (Leaflet)', () => {
  test('floorplan: marker hiển thị, bấm marker → onMarkerClick, setMarkers', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount('div', 'width:700px');
      window.map = new ApexGridV2.ApexMap(s, {
        mode: 'floorplan', imageUrl: null, imageWidth: 800, imageHeight: 500, height: 360,
        markers: [{ x: 150, y: 120, label: 'AGV01', color: '#16a34a' }, { x: 420, y: 260, label: 'AGV02' }],
        onMarkerClick: e => log.push(e.marker.label),
      });
      return s;
    });
    const markers = page.locator(`${sel} .apx-map-marker`);
    await expect(markers).toHaveCount(2);
    await markers.nth(1).click();
    expect(await page.evaluate(() => log)).toEqual(['AGV02']);
    await page.evaluate(() => map.setMarkers([{ x: 10, y: 10, label: 'AGV09' }]));
    await expect(markers).toHaveCount(1);
    expect(await page.evaluate(() => !!map.getMapInstance())).toBe(true);
  });
});
