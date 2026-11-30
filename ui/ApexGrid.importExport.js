/**
 * ApexGrid v2.0 — ApexGrid.importExport.js
 * Mixin: exportCSV, ColumnChooser, import dữ liệu từ clipboard (paste Excel).
 * Được gắn vào ApexGrid.prototype bởi ApexGrid.js (xem mixin() trong _gridUtils.js).
 */
import { DataSource } from '../core/DataSource.js';
import { esc, debounce } from './_gridUtils.js';

export class ApexGridImportExportMixin {
  exportCSV(filename) {
    const fname = filename || `export_${new Date().toISOString().split('T')[0]}.csv`;
    const BOM   = '\uFEFF';
    const hdr   = this._cols.map(c => `"${c.caption}"`).join(',');
    const rows  = this._state.allData.map(row =>
      this._cols.map(col => {
        let val = this._getField(row, col.field);
        if (col.lookup?._resolved) val = DataSource.getLookupDisplay(val, col.lookup);
        return `"${String(val ?? '').replace(/"/g,'""')}"`;
      }).join(',')
    );
    const csv   = BOM + [hdr, ...rows].join('\r\n');
    const blob  = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link  = document.createElement('a');
    link.href   = URL.createObjectURL(blob);
    link.download = fname;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  // ── Header Checkbox Update ─────────────────────────────
  _openColumnChooser() {
    // ColumnChooser is already in the bundle, use directly
    if (typeof ColumnChooser !== 'undefined') {
      const chooser = new ColumnChooser(this, { title: 'Chọn cột hiển thị' });
      chooser.open();
    } else {
      console.error('ColumnChooser not found in bundle');
    }
  }

  // ═══════════════════════════════════════════════════════════
  // MULTiselect EDITOR SUPPORT
  // ═══════════════════════════════════════════════════════════
  
  _openImportClipboard() {
    const L = this.opts.lang;
    const editableCols = this._cols.filter(c => c.allowEdit !== false);
    
    // Build dialog HTML
    const dialogHtml = `
      <div class="apx-import-dialog-overlay" data-role="import-overlay" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center;">
        <div class="apx-import-dialog" style="background:#fff;border-radius:8px;max-width:900px;width:90%;max-height:85vh;display:flex;flex-direction:column;box-shadow:0 4px 20px rgba(0,0,0,0.3);">
          <div style="padding:16px 20px;border-bottom:1px solid #e0e0e0;display:flex;align-items:center;justify-content:between;">
            <h3 style="margin:0;font-size:18px;font-weight:600;color:#333;">${L.importClipboardTitle}</h3>
            <button data-action="import-close" style="margin-left:auto;background:none;border:none;font-size:24px;cursor:pointer;color:#666;padding:0 8px;">×</button>
          </div>
          <div style="padding:20px;overflow-y:auto;flex:1;">
            <p style="margin:0 0 12px 0;color:#666;font-size:14px;">${L.importClipboardHint}</p>
            <textarea data-role="import-textarea" style="width:100%;min-height:120px;border:1px solid #ccc;border-radius:4px;padding:12px;font-family:monospace;font-size:13px;resize:vertical;box-sizing:border-box;" placeholder="Paste Excel data here (Ctrl+V)..."></textarea>
            <div data-role="import-preview" style="margin-top:16px;border:1px solid #e0e0e0;border-radius:4px;overflow:hidden;">
              <div style="padding:12px;text-align:center;color:#999;">${L.importClipboardEmpty}</div>
            </div>
          </div>
          <div style="padding:16px 20px;border-top:1px solid #e0e0e0;display:flex;gap:12px;justify-content:flex-end;">
            <button data-action="import-cancel" class="apx-btn apx-btn-ghost" style="padding:8px 16px;border:1px solid #ccc;background:#fff;border-radius:4px;cursor:pointer;">${L.importClipboardCancel}</button>
            <button data-action="import-submit" class="apx-btn apx-btn-primary" disabled style="padding:8px 16px;border:none;background:#1976d2;color:#fff;border-radius:4px;cursor:not-allowed;">${L.importClipboardSubmit.replace('{n}', '0')}</button>
          </div>
        </div>
      </div>`;

    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = dialogHtml;
    const overlay = tempDiv.firstElementChild;
    document.body.appendChild(overlay);
    this._$importOverlay = overlay;

    const textarea = overlay.querySelector('[data-role="import-textarea"]');
    const preview = overlay.querySelector('[data-role="import-preview"]');
    const submitBtn = overlay.querySelector('[data-action="import-submit"]');
    
    let parsedRows = [];
    let currentPage = 1;
    const rowsPerPage = 10;

    const parseClipboard = () => {
      const text = textarea.value.trim();
      parsedRows = [];
      
      if (!text) {
        preview.innerHTML = `<div style="padding:12px;text-align:center;color:#999;">${L.importClipboardEmpty}</div>`;
        submitBtn.disabled = true;
        submitBtn.style.cursor = 'not-allowed';
        submitBtn.textContent = L.importClipboardSubmit.replace('{n}', '0');
        return;
      }

      const lines = text.split(/\r?\n/).filter(line => line.trim());
      
      lines.forEach((line, lineIdx) => {
        const cells = line.split('\t');
        const row = {};
        let hasError = false;

        editableCols.forEach((col, colIdx) => {
          const rawVal = cells[colIdx] !== undefined ? cells[colIdx].trim() : '';
          
          if (colIdx >= cells.length && cells.length < editableCols.length) {
            hasError = true;
          }

          // Type conversion - handle empty values properly
          if (col.dataType === 'number' || col.dataType === 'currency') {
            row[col.field] = rawVal === '' ? 0 : (isNaN(Number(rawVal)) ? 0 : Number(rawVal));
          } else if (col.dataType === 'boolean') {
            row[col.field] = rawVal === '' ? false : (rawVal === 'true' || rawVal === '1' || rawVal === 'TRUE');
          } else if (col.dataType === 'date' || col.dataType === 'datetime') {
            row[col.field] = rawVal === '' ? null : rawVal;
          } else {
            // String fields: empty string → null (to avoid JSON deserialization issues with List properties)
            row[col.field] = rawVal === '' ? null : rawVal;
          }
        });

        parsedRows.push({ data: row, hasError, lineIdx });
      });

      renderPreview();
    };

    const renderPreview = () => {
      if (parsedRows.length === 0) {
        preview.innerHTML = `<div style="padding:12px;text-align:center;color:#999;">${L.importClipboardEmpty}</div>`;
        submitBtn.disabled = true;
        submitBtn.style.cursor = 'not-allowed';
        submitBtn.textContent = L.importClipboardSubmit.replace('{n}', '0');
        return;
      }

      const totalPages = Math.max(1, Math.ceil(parsedRows.length / rowsPerPage));
      currentPage = Math.min(currentPage, totalPages);
      const start = (currentPage - 1) * rowsPerPage;
      const pageRows = parsedRows.slice(start, start + rowsPerPage);

      let html = '<div style="overflow-x:auto;">';
      html += '<table style="width:100%;border-collapse:collapse;font-size:13px;">';
      html += '<thead style="background:#f5f5f5;">';
      html += '<tr>';
      editableCols.forEach(col => {
        html += `<th style="border:1px solid #e0e0e0;padding:8px;text-align:left;font-weight:600;color:#333;">${esc(col.caption)}</th>`;
      });
      html += '</tr></thead><tbody>';

      pageRows.forEach((rowObj, idx) => {
        const bg = rowObj.hasError ? 'background:#fff9c4;' : '';
        const title = rowObj.hasError ? 'title="Thiếu dữ liệu"' : '';
        html += `<tr style="${bg}" ${title}>`;
        editableCols.forEach(col => {
          const val = rowObj.data[col.field];
          html += `<td style="border:1px solid #e0e0e0;padding:8px;">${esc(val ?? '')}</td>`;
        });
        html += '</tr>';
      });

      html += '</tbody></table></div>';

      if (totalPages > 1) {
        html += `<div style="display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;border-top:1px solid #e0e0e0;background:#fafafa;">`;
        html += `<button data-page="prev" ${currentPage===1?'disabled style="opacity:0.5;cursor:not-allowed"':''} style="padding:4px 12px;border:1px solid #ccc;background:#fff;border-radius:4px;cursor:pointer;">${L.prev}</button>`;
        html += `<span style="font-size:13px;color:#666;">Trang ${currentPage}/${totalPages}</span>`;
        html += `<button data-page="next" ${currentPage===totalPages?'disabled style="opacity:0.5;cursor:not-allowed"':''} style="padding:4px 12px;border:1px solid #ccc;background:#fff;border-radius:4px;cursor:pointer;">${L.next}</button>`;
        html += '</div>';
      }

      const validCount = parsedRows.filter(r => !r.hasError).length;
      preview.innerHTML = html;
      
      // Bind pager
      preview.querySelectorAll('[data-page]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (btn.dataset.page === 'prev') currentPage--;
          else currentPage++;
          renderPreview();
        });
      });

      const hasValidRows = validCount > 0;
      submitBtn.disabled = !hasValidRows;
      submitBtn.style.cursor = hasValidRows ? 'pointer' : 'not-allowed';
      submitBtn.textContent = L.importClipboardSubmit.replace('{n}', String(validCount));
    };

    // Debounced input handler
    const debouncedParse = debounce(parseClipboard, 300);
    textarea.addEventListener('input', debouncedParse);

    // Submit handler
    const handleSubmit = () => {
      const validRows = parsedRows.filter(r => !r.hasError).map(r => r.data);
      if (validRows.length === 0) return;
      
      this.opts.onRowsSaved?.(validRows, 'create');
      closeDialog();
    };

    // Close handler
    const closeDialog = () => {
      overlay.remove();
      this._$importOverlay = null;
      document.removeEventListener('keydown', onEsc);
    };

    // Escape key handler
    const onEsc = (e) => {
      if (e.key === 'Escape') closeDialog();
    };
    document.addEventListener('keydown', onEsc);

    // Bind button clicks
    overlay.querySelector('[data-action="import-close"]').addEventListener('click', closeDialog);
    overlay.querySelector('[data-action="import-cancel"]').addEventListener('click', closeDialog);
    overlay.querySelector('[data-action="import-submit"]').addEventListener('click', handleSubmit);
    
    // Click overlay to close
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeDialog();
    });

    // Show dialog and focus textarea
    overlay.style.display = 'flex';
    setTimeout(() => textarea.focus(), 50);
  }

}
