import { ShortcutDefinition } from '../components/GlobalShortcuts';
import { triggerBlobDownload } from '../export/exporter';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildShortcutsCheatSheetHtml(
  shortcuts: ShortcutDefinition[],
  categories: readonly string[]
): string {
  const generatedDate = new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const sections = categories
    .map((category) => {
      const items = shortcuts.filter((s) => s.category === category);
      if (items.length === 0) return '';
      const rows = items
        .map((item) => {
          const keysHtml = item.keys
            .map((k) => `<kbd>${escapeHtml(k)}</kbd>`)
            .join('<span class="plus">+</span>');
          return `<tr><td class="act">${escapeHtml(item.action)}</td><td class="desc">${escapeHtml(item.description)}</td><td class="keys">${keysHtml}</td></tr>`;
        })
        .join('');
      return `<section><h2>${escapeHtml(category)} <span>(${items.length})</span></h2><table><tbody>${rows}</tbody></table></section>`;
    })
    .filter(Boolean)
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>PHOTO MASTER — Keyboard Shortcuts Cheat Sheet</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f8fafc; color: #0f172a; line-height: 1.4; }
  header { background: #0b1623; color: #f8fafc; padding: 20px 28px; border-bottom: 3px solid #29b6f6; display: flex; justify-content: space-between; align-items: baseline; }
  header h1 { margin: 0; font-size: 20px; letter-spacing: 0.02em; }
  header p { margin: 0; font-size: 12px; color: #94adc7; }
  main { max-width: 1080px; margin: 0 auto; padding: 20px 28px 36px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; }
  section { background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; break-inside: avoid; }
  h2 { margin: 0; padding: 8px 12px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; background: #eef6fc; color: #0369a1; border-bottom: 1px solid #cbd5e1; }
  h2 span { font-weight: 500; color: #64748b; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  tr { border-bottom: 1px solid #e2e8f0; }
  tr:last-child { border-bottom: 0; }
  td { padding: 6px 10px; vertical-align: middle; }
  td.act { font-weight: 600; width: 34%; color: #0f172a; }
  td.desc { color: #475569; font-size: 11px; }
  td.keys { text-align: right; white-space: nowrap; }
  kbd { display: inline-block; padding: 2px 6px; font-size: 10px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600; color: #0f172a; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 4px; }
  .plus { margin: 0 2px; font-size: 10px; color: #64748b; }
  @media (max-width: 820px) { main { grid-template-columns: 1fr; } }
  @media print { body { background: #ffffff; } header { -webkit-print-color-adjust: exact; print-color-adjust: exact; } main { padding: 12px 0; gap: 12px; } }
</style>
</head>
<body>
  <header>
    <h1>PHOTO MASTER — Keyboard Shortcuts</h1>
    <p>Offline Reference · ${escapeHtml(String(shortcuts.length))} shortcuts · ${escapeHtml(generatedDate)}</p>
  </header>
  <main>
    ${sections}
  </main>
</body>
</html>`;
}

export function downloadShortcutsCheatSheet(
  shortcuts: ShortcutDefinition[],
  categories: readonly string[]
): void {
  const html = buildShortcutsCheatSheetHtml(shortcuts, categories);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(blob, 'photo-master-shortcuts-cheat-sheet.html');
}
