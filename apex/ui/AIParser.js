/**
 * ApexGrid v2.0 — AIParser.js
 * Chuyển câu lệnh ngôn ngữ tự nhiên → FilterGroup { logic, rules } bằng
 * một model AI (vd Claude) mà BẠN cấu hình.
 *
 * AIParser KHÔNG tự đoán câu bằng từ khoá: thư viện không biết nghiệp vụ của
 * bạn, mọi bộ luật cứng đều sai ở đâu đó. AIParser chỉ lo:
 *   1. dựng prompt từ danh sách cột (fields) — có thể thay bằng systemPrompt
 *   2. gửi tới backend của bạn (apiUrl) hoặc qua hàm transport tuỳ ý
 *   3. kiểm tra kết quả model trả về theo fields (bỏ cột / toán tử không hợp
 *      lệ, ép kiểu giá trị) trước khi đưa cho grid / QueryBuilder
 *
 * Ví dụ:
 *   const parser = new AIParser({
 *     fields: [{ field: 'salary', label: 'Lương', dataType: 'number' }, ...],
 *     apiUrl: '/api/ai-filter',               // backend gọi model, giữ API key
 *   });
 *   const filter = await parser.parse('lương trên 30 triệu và đang làm việc');
 *   grid.applyFilter(filter);
 */
import { esc } from '../core/TypeSystem.js';

/** Toán tử hợp lệ — khớp TypeSystem.applyOperator / QueryBuilder */
export const AI_OPERATORS = [
  '=', '!=', '>', '>=', '<', '<=', 'between',
  'contains', 'notcontains', 'startswith', 'endswith',
  'anyof', 'noneof', 'isblank', 'isnotblank',
];
const NO_VALUE_OPS = new Set(['isblank', 'isnotblank']);
const ARRAY_OPS    = new Set(['anyof', 'noneof']);

const pad2 = n => String(n).padStart(2, '0');
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };

/** System prompt mặc định — dựng từ fields, không gắn với nghiệp vụ nào */
export function defaultSystemPrompt(fields) {
  const cols = fields.map(f => {
    const extra = Array.isArray(f.values) && f.values.length
      ? `, giá trị hợp lệ: ${f.values.map(v => JSON.stringify(v)).join(', ')}` : '';
    const desc = f.description ? ` — ${f.description}` : '';
    return `- "${f.field}" (nhãn: ${f.label || f.field}; kiểu: ${f.dataType || 'string'}${extra})${desc}`;
  }).join('\n');

  return `Bạn chuyển câu lệnh lọc dữ liệu bằng ngôn ngữ tự nhiên (chủ yếu tiếng Việt) thành JSON filter.

CÁC CỘT:
${cols || '(không có)'}

TOÁN TỬ: ${AI_OPERATORS.join(', ')}

QUY TẮC:
- Chỉ dùng "field" có trong danh sách cột; bỏ qua điều kiện không ứng với cột nào.
- Mỗi rule ứng với đúng 1 cột; câu có nhiều điều kiện thì tách thành nhiều rule.
- number/currency: value là số (vd "30 triệu" → 30000000, "1,5 tỷ" → 1500000000).
- date/datetime: value là chuỗi "YYYY-MM-DD" (datetime: "YYYY-MM-DDTHH:mm"). Hôm nay là ${todayISO()}.
- boolean: dùng "=" với value true/false.
- between: value là mảng [min, max]. anyof/noneof: value là mảng.
- isblank/isnotblank: không cần value.
- "logic" là "and" hoặc "or" giữa các rule; có thể lồng nhóm { "logic", "rules" } trong rules.

Chỉ trả về JSON hợp lệ, không markdown, không giải thích:
{"logic":"and","rules":[{"field":"...","op":"...","value":...}]}`;
}

// ── Main AIParser class ───────────────────────────────────────
export class AIParser {
  /**
   * @param {object} opts
   * opts.fields       - [{ field, label, dataType, values?, description? }]
   * opts.apiUrl       - endpoint backend nhận POST { model, max_tokens,
   *                     system, messages } và gọi model (xem docs/README.md).
   *                     Trình duyệt KHÔNG gọi thẳng API của nhà cung cấp AI:
   *                     làm vậy phải nhúng API key vào frontend.
   * opts.headers      - header thêm cho request tới apiUrl (vd CSRF token)
   * opts.transport    - async (request) => response — thay cho apiUrl khi
   *                     bạn muốn tự gửi (axios, SignalR, SDK nội bộ...).
   *                     response: object Message ({ content: [...] }),
   *                     { text }, chuỗi JSON, hoặc chính FilterGroup.
   * opts.model        - tên model gửi kèm cho backend (backend có thể bỏ qua)
   * opts.maxTokens    - mặc định 1024
   * opts.systemPrompt - string | (fields) => string — thay prompt mặc định
   * opts.fallback     - async (prompt, error) => FilterGroup — dùng khi
   *                     gọi model lỗi; không khai báo → parse() ném lỗi
   */
  constructor(opts = {}) {
    this.opts = {
      fields:       [],
      apiUrl:       null,
      headers:      {},
      transport:    null,
      model:        'claude-opus-5-5',
      maxTokens:    1024,
      systemPrompt: null,
      fallback:     null,
      ...opts,
    };
    if ('useAPI' in opts && !this.opts.apiUrl && !this.opts.transport) {
      console.warn('[AIParser] useAPI đã bỏ — cấu hình apiUrl hoặc transport để gọi model.');
    }
  }

  /** true khi đã cấu hình cách gọi model */
  isConfigured() { return !!(this.opts.apiUrl || this.opts.transport); }

  /** System prompt sẽ gửi đi */
  getSystemPrompt() {
    const sp = this.opts.systemPrompt;
    if (typeof sp === 'function') return sp(this.opts.fields);
    if (typeof sp === 'string' && sp.trim()) return sp;
    return defaultSystemPrompt(this.opts.fields);
  }

  /** Request body gửi tới apiUrl / transport — tiện để debug hoặc log */
  buildRequest(prompt) {
    return {
      model:      this.opts.model,
      max_tokens: this.opts.maxTokens,
      system:     this.getSystemPrompt(),
      messages:   [{ role: 'user', content: String(prompt) }],
    };
  }

  /**
   * Phân tích câu lệnh → FilterGroup đã được kiểm tra theo fields.
   * @param {string} prompt
   * @returns {Promise<{logic:'and'|'or', rules:Array}>}
   */
  async parse(prompt) {
    if (!prompt?.trim()) return { logic: 'and', rules: [] };
    try {
      if (!this.isConfigured()) {
        throw new Error('AIParser chưa được cấu hình: khai báo apiUrl (endpoint backend) hoặc transport.');
      }
      const response = await this._send(this.buildRequest(prompt));
      return this.validate(this._extractFilter(response));
    } catch (err) {
      if (typeof this.opts.fallback === 'function') {
        return this.validate(await this.opts.fallback(prompt, err));
      }
      throw err;
    }
  }

  async _send(request) {
    if (typeof this.opts.transport === 'function') {
      return this.opts.transport(request);
    }
    const res = await fetch(this.opts.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...this.opts.headers },
      body: JSON.stringify(request),
    });
    if (!res.ok) throw new Error(`AI API lỗi HTTP ${res.status}`);
    return res.json();
  }

  /** Lấy FilterGroup từ các dạng response thường gặp */
  _extractFilter(response) {
    if (response && typeof response === 'object' && Array.isArray(response.rules)) return response;
    let text = '';
    if (typeof response === 'string') text = response;
    else if (typeof response?.text === 'string') text = response.text;
    else if (Array.isArray(response?.content)) {
      text = response.content.filter(b => b?.type === 'text').map(b => b.text).join('');
    }
    // Bỏ ```json ... ``` nếu model lỡ bọc markdown, lấy đoạn { ... } ngoài cùng
    const clean = text.replace(/```(?:json)?/gi, '').trim();
    const start = clean.indexOf('{'), end = clean.lastIndexOf('}');
    if (start === -1 || end <= start) throw new Error('Model không trả về JSON filter.');
    try {
      return JSON.parse(clean.slice(start, end + 1));
    } catch {
      throw new Error('JSON filter từ model không hợp lệ.');
    }
  }

  /**
   * Kiểm tra & chuẩn hoá FilterGroup theo fields:
   * bỏ rule có cột / toán tử không hợp lệ, ép kiểu value theo dataType.
   * Rule bị bỏ được ghi vào kết quả qua thuộc tính không-enumerable `dropped`.
   */
  validate(group) {
    const fieldMap = new Map(this.opts.fields.map(f => [f.field, f]));
    const dropped = [];

    const coerce = (v, type) => {
      if (v === null || v === undefined) return v;
      switch (type) {
        case 'number':
        case 'currency': {
          const n = typeof v === 'number' ? v : Number(String(v).replace(/[\s,_]/g, ''));
          return Number.isFinite(n) ? n : undefined;
        }
        case 'boolean':
          if (typeof v === 'boolean') return v;
          if (/^(true|1|yes|có)$/i.test(String(v))) return true;
          if (/^(false|0|no|không)$/i.test(String(v))) return false;
          return undefined;
        default:
          return typeof v === 'object' ? undefined : (typeof v === 'string' ? v : String(v));
      }
    };

    const walk = (g, depth) => {
      const logic = String(g?.logic || 'and').toLowerCase() === 'or' ? 'or' : 'and';
      const rules = [];
      for (const r of Array.isArray(g?.rules) ? g.rules : []) {
        if (r && Array.isArray(r.rules)) {
          if (depth < 5) {
            const sub = walk(r, depth + 1);
            if (sub.rules.length) rules.push(sub);
          }
          continue;
        }
        const f = fieldMap.get(r?.field);
        const op = String(r?.op || '').toLowerCase() === '<>' ? '!=' : String(r?.op || '').toLowerCase();
        if (!f || !AI_OPERATORS.includes(op)) { dropped.push({ rule: r, reason: !f ? 'unknown field' : 'unknown op' }); continue; }
        const type = f.dataType || 'string';
        const out = { field: f.field, op };

        if (NO_VALUE_OPS.has(op)) { rules.push(out); continue; }
        if (op === 'between') {
          const arr = Array.isArray(r.value) ? r.value : [r.value, r.value2];
          const lo = coerce(arr[0], type), hi = coerce(arr[1], type);
          if (lo === undefined || hi === undefined || lo === null || hi === null) { dropped.push({ rule: r, reason: 'bad value' }); continue; }
          out.value = [lo, hi];
        } else if (ARRAY_OPS.has(op)) {
          const arr = (Array.isArray(r.value) ? r.value : [r.value]).map(v => coerce(v, type)).filter(v => v !== undefined);
          if (!arr.length) { dropped.push({ rule: r, reason: 'bad value' }); continue; }
          out.value = arr;
        } else {
          const v = coerce(Array.isArray(r.value) ? r.value[0] : r.value, type);
          if (v === undefined) { dropped.push({ rule: r, reason: 'bad value' }); continue; }
          out.value = v;
        }
        rules.push(out);
      }
      return { logic, rules };
    };

    const result = walk(group, 0);
    Object.defineProperty(result, 'dropped', { value: dropped, enumerable: false });
    if (dropped.length) console.warn('[AIParser] bỏ rule không hợp lệ:', dropped);
    return result;
  }
}

// ═══════════════════════════════════════════════════════════
// AI SEARCH BAR WIDGET
// ═══════════════════════════════════════════════════════════
/**
 * Renders an AI-powered search bar that parses natural language and
 * applies it as filter to a target grid or QueryBuilder.
 */
export class AISearchBar {
  constructor(container, opts = {}) {
    this.el = typeof container === 'string' ? document.querySelector(container) : container;
    this.opts = {
      parser:     opts.parser     || null,  // AIParser instance
      onFilter:   opts.onFilter   || null,  // (filterGroup) => void
      placeholder:opts.placeholder|| '🤖 Tìm kiếm bằng ngôn ngữ tự nhiên...',
      ...opts,
    };

    // Không truyền parser → tạo từ các option của AIParser truyền kèm
    // (fields, apiUrl, headers, transport, model, systemPrompt, fallback)
    if (!this.opts.parser) {
      const { parser, onFilter, placeholder, ...parserOpts } = opts;
      this._parser = new AIParser(parserOpts);
    } else {
      this._parser = this.opts.parser;
    }

    this._build();
  }

  _build() {
    this.el.innerHTML = `
      <div class="apx-ai-bar">
        <div class="apx-ai-icon" title="AI Search">🤖</div>
        <input class="apx-ai-input" type="text" placeholder="${esc(this.opts.placeholder)}" autocomplete="off" spellcheck="false">
        <button class="apx-ai-parse-btn" title="Parse (Enter)">→</button>
        <div class="apx-ai-status" style="display:none">
          <div class="apx-ai-spinner"></div>
          <span>Đang phân tích...</span>
        </div>
      </div>
      <div class="apx-ai-result" style="display:none"></div>
    `;

    this._$input  = this.el.querySelector('.apx-ai-input');
    this._$btn    = this.el.querySelector('.apx-ai-parse-btn');
    this._$status = this.el.querySelector('.apx-ai-status');
    this._$result = this.el.querySelector('.apx-ai-result');

    const parse = () => this._doParse();
    this._$btn.addEventListener('click', parse);
    this._$input.addEventListener('keydown', e => { if (e.key === 'Enter') parse(); });
  }

  async _doParse() {
    const prompt = this._$input.value.trim();
    if (!prompt) return;

    this._$btn.disabled    = true;
    this._$status.style.display = 'flex';
    this._$result.style.display = 'none';

    try {
      const filter = await this._parser.parse(prompt);
      this._$result.style.display = 'block';
      this._$result.innerHTML = `
        <div class="apx-ai-parsed-label">Đã hiểu:</div>
        <code class="apx-ai-parsed-json">${esc(JSON.stringify(filter, null, 2))}</code>
        <button class="apx-ai-apply-btn">✓ Áp dụng filter này</button>
        <button class="apx-ai-clear-btn">✕</button>
      `;
      this._$result.querySelector('.apx-ai-apply-btn').addEventListener('click', () => {
        this.opts.onFilter?.(filter);
        this._$result.style.display = 'none';
      });
      this._$result.querySelector('.apx-ai-clear-btn').addEventListener('click', () => {
        this._$result.style.display = 'none';
      });
    } catch (err) {
      this._$result.style.display = 'block';
      this._$result.innerHTML = `<div class="apx-ai-error">✕ Không thể phân tích: ${esc(err.message)}</div>`;
    } finally {
      this._$btn.disabled    = false;
      this._$status.style.display = 'none';
    }
  }

  clear() {
    this._$input.value = '';
    this._$result.style.display = 'none';
  }
}
