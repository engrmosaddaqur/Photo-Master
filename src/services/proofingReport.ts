/**
 * Standalone printable offline HTML client proofing review sheet generator.
 * Packages canvas Note pins, metadata, preview thumbnail, and sign-off controls.
 */

export interface ProofingNotePin {
  id: string;
  x: number; // percentage 0..100 or px normalized when width/height supplied
  y: number;
  text: string;
}

export interface ProofingReportInput {
  documentName: string;
  author: string;
  noteColor: string;
  width?: number;
  height?: number;
  previewDataUrl?: string | null;
  notes: ProofingNotePin[];
  generatedAt?: Date;
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeColorHex(hex: string): string {
  return /^#[0-9a-fA-F]{3,6}$/.test(hex.trim()) ? hex.trim() : '#facc15';
}

function safeImageDataUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('data:image/')) return url;
  return null;
}

function normalizePinPercent(val: number, maxDim?: number): number {
  if (!Number.isFinite(val)) return 50;
  if (val >= 0 && val <= 1 && maxDim && maxDim > 1) return Math.round(val * 1000) / 10;
  if (maxDim && val > 100) {
    return Math.max(2, Math.min(98, Math.round((val / maxDim) * 1000) / 10));
  }
  return Math.max(2, Math.min(98, Math.round(val * 10) / 10));
}

export function buildProofingReportHtml(input: ProofingReportInput): string {
  const title = escapeHtml(input.documentName || 'Untitled Project');
  const author = escapeHtml(input.author || 'Designer');
  const color = safeColorHex(input.noteColor);
  const ts = (input.generatedAt ?? new Date()).toLocaleString();
  const dims =
    input.width && input.height ? `${Math.round(input.width)} × ${Math.round(input.height)} px` : 'Custom Canvas';
  const imgSrc = safeImageDataUrl(input.previewDataUrl);

  const markerHtml = input.notes
    .map((pin, idx) => {
      const left = normalizePinPercent(pin.x, input.width);
      const top = normalizePinPercent(pin.y, input.height);
      return `<div class="pin" style="left:${left}%;top:${top}%;background:${color};">${idx + 1}</div>`;
    })
    .join('\n');

  const rowsHtml =
    input.notes.length === 0
      ? `<tr><td colspan="4" class="empty">No annotation pins recorded on this document.</td></tr>`
      : input.notes
          .map((pin, idx) => {
            const xDisp = Number.isFinite(pin.x) ? Math.round(pin.x * 10) / 10 : 0;
            const yDisp = Number.isFinite(pin.y) ? Math.round(pin.y * 10) / 10 : 0;
            const text = escapeHtml(pin.text || '(No note text)');
            return `<tr>
              <td class="num"><span class="badge" style="background:${color};">${idx + 1}</span></td>
              <td class="coords">${xDisp}, ${yDisp}</td>
              <td class="note">${text}</td>
              <td class="status"><label><input type="checkbox" /> Approved</label></td>
            </tr>`;
          })
          .join('\n');

  const previewSection = imgSrc
    ? `<div class="stage">
         <img src="${escapeHtml(imgSrc)}" alt="${title}" />
         ${markerHtml}
       </div>`
    : `<div class="stage placeholder">
         <div>No image preview attached — annotation pin coordinates listed below.</div>
         ${markerHtml}
       </div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Client Proofing Review — ${title}</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#050b12;color:#e2e8f0;margin:0;padding:24px;}
  .sheet{max-width:960px;margin:0 auto;background:#0b1623;border:1px solid #1c334c;border-radius:14px;padding:24px;}
  header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #1c334c;padding-bottom:16px;margin-bottom:20px;gap:16px;flex-wrap:wrap;}
  h1{font-size:20px;margin:0 0 4px;color:#f8fafc;}
  .meta{font-size:12px;color:#94a3b8;}
  .print-btn{background:#0284c7;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-size:12px;font-weight:600;cursor:pointer;}
  .stage{position:relative;border:1px solid #1c334c;border-radius:10px;overflow:hidden;background:#050b12;margin-bottom:20px;max-height:520px;display:flex;align-items:center;justify-content:center;}
  .stage img{display:block;max-width:100%;max-height:520px;object-fit:contain;}
  .stage.placeholder{height:220px;color:#64748b;font-size:12px;}
  .pin{position:absolute;transform:translate(-50%,-50%);width:22px;height:22px;border-radius:999px;color:#050b12;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;border:2px solid #050b12;box-shadow:0 2px 6px rgba(0,0,0,.5);}
  table{width:100%;border-collapse:collapse;font-size:12px;}
  th,td{text-align:left;padding:10px;border-bottom:1px solid #1c334c;}
  th{color:#38bdf8;font-size:11px;text-transform:uppercase;letter-spacing:.04em;}
  .badge{display:inline-flex;width:20px;height:20px;border-radius:999px;color:#050b12;font-weight:700;align-items:center;justify-content:center;font-size:11px;}
  .coords{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#94a3b8;white-space:nowrap;}
  .status{white-space:nowrap;}
  .empty{text-align:center;color:#64748b;padding:20px;}
  .signoff{margin-top:24px;display:grid;grid-template-columns:1fr 1fr;gap:20px;font-size:12px;color:#94a3b8;}
  .sig-line{border-bottom:1px solid #1c334c;padding-top:24px;margin-bottom:4px;}
  @media print{body{background:#fff;color:#0f172a;padding:0;}.sheet{background:#fff;border:none;}th{color:#0369a1;}td,th,header,.sig-line{border-color:#cbd5e1;}.print-btn{display:none;}}
</style>
</head>
<body>
  <main class="sheet">
    <header>
      <div>
        <h1>Client Proofing Review — ${title}</h1>
        <div class="meta">Author: ${author} · Dimensions: ${escapeHtml(dims)} · Pins: ${input.notes.length} · Generated: ${escapeHtml(ts)}</div>
      </div>
      <button class="print-btn" onclick="window.print()">Print / Save PDF</button>
    </header>
    ${previewSection}
    <table>
      <thead>
        <tr><th>#</th><th>Coords</th><th>Annotation</th><th>Sign-Off</th></tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
    <section class="signoff">
      <div><div class="sig-line"></div>Client Signature &amp; Approval</div>
      <div><div class="sig-line"></div>Date</div>
    </section>
  </main>
</body>
</html>`;
}

export function downloadProofingReport(input: ProofingReportInput): void {
  const html = buildProofingReportHtml(input);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const stem = (input.documentName || 'proof').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${stem}-proofing-review.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
