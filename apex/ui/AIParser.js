/**
 * ApexGrid v2.0 — AIParser.js
 * Chuyển đổi ngôn ngữ tự nhiên → FilterGroup JSON.
 * Hỗ trợ: Claude (qua endpoint backend — opts.apiUrl) hoặc keyword fallback.
 *
 * Ví dụ:
 *   "lương trên 30 triệu và phòng Engineering" → { logic:'and', rules:[...] }
 *   "nhân viên senior đang active"             → { logic:'and', rules:[...] }
 */

import { esc } from '../core/TypeSystem.js';

// ── Keyword fallback engine ───────────────────────────────────

// 3. FIX: Thêm rule phủ định lên đầu danh sách
const VI_OPERATORS = [
  // Phủ định - đặt ĐẦU TIÊN để ưu tiên match
  { patterns: [/không\s+chứa|không\s+bao\s+gồm/i], op: 'notcontains' },
  { patterns: [/không\s+bắt\s+đầu/i], op: '!startswith' },
  { patterns: [/không\s+kết\s+thúc/i], op: '!endswith' },
  // Các operator khác
  { patterns: [/lớn hơn hoặc bằng|>=|từ|tối thiểu|không dưới/i], op: '>=' },
  { patterns: [/nhỏ hơn hoặc bằng|<=|tối đa|không quá/i],        op: '<=' },
  { patterns: [/lớn hơn|sau ngày|hơn|trên|>(?!=)/],               op: '>'  },
  { patterns: [/nhỏ hơn|trước ngày|dưới|</],                      op: '<'  },
  { patterns: [/không phải|không bằng|khác|ngoại trừ/i],          op: '!=' },
  { patterns: [/chứa|có|bao gồm/i],                               op: 'contains' },
  { patterns: [/bắt đầu với/i],                                    op: 'startswith' },
  { patterns: [/kết thúc với/i],                                   op: 'endswith' },
  { patterns: [/trống|rỗng|null|chưa điền/i],                     op: 'isblank' },
  { patterns: [/không trống|đã có/i],                              op: 'isnotblank' },
  { patterns: [/là|bằng|=/],                                       op: '='  },
];

function detectOperator(text) {
  // Check phủ định đặc biệt trước
  if (/không\s+chứa/i.test(text)) return 'notcontains';
  if (/không\s+bắt\s+đầu/i.test(text)) return '!startswith';
  if (/không\s+kết\s+thúc/i.test(text)) return '!endswith';
  
  for (const { patterns, op } of VI_OPERATORS) {
    if (patterns.some(p => p.test(text))) return op;
  }
  return '=';
}

// 1. & 2. NEW: extractRange và extractDate helpers
function extractNumber(text) {
  // Handle "30 triệu", "1.5 tỷ", "500k", etc.
  const m = text.match(/([\d,.]+)\s*(triệu|tỷ|ngàn|nghìn|k|m|b)?/i);
  if (!m) return null;
  let n = parseFloat(m[1].replace(/,/g, ''));
  const unit = (m[2] || '').toLowerCase();
  if (unit === 'triệu' || unit === 'm') n *= 1_000_000;
  if (unit === 'tỷ'    || unit === 'b') n *= 1_000_000_000;
  if (unit === 'ngàn'  || unit === 'nghìn' || unit === 'k') n *= 1_000;
  return n;
}

/**
 * 2. NEW: extractDate - parse ngày tháng tiếng Việt
 * Hỗ trợ: dd/mm/yyyy, dd-mm-yyyy, "ngày X tháng Y năm Z",
 *         "hôm nay", "hôm qua", "tuần trước", "tháng trước"
 */
function extractDate(text) {
  const now = new Date();
  
  // Relative dates
  if (/hôm nay/i.test(text)) return now.toISOString().slice(0, 10);
  if (/hôm qua/i.test(text)) {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  if (/tuần trước/i.test(text)) {
    const d = new Date(now);
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  }
  if (/tháng trước/i.test(text)) {
    const d = new Date(now);
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 10);
  }
  if (/năm trước/i.test(text)) {
    const d = new Date(now);
    d.setFullYear(d.getFullYear() - 1);
    return d.toISOString().slice(0, 10);
  }
  if (/đầu năm/i.test(text)) {
    return `${now.getFullYear()}-01-01`;
  }
  if (/cuối năm/i.test(text)) {
    return `${now.getFullYear()}-12-31`;
  }
  
  // dd/mm/yyyy or dd-mm-yyyy
  const m = text.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (m) {
    const day = m[1].padStart(2, '0');
    const month = m[2].padStart(2, '0');
    const year = m[3];
    return `${year}-${month}-${day}`;
  }
  
  // "ngày X tháng Y năm Z"
  const m2 = text.match(/ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/i);
  if (m2) {
    const day = m2[1].padStart(2, '0');
    const month = m2[2].padStart(2, '0');
    const year = m2[3];
    return `${year}-${month}-${day}`;
  }
  
  // "ngày X tháng Y" (current year)
  const m3 = text.match(/ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})(?!\s+năm)/i);
  if (m3) {
    const day = m3[1].padStart(2, '0');
    const month = m3[2].padStart(2, '0');
    const year = now.getFullYear();
    return `${year}-${month}-${day}`;
  }
  
  return null;
}

/**
 * 1. NEW: extractRange - parse range values for between operator
 * Patterns: "từ X đến Y", "từ X tới Y", "trong khoảng X-Y", "X đến Y"
 */
function extractRange(text) {
  // Pattern cho số: "từ 5 triệu đến 10 triệu", "từ 5 tới 10", "5-10"
  const numPattern = /từ\s+([\d.,]+\s*(?:triệu|tỷ|ngàn|nghìn|k|m|b)?)\s*(?:đến|tới|->|-)\s*([\d.,]+\s*(?:triệu|tỷ|ngàn|nghìn|k|m|b)?)/i;
  const m = text.match(numPattern);
  if (!m) return null;
  return [extractNumber(m[1]), extractNumber(m[2])];
}

/**
 * 1. NEW: extractDateRange - parse date ranges
 * Patterns: "từ 01/01/2023 đến 31/12/2023", "từ hôm nay đến tuần sau"
 */
function extractDateRange(text) {
  const datePattern = /từ\s+(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}|hôm nay|hôm qua|tuần trước|tháng trước|năm trước|đầu năm|cuối năm|ngày\s+\d{1,2}\s+tháng\s+\d{1,2}(?:\s+năm\s+\d{4})?)\s*(?:đến|tới|đến ngày|tới ngày)\s+(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}|hôm nay|hôm qua|tuần trước|tháng trước|năm trước|đầu năm|cuối năm|ngày\s+\d{1,2}\s+tháng\s+\d{1,2}(?:\s+năm\s+\d{4})?)/i;
  const m = text.match(datePattern);
  if (!m) return null;
  const startDate = extractDate(m[1]);
  const endDate = extractDate(m[2]);
  if (startDate && endDate) return [startDate, endDate];
  return null;
}

// \b của JS chỉ hiểu ký tự ASCII: /\bvà\b/ KHÔNG BAO GIỜ khớp "và" (chữ "à"
// không phải word-char) → câu "lương trên 30 triệu và active" không được tách
// và chỉ sinh 1 rule. Dùng ranh giới theo Unicode letter/number thay thế.
const WB_START = '(?<![\\p{L}\\p{N}_])';
const WB_END   = '(?![\\p{L}\\p{N}_])';

// "hoặc" nằm trong toán tử so sánh ("lớn hơn hoặc bằng") không phải từ nối
const OP_HOAC_RE = /(lớn hơn|nhỏ hơn|hơn|trên|dưới)\s+hoặc\s+bằng/giu;
const OP_HOAC_MASK = '\u0001';

const CONNECTOR_RE = new RegExp(`${WB_START}(và|hoặc|and|or)${WB_END}|[,;]`, 'giu');

/** true nếu câu dùng "hoặc"/"or" làm từ nối (không tính "lớn hơn hoặc bằng") */
function hasOrConnector(prompt) {
  const masked = prompt.replace(OP_HOAC_RE, '$1 ' + OP_HOAC_MASK + ' bằng');
  return new RegExp(`${WB_START}(hoặc|or)${WB_END}`, 'iu').test(masked);
}

/**
 * Tách câu thành các đoạn điều kiện, kèm từ nối đứng TRƯỚC mỗi đoạn
 * ('' cho đoạn đầu, 'and' | 'or'). Không cắt trong ngoặc kép, không cắt
 * "hoặc" của "lớn hơn hoặc bằng".
 */
function splitSegmentsWithConnectors(prompt) {
  const quotes = [];
  let masked = prompt
    .replace(/"([^"]+)"/g, (_, v) => { quotes.push(v); return `__Q${quotes.length - 1}__`; })
    .replace(/'([^']+)'/g, (_, v) => { quotes.push(v); return `__Q${quotes.length - 1}__`; })
    .replace(OP_HOAC_RE, '$1 ' + OP_HOAC_MASK + ' bằng');

  const out = [];
  let last = 0, conn = '';
  const push = (text, c) => {
    const restored = text
      .replace(new RegExp(OP_HOAC_MASK, 'g'), 'hoặc')
      .replace(/__Q(\d+)__/g, (_, i) => quotes[Number(i)])
      .trim();
    if (restored.length > 1) out.push({ text: restored, conn: c });
  };
  for (const m of masked.matchAll(CONNECTOR_RE)) {
    push(masked.slice(last, m.index), conn);
    const w = (m[1] || '').toLowerCase();
    conn = (w === 'hoặc' || w === 'or') ? 'or' : 'and';
    last = m.index + m[0].length;
  }
  push(masked.slice(last), conn);
  return out;
}

/** Giá trị cho cột boolean: phủ định → false, còn lại → true */
const BOOL_NEGATIVE_RE = new RegExp(
  `${WB_START}(không|chưa|ngừng|tắt|nghỉ|inactive|false|no|disabled)${WB_END}`, 'iu');
function boolValue(seg) { return !BOOL_NEGATIVE_RE.test(seg); }

/**
 * 4. NEW: splitSegments - thông minh hơn, không cắt trong ngoặc kép
 */
function splitSegments(prompt) {
  return splitSegmentsWithConnectors(prompt).map(s => s.text);
}

// ── Main AIParser class ───────────────────────────────────────
export class AIParser {
  /**
   * @param {object} opts
   * opts.fields   - [{field, label, dataType}] — column definitions for context
   * opts.useAPI   - boolean — phân tích bằng Claude qua BACKEND của bạn
   * opts.apiUrl   - URL endpoint backend (bắt buộc khi useAPI=true). Trình
   *                 duyệt KHÔNG gọi thẳng api.anthropic.com: làm vậy phải
   *                 nhúng API key vào frontend (lộ key cho mọi người dùng) và
   *                 bị chặn CORS. Backend nhận POST { model, max_tokens,
   *                 system, messages } và gọi Claude bằng SDK chính thức —
   *                 xem docs/README.md (mục AIParser) để có ví dụ.
   * opts.headers  - header thêm cho request tới apiUrl (vd CSRF token)
   * opts.model    - model gửi kèm cho backend (backend có thể bỏ qua)
   */
  constructor(opts = {}) {
    this.opts = {
      fields:  opts.fields  || [],
      useAPI:  opts.useAPI  || false,
      apiUrl:  opts.apiUrl  || null,
      headers: opts.headers || {},
      model:   opts.model   || 'claude-opus-5-5',
      ...opts,
    };
  }

  /**
   * Parse a natural language prompt into a FilterGroup
   * @param {string} prompt
   * @returns {Promise<{logic, rules}>}
   */
  async parse(prompt) {
    if (!prompt?.trim()) return { logic: 'and', rules: [] };

    if (this.opts.useAPI && !this.opts.apiUrl) {
      if (!this._warnedNoUrl) {
        console.warn('[AIParser] useAPI=true nhưng chưa cấu hình apiUrl (endpoint backend) → dùng keyword parser.');
        this._warnedNoUrl = true;
      }
    } else if (this.opts.useAPI) {
      try {
        return await this._parseWithClaude(prompt);
      } catch (e) {
        console.warn('[AIParser] API failed, falling back to keyword parser:', e.message);
      }
    }

    return this._parseKeyword(prompt);
  }

  // ── Claude API parse ───────────────────────────────────────
  async _parseWithClaude(prompt) {
    const fieldDesc = this.opts.fields
      .map(f => `  - "${f.field}" (${f.label}, type: ${f.dataType})`)
      .join('\n');

    const systemPrompt = `Bạn là AI chuyển đổi câu lệnh ngôn ngữ tự nhiên tiếng Việt sang JSON filter.

COLUMNS:
${fieldDesc || '  (không có thông tin cột)'}

OPERATORS: =, !=, >, >=, <, <=, between, contains, notcontains, startswith, endswith, anyof, noneof, isblank, isnotblank

QUY TẮC QUAN TRỌNG:
1. Mỗi rule chỉ chứa GIÁ TRỊ THUẦN cho field đó — KHÔNG bao giờ gộp nhiều điều
   kiện hoặc từ khóa của field khác vào value.
2. Khi câu có nhiều điều kiện nối tiếp (tên + số + trạng thái...), PHẢI tách
   thành nhiều rule riêng biệt, mỗi rule ứng với đúng 1 field.
3. Giá trị của field dạng text (contains) CHỈ lấy phần danh từ ngay sau từ
   ngữ cảnh (nhân viên, tên, khách hàng...) — KHÔNG lấy các từ phía sau thuộc
   về điều kiện khác (lương, trạng thái, ngày...).
4. Nếu phát hiện từ khóa số/đơn vị (triệu, tỷ, k, %, VNĐ) hoặc từ khóa so sánh
   (trên, dưới, từ...đến, lớn hơn, nhỏ hơn) — đó LUÔN LÀ một rule riêng, không
   thuộc về rule text phía trước.
5. Range dùng "between" với value là array 2 phần tử [min, max].
6. Nhiều giá trị cùng field nối bằng "hoặc" dùng "anyof" với value là array.

Trả về JSON hợp lệ duy nhất — không có markdown, không có giải thích:
{"logic":"and","rules":[{"field":"...","op":"...","value":"..."}]}

VÍ DỤ ĐÚNG:
- "lương trên 30 triệu"
  → {"logic":"and","rules":[{"field":"salary","op":">","value":30000000}]}

- "nhân viên active và senior"
  → {"logic":"and","rules":[{"field":"status","op":"=","value":"active"},{"field":"level","op":"=","value":"senior"}]}

- "nhân viên An lương trên 38 triệu"
  → {"logic":"and","rules":[{"field":"name","op":"contains","value":"An"},{"field":"salary","op":">","value":38000000}]}
  (CHÚ Ý: value của "name" CHỈ là "An", KHÔNG bao gồm "lương trên 38 triệu")

- "khách hàng ABC ở Hà Nội"
  → {"logic":"and","rules":[{"field":"customer","op":"contains","value":"ABC"},{"field":"city","op":"=","value":"Hà Nội"}]}

- "lương từ 20 triệu đến 50 triệu"
  → {"logic":"and","rules":[{"field":"salary","op":"between","value":[20000000,50000000]}]}

- "phòng Engineering hoặc Sales"
  → {"logic":"and","rules":[{"field":"department","op":"anyof","value":["Engineering","Sales"]}]}

VÍ DỤ SAI (KHÔNG LÀM THEO):
- "nhân viên An lương trên 38 triệu"
  → SAI: {"rules":[{"field":"name","op":"contains","value":"An lương trên 38 triệu"}]}
  (sai vì gộp toàn bộ phần sau vào 1 rule duy nhất, bỏ sót rule salary)`;

    const response = await fetch(this.opts.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...this.opts.headers },
      body: JSON.stringify({
        model: this.opts.model,
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) throw new Error(`API ${response.status}`);
    const data = await response.json();
    // Backend có thể trả nguyên Message của Claude ({ content: [...] })
    // hoặc gọn { text: '...' }
    const text = typeof data?.text === 'string'
      ? data.text
      : (data?.content?.find?.(b => b.type === 'text')?.text || '');
    const clean = text.replace(/```json|```/g, '').trim();

    try {
      const parsed = JSON.parse(clean);
      // Validate structure
      if (!parsed.logic || !Array.isArray(parsed.rules)) throw new Error('Invalid structure');
      return parsed;
    } catch {
      throw new Error('Invalid JSON from API');
    }
  }

  // ── Keyword fallback ───────────────────────────────────────
  _parseKeyword(prompt) {
    const rules   = [];
    const fields  = this.opts.fields;
    const text    = prompt.toLowerCase();

    // Determine logic — "hoặc" của "lớn hơn hoặc bằng" không tính là OR
    let logic = hasOrConnector(prompt) ? 'or' : 'and';

    // 1. Check for "between" range FIRST (before other operators)
    const numRange = extractRange(text);
    const dateRange = extractDateRange(text);
    
    if (numRange) {
      // Find the number field
      const numField = fields.find(f => f.dataType === 'number' || f.dataType === 'currency');
      if (numField) {
        rules.push({ field: numField.field, op: 'between', value: numRange });
      }
    }
    
    if (dateRange) {
      // Find the date field
      const dateField = fields.find(f => f.dataType === 'date' || f.dataType === 'datetime');
      if (dateField) {
        rules.push({ field: dateField.field, op: 'between', value: dateRange });
      }
    }

    // 5. MỞ RỘNG: contextPatterns dynamic từ fields + 4 pattern cũ làm fallback
    const contextPatterns = [
      // Person names
      { 
        contextWords: ['nhân viên', 'nhân sự', 'người', 'bạn', 'cộng tác viên'],
        fieldMatchers: ['name', 'fullname', 'họ tên', 'tên', 'họ', 'nhân viên'],
        labelMatchers: ['tên', 'họ tên', 'nhân viên', 'người', 'họ'],
        defaultOp: 'contains'
      },
      // Product/Item names
      {
        contextWords: ['sản phẩm', 'mặt hàng', 'item', 'product', 'vật tư', 'nguyên liệu'],
        fieldMatchers: ['name', 'productname', 'tên', 'mã', 'code', 'sku', 'item'],
        labelMatchers: ['tên', 'sản phẩm', 'mã', 'code', 'sku'],
        defaultOp: 'contains'
      },
      // Customer/Company
      {
        contextWords: ['khách', 'khách hàng', 'công ty', 'đối tác', 'vendor', 'customer'],
        fieldMatchers: ['customer', 'company', 'client', 'vendor', 'tên', 'name', 'code'],
        labelMatchers: ['khách', 'công ty', 'đối tác', 'tên', 'mã'],
        defaultOp: 'contains'
      },
      // Location
      {
        contextWords: ['tại', 'ở', 'địa chỉ', 'khu vực', 'vùng', 'location', 'address'],
        fieldMatchers: ['address', 'location', 'city', 'district', 'tỉnh', 'thành phố', 'quận'],
        labelMatchers: ['địa chỉ', 'tỉnh', 'thành phố', 'quận', 'khu vực'],
        defaultOp: 'contains'
      }
    ];

    // Apply context patterns
    for (const ctxPattern of contextPatterns) {
      const hasContext = ctxPattern.contextWords.some(cw => prompt.toLowerCase().includes(cw));
      if (!hasContext) continue;

      const targetField = fields.find(f => {
        const fieldLow = f.field.toLowerCase();
        const labelLow = (f.label || '').toLowerCase();
        return ctxPattern.fieldMatchers.some(m => fieldLow.includes(m)) ||
               ctxPattern.labelMatchers.some(m => labelLow.includes(m));
      });

      if (!targetField) continue;

      for (const cw of ctxPattern.contextWords) {
        const regex = new RegExp(`${cw}\\s+([a-zA-ZÀ-ỹ0-9\\-\\s]{2,})`, 'gi');
        const matches = [...prompt.matchAll(regex)];
        for (const match of matches) {
          let value = match[1]?.trim();
          
          const skipWords = ['lương', 'làm', 'ở', 'phòng', 'và', 'hoặc', 'người', 'bạn', 'tên', 'nhân viên', 'có', 'cũng', 'mà', 'thì', 'trên', 'dưới', 'sau', 'trước', 'trong', 'ngoài', 'với', 'của', 'là', 'không', 'được', 'phải', 'senior', 'junior', 'mid', 'lead', 'manager', 'active', 'inactive', 'status'];
          if (!value || skipWords.includes(value.toLowerCase())) {
            continue;
          }
          
          // Check if this field already has a rule
          if (rules.some(r => r.field === targetField.field)) break;
          
          rules.push({ field: targetField.field, op: ctxPattern.defaultOp, value });
          break;
        }
        if (rules.some(r => r.field === targetField.field)) break;
      }
      if (rules.some(r => r.field === targetField.field)) break;
    }

    // 5. NEW: Dynamic context patterns from fields (generic pass)
    for (const f of fields) {
      if (rules.some(r => r.field === f.field)) continue;
      if (f.dataType !== 'string') continue;
      
      const label = (f.label || f.field).toLowerCase();
      // Escape regex special characters in label
      const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // Pattern: "label là value", "label chứa value", "label = value"
      const regex = new RegExp(`${escapedLabel}\\s+(?:là|chứa|=)?\\s*["']?([a-zA-ZÀ-ỹ0-9\\-\\s]{2,30}?)["']?(?:\\s+(?:và|hoặc|,|;)|$)`, 'i');
      const m = prompt.match(regex);
      if (m && m[1]?.trim()) {
        const value = m[1].trim();
        // Skip common connector words
        if (!['và', 'hoặc', 'the', 'có', 'là', 'trong', 'của'].includes(value.toLowerCase())) {
          rules.push({ field: f.field, op: 'contains', value });
        }
      }
    }

    // 4. FIX: Use smart splitSegments instead of simple split
    const segParts = splitSegmentsWithConnectors(prompt);
    // "phòng ban Kinh doanh hoặc Kỹ thuật": đoạn sau "hoặc" không nhắc tên cột
    // nào → là thêm 1 giá trị cho rule text ngay trước → gộp thành anyof.
    let orMergedIntoAnyof = 0;
    const mentionsField = segLow => fields.some(f =>
      [f.field.toLowerCase(), (f.label || '').toLowerCase()].some(a => a && segLow.includes(a)));

    segParts.forEach(({ text: seg, conn }) => {
      const segLow = seg.toLowerCase();

      if (conn === 'or' && rules.length && !mentionsField(segLow) && !/\d/.test(seg)) {
        const prev = rules[rules.length - 1];
        const prevField = fields.find(f => f.field === prev.field);
        const isText = prevField && (prevField.dataType === 'string' || prevField.dataType === 'enum' || !prevField.dataType);
        if (isText && ['=', 'contains', 'anyof'].includes(prev.op)) {
          const extra = seg.replace(/["']/g, '').trim();
          prev.value = prev.op === 'anyof' ? [...prev.value, extra] : [prev.value, extra];
          prev.op = 'anyof';
          orMergedIntoAnyof++;
          return;
        }
      }

      // 6. NEW: Check for multi-value "anyof" pattern first
      // Pattern: "field value1 hoặc value2" in same segment
      for (const f of fields) {
        if (rules.some(r => r.field === f.field)) continue;
        
        const aliases = [f.field.toLowerCase(), (f.label || '').toLowerCase()].filter(Boolean);
        const matched = aliases.some(a => a && segLow.includes(a));
        if (!matched) continue;

        // Check for "hoặc" multi-value pattern
        const multiM = seg.match(new RegExp(`(?:${aliases.join('|')})\\s+(.+?)\\s+hoặc\\s+(.+?)(?:\\s+(?:và|,|;|$))`, 'i'));
        if (multiM) {
          const values = [multiM[1].trim(), multiM[2].trim()]
            .map(v => v.replace(/["']/g, '').trim())
            .filter(v => v.length > 0);
          if (values.length >= 2) {
            rules.push({ field: f.field, op: 'anyof', value: values });
            return; // Move to next segment
          }
        }
      }

      // Standard single-value processing
      for (const f of fields) {
        if (rules.some(r => r.field === f.field)) continue;
        
        const aliases = [f.field.toLowerCase(), (f.label || '').toLowerCase()];
        const matched = aliases.some(a => a && segLow.includes(a));
        if (!matched) continue;

        let op      = detectOperator(seg);
        let value;

        if (['isblank','isnotblank'].includes(op)) {
          value = '';
        } else if (f.dataType === 'number' || f.dataType === 'currency') {
          // Check if this segment already handled by range detection
          if (rules.some(r => r.op === 'between' && r.field === f.field)) continue;
          value = extractNumber(seg);
          if (value === null) continue;
        } else if (f.dataType === 'boolean') {
          // Cột boolean luôn so "=" — "không active" / "inactive" → false.
          // (Trước đây op lấy theo từ khoá khác trong câu, vd "từ" → ">=",
          // và "inactive" chứa "active" nên bị hiểu thành true.)
          rules.push({ field: f.field, op: '=', value: boolValue(seg) });
          break;
        } else if (f.dataType === 'date' || f.dataType === 'datetime') {
          // Cột ngày: "sau" / "trước" đứng một mình cũng là so sánh
          // (bảng VI_OPERATORS chỉ có "sau ngày" / "trước ngày")
          if (op === '=') {
            if (new RegExp(`${WB_START}sau${WB_END}`, 'iu').test(seg)) op = '>';
            else if (new RegExp(`${WB_START}trước${WB_END}`, 'iu').test(seg)) op = '<';
          }
          // 2. NEW: Use extractDate for date fields
          value = extractDate(seg);
          if (value === null) {
            // Fallback: try to extract string value
            const afterAlias = aliases.reduce((s, a) => {
              if (!a) return s;
              const idx = s.toLowerCase().indexOf(a);
              return idx !== -1 ? s.slice(idx + a.length) : s;
            }, seg);
            value = afterAlias
              .replace(/lớn hơn|nhỏ hơn|bằng|chứa|là|hoặc bằng|tối thiểu|tối đa|trên|dưới|từ|sau|trước|ngày/gi, '')
              .trim();
            if (!value) continue;
          }
        } else {
          // Extract value after operator keywords
          const afterAlias = aliases.reduce((s, a) => {
            if (!a) return s;
            const idx = s.toLowerCase().indexOf(a);
            return idx !== -1 ? s.slice(idx + a.length) : s;
          }, seg);

          // Remove operator words
          value = afterAlias
            .replace(/lớn hơn|nhỏ hơn|bằng|chứa|là|hoặc bằng|tối thiểu|tối đa|trên|dưới|từ|sau|trước/gi, '')
            .trim();

          if (!value) continue;
        }

        rules.push({ field: f.field, op, value });
        break;
      }
    });

    // Mọi "hoặc" đều đã được gộp thành anyof trong cùng 1 rule → các rule
    // còn lại nối với nhau bằng AND
    if (logic === 'or' && orMergedIntoAnyof && !segParts.some((p, i) => i > 0 && p.conn === 'or' && mentionsField(p.text.toLowerCase()))) {
      logic = 'and';
    }

    // Heuristic: detect active/inactive, level keywords
    if (!rules.length) {
      for (const f of fields) {
        if (f.dataType !== 'string' && f.dataType !== 'enum') continue;
        const fieldLow = f.field.toLowerCase();
        const words = text.match(/\b[a-zA-ZÀ-ỹ]+\b/g) || [];
        for (const word of words) {
          if (['và','hoặc','the','có','là','trong','của'].includes(word)) continue;
          if (word.length > 2) {
            rules.push({ field: f.field, op: 'contains', value: word });
            break;
          }
        }
        if (rules.length) break;
      }
    }

    return { logic, rules };
  }

  /**
   * Suggest example prompts based on field definitions
   * 7. NEW: Thêm ví dụ cho between, date, anyof
   */
  getSuggestions() {
    const examples = [];
    const fields = this.opts.fields;

    fields.forEach(f => {
      const label = f.label || f.field;
      
      if (f.dataType === 'number' || f.dataType === 'currency') {
        examples.push(`${label} trên 1 triệu`);
        examples.push(`${label} từ 5 triệu đến 10 triệu`);
        examples.push(`${label} trong khoảng 10-50 triệu`);
      }
      if (f.dataType === 'string') {
        examples.push(`${label} chứa "..."`);
        examples.push(`${label} bắt đầu với "A"`);
        examples.push(`${label} là Engineering hoặc Sales`);
      }
      if (f.dataType === 'date' || f.dataType === 'datetime') {
        examples.push(`${label} sau 01/01/2023`);
        examples.push(`${label} từ 01/01/2023 đến 31/12/2023`);
        examples.push(`${label} hôm nay`);
        examples.push(`${label} hôm qua`);
        examples.push(`${label} tháng trước`);
      }
      if (f.dataType === 'boolean') {
        examples.push(`${label} có / không có`);
      }
      if (f.dataType === 'enum') {
        examples.push(`${label} là value1 hoặc value2`);
      }
    });

    // Add general examples
    examples.push('tất cả nhân viên active');
    examples.push('không chứa "test"');
    examples.push('từ 10 triệu đến 20 triệu và phòng Engineering');

    // Remove duplicates and limit
    return [...new Set(examples)].slice(0, 15);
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
      placeholder:opts.placeholder|| '🤖 Tìm kiếm bằng ngôn ngữ tự nhiên... (VD: "lương > 30tr và senior")',
      useAPI:     opts.useAPI     || false,
      ...opts,
    };

    this._parser = this.opts.parser || new AIParser({
      fields:  opts.fields  || [],
      useAPI:  opts.useAPI  || false,
      apiUrl:  opts.apiUrl  || null,
      headers: opts.headers || {},
      ...(opts.model ? { model: opts.model } : {}),
    });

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
