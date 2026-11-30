/**
 * ApexGrid v2.0 — QueryBuilder.js
 * Giao diện xây dựng điều kiện lọc phức tạp kiểu DevExpress/Jira.
 * Hỗ trợ nhóm AND/OR lồng nhau, drag-drop, undo/redo.
 */
import { TypeSystem, esc } from '../core/TypeSystem.js';

// ── Undo/Redo Stack ───────────────────────────────────────────
class HistoryStack {
  constructor(limit = 50) {
    this._undo = [];
    this._redo = [];
    this._limit = limit;
  }
  push(state) {
    this._undo.push(JSON.stringify(state));
    if (this._undo.length > this._limit) this._undo.shift();
    this._redo = [];
  }
  undo(current) {
    if (!this._undo.length) return null;
    this._redo.push(JSON.stringify(current));
    return JSON.parse(this._undo.pop());
  }
  redo(current) {
    if (!this._redo.length) return null;
    this._undo.push(JSON.stringify(current));
    return JSON.parse(this._redo.pop());
  }
  canUndo() { return this._undo.length > 0; }
  canRedo() { return this._redo.length > 0; }
}

export class QueryBuilder {
  constructor(container, options = {}) {
    this.container = typeof container === 'string'
      ? document.querySelector(container) : container;
    this.opts = {
      fields:     options.fields    || [],   // [{field, label, dataType}]
      value:      options.value     || null, // initial filter group
      onChange:   options.onChange  || null,
      maxDepth:   options.maxDepth  || 3,
      ...options,
    };

    this._history = new HistoryStack();
    this._group   = this.opts.value
      ? JSON.parse(JSON.stringify(this.opts.value))
      : this._emptyGroup();

    this._build();
  }

  // ── Public API ─────────────────────────────────────────
  getValue()  { return JSON.parse(JSON.stringify(this._group)); }
  setValue(g) { this._group = JSON.parse(JSON.stringify(g)); this._render(); }
  clear()     { this._saveHistory(); this._group = this._emptyGroup(); this._render(); this._change(); }

  undo() {
    const prev = this._history.undo(this._group);
    if (prev) { this._group = prev; this._render(); this._change(); }
    this._updateUndoButtons();
  }
  redo() {
    const next = this._history.redo(this._group);
    if (next) { this._group = next; this._render(); this._change(); }
    this._updateUndoButtons();
  }

  // ── Internal ───────────────────────────────────────────
  _emptyGroup(logic = 'and') {
    return { logic, rules: [] };
  }

  _build() {
    this.container.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'apx-qb-wrap';
    wrap.innerHTML = `
      <div class="apx-qb-toolbar">
        <span class="apx-qb-title">🔍 Bộ lọc nâng cao</span>
        <div class="apx-qb-actions">
          <button class="apx-qb-btn apx-qb-undo" title="Hoàn tác">↩</button>
          <button class="apx-qb-btn apx-qb-redo" title="Làm lại">↪</button>
          <button class="apx-qb-btn apx-qb-clear">✕ Xóa tất cả</button>
        </div>
      </div>
      <div class="apx-qb-body"></div>
    `;
    this.container.appendChild(wrap);

    this._$body  = wrap.querySelector('.apx-qb-body');
    this._$undo  = wrap.querySelector('.apx-qb-undo');
    this._$redo  = wrap.querySelector('.apx-qb-redo');

    wrap.querySelector('.apx-qb-clear').addEventListener('click', () => this.clear());
    this._$undo.addEventListener('click', () => this.undo());
    this._$redo.addEventListener('click', () => this.redo());

    this._render();
    this._updateUndoButtons();
  }

  _render() {
    this._$body.innerHTML = '';
    this._renderGroup(this._$body, this._group, 0);
    this._updateUndoButtons();
  }

  _renderGroup(parent, group, depth) {
    const el = document.createElement('div');
    el.className = `apx-qb-group apx-qb-depth-${depth}`;
    el.innerHTML = `
      <div class="apx-qb-group-header">
        <div class="apx-qb-logic-toggle">
          <button class="apx-logic-btn ${group.logic === 'and' ? 'active' : ''}" data-logic="and">VÀ</button>
          <button class="apx-logic-btn ${group.logic === 'or'  ? 'active' : ''}" data-logic="or">HOẶC</button>
        </div>
        <div class="apx-qb-group-actions">
          ${depth < this.opts.maxDepth ? `<button class="apx-qb-add-group apx-qb-btn">+ Nhóm</button>` : ''}
          <button class="apx-qb-add-rule apx-qb-btn apx-qb-btn-primary">+ Điều kiện</button>
          ${depth > 0 ? `<button class="apx-qb-del-group apx-qb-btn apx-qb-btn-danger">✕</button>` : ''}
        </div>
      </div>
      <div class="apx-qb-rules-wrap"></div>
    `;

    const rulesWrap = el.querySelector('.apx-qb-rules-wrap');

    // Logic toggle
    el.querySelectorAll('.apx-logic-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this._saveHistory();
        group.logic = btn.dataset.logic;
        this._render();
        this._change();
      });
    });

    // Add rule
    el.querySelector('.apx-qb-add-rule').addEventListener('click', () => {
      this._saveHistory();
      group.rules.push(this._emptyRule());
      this._render();
      this._change();
    });

    // Add group
    el.querySelector('.apx-qb-add-group')?.addEventListener('click', () => {
      this._saveHistory();
      group.rules.push(this._emptyGroup());
      this._render();
      this._change();
    });

    // Delete group
    el.querySelector('.apx-qb-del-group')?.addEventListener('click', () => {
      this._saveHistory();
      this._deleteFromParent(this._group, group);
      this._render();
      this._change();
    });

    // Render children
    group.rules.forEach(rule => {
      if (rule.rules !== undefined) {
        // It's a sub-group
        this._renderGroup(rulesWrap, rule, depth + 1);
      } else {
        this._renderRule(rulesWrap, rule, group);
      }
    });

    parent.appendChild(el);
  }

  _renderRule(parent, rule, parentGroup) {
    const el = document.createElement('div');
    el.className = 'apx-qb-rule';
    el.draggable = true;

    const fieldOpts = this.opts.fields
      .map(f => `<option value="${esc(f.field)}" ${rule.field === f.field ? 'selected' : ''}>${esc(f.label)}</option>`)
      .join('');

    const selectedField = this.opts.fields.find(f => f.field === rule.field);
    const dataType      = selectedField?.dataType || 'string';
    const operators     = TypeSystem.getOperators(dataType);
    const opOpts        = operators
      .map(op => `<option value="${op.value}" ${rule.op === op.value ? 'selected' : ''}>${op.label}</option>`)
      .join('');

    const needsValue2   = rule.op === 'between';
    const noValue       = ['isblank', 'isnotblank'].includes(rule.op);

    el.innerHTML = `
      <div class="apx-qb-rule-drag" title="Kéo để sắp xếp">⠿</div>
      <select class="apx-qb-field apx-qb-sel">${fieldOpts}</select>
      <select class="apx-qb-op apx-qb-sel">${opOpts}</select>
      ${noValue ? '<span class="apx-qb-no-val"></span>' : `
        <input class="apx-qb-val apx-qb-input" type="${this._inputType(dataType)}"
          value="${esc(rule.value)}" placeholder="Giá trị...">
        ${needsValue2 ? `
          <span class="apx-qb-sep">—</span>
          <input class="apx-qb-val2 apx-qb-input" type="${this._inputType(dataType)}"
            value="${esc(rule.value2)}" placeholder="Đến...">
        ` : ''}
      `}
      <button class="apx-qb-del-rule apx-qb-btn apx-qb-btn-danger" title="Xóa điều kiện">✕</button>
    `;

    // Field change → update operators
    el.querySelector('.apx-qb-field').addEventListener('change', e => {
      this._saveHistory();
      rule.field  = e.target.value;
      rule.value  = '';
      rule.value2 = '';
      // Set default operator to first available operator for the new field's type
      const newField = this.opts.fields.find(f => f.field === rule.field);
      const newOps = TypeSystem.getOperators(newField?.dataType || 'string');
      rule.op = newOps[0]?.value || '=';
      this._render();
      this._change();
    });

    // Operator change
    el.querySelector('.apx-qb-op').addEventListener('change', e => {
      this._saveHistory();
      rule.op = e.target.value;
      this._render();
      this._change();
    });

    // Value inputs
    el.querySelector('.apx-qb-val')?.addEventListener('input', e => {
      rule.value = e.target.value;
      this._changeDebounced();
    });
    el.querySelector('.apx-qb-val2')?.addEventListener('input', e => {
      rule.value2 = e.target.value;
      this._changeDebounced();
    });

    // Delete rule
    el.querySelector('.apx-qb-del-rule').addEventListener('click', () => {
      this._saveHistory();
      const idx = parentGroup.rules.indexOf(rule);
      if (idx !== -1) parentGroup.rules.splice(idx, 1);
      this._render();
      this._change();
    });

    parent.appendChild(el);
  }

  _emptyRule() {
    const firstField = this.opts.fields[0];
    const ops        = TypeSystem.getOperators(firstField?.dataType || 'string');
    return {
      field:  firstField?.field || '',
      op:     ops[0]?.value || '=',
      value:  '',
      value2: '',
    };
  }

  _inputType(dataType) {
    if (dataType === 'date')     return 'date';
    if (dataType === 'datetime') return 'datetime-local';
    if (dataType === 'number' || dataType === 'currency') return 'number';
    return 'text';
  }

  _deleteFromParent(parent, target) {
    if (!parent.rules) return;
    const idx = parent.rules.indexOf(target);
    if (idx !== -1) { parent.rules.splice(idx, 1); return; }
    parent.rules.forEach(child => { if (child.rules) this._deleteFromParent(child, target); });
  }

  _saveHistory() {
    this._history.push(this._group);
  }

  _change() {
    this.opts.onChange && this.opts.onChange(this.getValue());
  }

  _changeDebounced() {
    clearTimeout(this._changeTimer);
    this._changeTimer = setTimeout(() => this._change(), 300);
  }

  _updateUndoButtons() {
    if (this._$undo) this._$undo.disabled = !this._history.canUndo();
    if (this._$redo) this._$redo.disabled = !this._history.canRedo();
  }

  destroy() {
    this.container.innerHTML = '';
  }
}
