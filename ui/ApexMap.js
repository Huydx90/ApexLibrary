/**
 * ApexGrid v2.0 — ApexMap.js
 * Thay dxMap (bản đồ có marker). Wrap Leaflet — API ổn định, phổ biến
 * nhiều năm, phù hợp để wrap tin cậy hơn tự viết render bản đồ từ đầu.
 *
 * BẮT BUỘC include Leaflet trước khi dùng class này:
 *   <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css">
 *   <script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js"></script>
 *
 * 2 chế độ:
 *   mode: 'geo'       — bản đồ thế giới thật (mặc định, dùng OpenStreetMap tile)
 *   mode: 'floorplan' — bản đồ mặt bằng nhà máy (ảnh tĩnh + toạ độ pixel x/y),
 *                        dùng cho SCADA hiển thị vị trí AGV/máy trên sơ đồ
 *                        nhà xưởng — đây là use-case thực tế phổ biến hơn
 *                        bản đồ địa lý thật trong app công nghiệp.
 *
 * KHÔNG che phủ dxVectorMap dạng choropleth (tô màu vùng theo GeoJSON) —
 * cần bộ dữ liệu ranh giới vùng riêng, ngoài phạm vi Tier 3 này. Phần lớn
 * nhu cầu SCADA thực tế là "chấm marker lên sơ đồ", nên ưu tiên che phủ
 * đúng phần đó trước.
 *
 * Usage — bản đồ thật:
 *   new ApexMap('#map1', {
 *     center: [21.0285, 105.8542], zoom: 13,
 *     markers: [{ lat: 21.03, lng: 105.85, label: 'Kho A', color: 'green' }],
 *     onMarkerClick: (marker) => console.log(marker),
 *   });
 *
 * Usage — sơ đồ nhà máy (ảnh tĩnh):
 *   new ApexMap('#map2', {
 *     mode: 'floorplan',
 *     imageUrl: '/floorplan.png', imageWidth: 1200, imageHeight: 800,
 *     markers: [{ x: 300, y: 150, label: 'AGV01', color: '#16a34a' }],
 *   });
 *
 * DevExpress → Apex:
 *   $(sel).dxMap(opts)                    → new ApexMap(sel, opts)
 *   opts.center / opts.zoom / opts.markers → giữ gần như nguyên tên
 *   marker.location: [lat,lng]             → marker.lat/marker.lng (geo) hoặc marker.x/marker.y (floorplan)
 */

export class ApexMap {
  constructor(el, opts = {}) {
    this.el   = typeof el === 'string' ? document.querySelector(el) : el;
    this.opts = {
      mode: 'geo',                 // 'geo' | 'floorplan'
      center: [21.0285, 105.8542],
      zoom: 13,
      tileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      tileAttribution: '&copy; OpenStreetMap contributors',
      imageUrl: null,              // bắt buộc nếu mode:'floorplan'
      imageWidth: 1000,
      imageHeight: 1000,
      markers: [],                 // geo: [{lat,lng,label,color}]  floorplan: [{x,y,label,color}]
      height: 400,
      onMarkerClick: null,
      onMapClick: null,
      ...opts,
    };
    this._markerLayers = [];

    if (typeof window.L === 'undefined') {
      this.el.innerHTML = `<div class="apx-chart-error">⚠ Leaflet chưa được include. Thêm
        &lt;link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"&gt;
        và &lt;script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js"&gt;&lt;/script&gt;
        trước khi dùng ApexMap.</div>`;
      return;
    }

    this._build();
  }

  _build() {
    this.el.innerHTML = '';
    this.el.style.height = this.opts.height + 'px';

    if (this.opts.mode === 'floorplan') {
      this._buildFloorplan();
    } else {
      this._buildGeo();
    }

    if (this.opts.onMapClick) {
      this._map.on('click', (e) => this.opts.onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng, component: this }));
    }

    this._renderMarkers();
  }

  _buildGeo() {
    this._map = window.L.map(this.el).setView(this.opts.center, this.opts.zoom);
    window.L.tileLayer(this.opts.tileUrl, { attribution: this.opts.tileAttribution, maxZoom: 19 }).addTo(this._map);
  }

  _buildFloorplan() {
    // CRS.Simple: toạ độ phẳng theo pixel ảnh, không phải lat/lng địa lý —
    // đúng bản chất "sơ đồ mặt bằng" thay vì bản đồ thế giới thật.
    this._map = window.L.map(this.el, { crs: window.L.CRS.Simple, minZoom: -3 });
    const w = this.opts.imageWidth, h = this.opts.imageHeight;
    const bounds = [[0, 0], [h, w]];
    if (this.opts.imageUrl) window.L.imageOverlay(this.opts.imageUrl, bounds).addTo(this._map);
    this._map.fitBounds(bounds);
  }

  _floorplanLatLng(x, y) {
    // Leaflet CRS.Simple dùng hệ [lat=y_lật_ngược, lng=x] — quy đổi để x/y
    // người dùng truyền vào khớp trực quan với ảnh (gốc trên-trái).
    return [this.opts.imageHeight - y, x];
  }

  _renderMarkers() {
    this._markerLayers.forEach(m => this._map.removeLayer(m));
    this._markerLayers = [];

    (this.opts.markers || []).forEach(marker => {
      const latlng = this.opts.mode === 'floorplan'
        ? this._floorplanLatLng(marker.x, marker.y)
        : [marker.lat, marker.lng];

      const icon = window.L.divIcon({
        className: 'apx-map-marker',
        html: `<div class="apx-map-marker-dot" style="background:${marker.color || '#2563eb'}"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });

      const layer = window.L.marker(latlng, { icon }).addTo(this._map);
      if (marker.label) layer.bindTooltip(marker.label, { permanent: false, direction: 'top' });
      if (this.opts.onMarkerClick) {
        layer.on('click', () => this.opts.onMarkerClick({ marker, component: this }));
      }
      this._markerLayers.push(layer);
    });
  }

  // ── Public API ───────────────────────────────────────────
  option(name, value) {
    if (arguments.length === 1) return this.opts[name];
    this.opts[name] = value;
    if (name === 'markers') { this._renderMarkers(); return this; }
    this._rebuild();
    return this;
  }
  setMarkers(markers) { this.opts.markers = markers; this._renderMarkers(); return this; }
  setCenter(center, zoom) { this._map?.setView(center, zoom ?? this.opts.zoom); return this; }
  /** Truy cập trực tiếp instance Leaflet gốc — dùng khi cần API nâng cao mà ApexMap chưa bọc */
  getMapInstance() { return this._map; }

  _rebuild() { this._map?.remove(); this._build(); }
  refresh() { this._map?.invalidateSize(); return this; }
  destroy() { this._map?.remove(); this.el.innerHTML = ''; }
}

export default ApexMap;
