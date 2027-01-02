import { BatchProcessedResult } from './batchProcessor';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatReportBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface BatchReportOptions {
  results: BatchProcessedResult[];
  stripMetadata: boolean;
  exportFormat: string;
  exportQuality: number;
  generatedAt?: Date;
}

/**
 * Generates a self-contained, XSS-escaped, printable HTML summary report
 * documenting every batch-exported file and its metadata/privacy status.
 */
export function buildBatchReportHtml(options: BatchReportOptions): string {
  const { results, stripMetadata, exportFormat, exportQuality, generatedAt = new Date() } = options;
  const totalBytes = results.reduce((sum, r) => sum + (Number.isFinite(r.byteSize) ? r.byteSize : 0), 0);
  const privacyStatus = stripMetadata
    ? 'EXIF & GPS Metadata Stripped (Privacy Safe)'
    : 'Metadata Retained / Synced';

  const rowsHtml = results
    .map(
      (r, idx) => `
      <tr>
        <td class="num">${idx + 1}</td>
        <td><strong>${escapeHtml(r.filename)}</strong><br><span class="muted">${escapeHtml(r.name)}</span></td>
        <td class="num">${r.width} × ${r.height}</td>
        <td class="num">${formatReportBytes(r.byteSize)}</td>
        <td>${escapeHtml(r.appliedSummary || 'Original')}</td>
        <td><span class="badge ${stripMetadata ? 'safe' : 'warn'}">${stripMetadata ? 'Stripped' : escapeHtml(r.exifSummary || 'Retained')}</span></td>
      </tr>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>PHOTO MASTER — Batch Processing & Privacy Report</title>
<style>
  :root { color-scheme: dark light; }
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #050b12; color: #e2e8f0; padding: 28px; }
  .sheet { max-width: 980px; margin: 0 auto; background: #0b1623; border: 1px solid #1c334c; border-radius: 12px; padding: 24px; }
  h1 { margin: 0 0 6px; font-size: 20px; color: #38bdf8; }
  .meta { display: flex; flex-wrap: wrap; gap: 16px; font-size: 12px; color: #94a3b8; margin-bottom: 18px; }
  .pill { padding: 4px 10px; border-radius: 6px; font-weight: 600; font-size: 11px; border: 1px solid #1c334c; }
  .safe { background: rgba(16, 185, 129, 0.16); color: #6ee7b7; border-color: rgba(16, 185, 129, 0.4); }
  .warn { background: rgba(245, 158, 11, 0.16); color: #fcd34d; border-color: rgba(245, 158, 11, 0.4); }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border-bottom: 1px solid #1c334c; padding: 10px 8px; text-align: left; vertical-align: top; }
  th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #7dd3fc; background: #0e1c2c; }
  .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .muted { color: #94a3b8; font-size: 11px; }
  .badge { display: inline-block; padding: 2px 7px; border-radius: 4px; font-size: 10px; font-weight: 600; border: 1px solid transparent; }
  footer { margin-top: 18px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
  @media print {
    body { background: #fff; color: #0f172a; padding: 0; }
    .sheet { background: #fff; border: none; padding: 0; }
    th { background: #f1f5f9; color: #0f172a; }
    th, td { border-color: #cbd5e1; }
    .safe { color: #065f46; border-color: #10b981; }
    .warn { color: #92400e; border-color: #f59e0b; }
  }
</style>
</head>
<body>
  <div class="sheet">
    <h1>PHOTO MASTER — Batch Processing &amp; Privacy Report</h1>
    <div class="meta">
      <span>Generated: ${escapeHtml(generatedAt.toLocaleString())}</span>
      <span>Files: ${results.length}</span>
      <span>Total Size: ${formatReportBytes(totalBytes)}</span>
      <span>Format: ${escapeHtml(exportFormat.toUpperCase())} (${exportQuality}%)</span>
      <span class="pill ${stripMetadata ? 'safe' : 'warn'}">${escapeHtml(privacyStatus)}</span>
    </div>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Output / Source</th>
          <th>Dimensions</th>
          <th>Size</th>
          <th>Processing Summary</th>
          <th>Metadata Status</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
    <footer>
      <span>100% Offline Processing · Zero Cloud Upload</span>
      <span>PHOTO MASTER Studio</span>
    </footer>
  </div>
</body>
</html>`;
}

export function downloadBatchReportHtml(options: BatchReportOptions): void {
  const html = buildBatchReportHtml(options);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `photomaster-batch-report-${new Date().toISOString().slice(0, 10)}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
