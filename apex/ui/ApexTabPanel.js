/**
 * ApexGrid v2.0 — ApexTabPanel.js
 * Tab container. Replaces DevExpress dxTabPanel.
 *
 * Lazy rendering: itemTemplate(data, index, element) is only invoked the
 * FIRST time a tab is activated, and the rendered element is cached — so
 * expensive content (e.g. an ApexGrid instance per tab, like in the AGV
 * settings screen) is built once, not rebuilt on every tab switch.
 *
 * Usage:
 *   new ApexTabPanel('#tabPanel', {
 *     height: 'auto',
 *     items: [{ title: 'LINE FRONT' }, { title: 'BARCODE' }],
 *     onSelectionChanged(e) { console.log(e.addedItems[0].title); },
 *     itemTemplate(data, index, element) {
 *       // element is a plain DOM node — build/append your grid here
 *     }
 *   });
 *
 * DevExpress → Apex mapping:
 *   $(sel).dxTabPanel(opts)                → new ApexTabPanel(sel, opts)
 *   items: [{ title }]                     → same
 *   itemTemplate(data, index, element)     → same signature, element is a
 *                                             plain DOM node (not jQuery)
 *   onSelectionChanged(e)                  → same shape: e.addedItems[0]
 *   swipeEnabled                           → basic touch-swipe supported
 *   animationEnabled                       → CSS fade only (no slide)
 */

export class ApexTabPanel {
  constructor(el, opts = {}) {
    this.el = typeof el === 'string' ? document.querySelector(el) : el;
    if (!this.el) throw new Error(`ApexTabPanel: element not found for "${el}"`);

    this.opts = {
      height: 'auto',
      swipeEnabled: false,
      animationEnabled: true,
      selectedIndex: 0,
      items: [],
      itemTemplate: null,       // (data, index, element) => void
      onSelectionChanged: null, // ({ addedItems, removedItems }) => void
      ...opts,
    };

    this._selectedIndex = -1;
    this._panes = [];   // { el, rendered }
    this._tabs = [];    // header button elements

    this._build();
    this.selectTab(this.opts.selectedIndex || 0);
  }

  _build() {
    this.el.innerHTML = '';
    this.el.classList.add('apx-tabpanel');
    if (this.opts.height && this.opts.height !== 'auto') {
      this.el.style.height = typeof this.opts.height === 'number' ? this.opts.height + 'px' : this.opts.height;
    }

    this._header = document.createElement('div');
    this._header.className = 'apx-tabpanel-header';
    this._body = document.createElement('div');
    this._body.className = 'apx-tabpanel-body';

    this.opts.items.forEach((item, index) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'apx-tabpanel-tab';
      tab.textContent = item.title || `Tab ${index + 1}`;
      tab.addEventListener('click', () => this.selectTab(index));
      this._header.appendChild(tab);
      this._tabs.push(tab);

      const pane = document.createElement('div');
      pane.className = 'apx-tabpanel-pane';
      pane.style.display = 'none';
      this._body.appendChild(pane);
      this._panes.push({ el: pane, rendered: false });
    });

    this.el.appendChild(this._header);
    this.el.appendChild(this._body);

    if (this.opts.swipeEnabled) this._enableSwipe();
  }

  _enableSwipe() {
    let sx = null;
    this._body.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    this._body.addEventListener('touchend', (e) => {
      if (sx === null) return;
      const dx = e.changedTouches[0].clientX - sx;
      sx = null;
      if (Math.abs(dx) < 40) return;
      const next = dx < 0 ? this._selectedIndex + 1 : this._selectedIndex - 1;
      if (next >= 0 && next < this.opts.items.length) this.selectTab(next);
    }, { passive: true });
  }

  _renderPane(index) {
    const pane = this._panes[index];
    if (pane.rendered) return;
    pane.rendered = true;
    const data = this.opts.items[index];
    if (typeof this.opts.itemTemplate === 'function') {
      this.opts.itemTemplate(data, index, pane.el);
    } else if (data && data.text) {
      pane.el.textContent = data.text;
    }
  }

  // ── Public API ───────────────────────────────────────────
  selectTab(index) {
    if (index < 0 || index >= this.opts.items.length) return this;
    const prevIndex = this._selectedIndex;
    if (prevIndex === index) return this;

    this._tabs.forEach((t, i) => t.classList.toggle('apx-tabpanel-tab-active', i === index));
    this._panes.forEach((p, i) => {
      p.el.style.display = i === index ? '' : 'none';
      if (i === index && this.opts.animationEnabled) {
        p.el.classList.remove('apx-tabpanel-fade');
        // force reflow so the animation replays on repeated selection
        void p.el.offsetWidth;
        p.el.classList.add('apx-tabpanel-fade');
      }
    });

    this._renderPane(index);
    this._selectedIndex = index;

    if (typeof this.opts.onSelectionChanged === 'function') {
      this.opts.onSelectionChanged({
        addedItems: [this.opts.items[index]],
        removedItems: prevIndex >= 0 ? [this.opts.items[prevIndex]] : [],
        component: this,
      });
    }
    return this;
  }

  option(name, value) {
    if (arguments.length === 1) return this.opts[name];
    this.opts[name] = value;
    if (name === 'selectedIndex') this.selectTab(value);
    return this;
  }

  getSelectedIndex() {
    return this._selectedIndex;
  }

  refresh() {
    // force re-render of the currently active pane's content owner (e.g. an
    // ApexGrid inside it) — panes are responsible for their own refresh()
    const pane = this._panes[this._selectedIndex];
    if (pane) pane.rendered = false;
    this._renderPane(this._selectedIndex);
    return this;
  }

  dispose() {
    this.el.innerHTML = '';
  }
}

export default ApexTabPanel;
