import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { AppLanguage, LayerItem, SnapModeFlags } from '../types/editor';
import { translate } from '../i18n/translations';

export type BooleanSnapModeFlag = {
  [K in keyof SnapModeFlags]: SnapModeFlags[K] extends boolean ? K : never;
}[keyof SnapModeFlags];

export interface DraftingInspectorCardsProps {
  docName: string;
  docWidth: number;
  docHeight: number;
  bitDepth: number;
  historyCount: number;
  layers: LayerItem[];
  selectedLayerId: string | null;
  selectedLayerName: string | null;
  activePresetName: string | null;
  tileSize: number;
  tileCols: number;
  tileRows: number;
  mipLevels: number;
  showGrid: boolean;
  onToggleGrid: () => void;
  showRulers: boolean;
  onToggleRulers: () => void;
  snapModes: SnapModeFlags;
  onToggleSnapMode: (flag: BooleanSnapModeFlag) => void;
  onSelectLayer: (layerId: string) => void;
  language?: AppLanguage;
}

const AccordionCard: React.FC<{
  title: string;
  countBadge?: number;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ title, countBadge, open, onToggle, children }) => (
  <section className="rounded-md border border-[var(--ps-panel-border)] bg-[var(--ps-panel-surface)] overflow-hidden">
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="w-full px-2.5 py-1.5 border-b border-[var(--ps-panel-border)] flex items-center justify-between text-left hover:bg-[var(--ws-hover)] transition-colors"
    >
      <span className="text-[11px] font-semibold text-[#29b6f6]">{title}</span>
      <span className="flex items-center gap-1.5">
        {typeof countBadge === 'number' && (
          <span className="font-mono-nums text-[10px] text-[var(--ps-panel-muted)]">
            {countBadge}
          </span>
        )}
        {open ? (
          <ChevronUp className="w-3.5 h-3.5 text-[var(--ps-panel-muted)]" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-[var(--ps-panel-muted)]" />
        )}
      </span>
    </button>
    {open && <div className="divide-y divide-[var(--ps-panel-border)]/70 text-[11px]">{children}</div>}
  </section>
);

const aidBtnCls = (on: boolean) =>
  `flex-1 px-2 py-0.5 rounded-[5px] border text-[11px] font-medium text-center transition-colors whitespace-nowrap ${
    on
      ? 'bg-[#0284c7] border-[#38bdf8] text-white shadow-xs'
      : 'bg-[var(--ps-panel-input)] border-[var(--ps-panel-border)] text-[var(--ps-panel-muted)] hover:text-[var(--ps-panel-text)] hover:border-[var(--ws-border-strong)]'
  }`;

/**
 * Reusable CAD Blueprint Properties cards matching the reference deep-navy drafting layout:
 * Selection Summary Strip, General, Drafting Aids (live toggle pairs), and Document Statistics.
 */
export const DraftingInspectorCards: React.FC<DraftingInspectorCardsProps> = ({
  docName,
  docWidth,
  docHeight,
  bitDepth,
  historyCount,
  layers,
  selectedLayerId,
  selectedLayerName,
  activePresetName,
  tileSize,
  tileCols,
  tileRows,
  mipLevels,
  showGrid,
  onToggleGrid,
  showRulers,
  onToggleRulers,
  snapModes,
  onToggleSnapMode,
  onSelectLayer,
  language = 'en',
}) => {
  const [openGeneral, setOpenGeneral] = useState(true);
  const [openAids, setOpenAids] = useState(true);
  const [openStats, setOpenStats] = useState(true);
  const t = (key: Parameters<typeof translate>[1]) => translate(language, key);

  return (
    <>
      <div className="rounded-md border border-[var(--ps-panel-border)] bg-[var(--ps-panel-surface)] px-2.5 py-2 flex items-center justify-between gap-2">
        <span className="font-semibold text-[var(--ps-panel-text)] truncate">
          {selectedLayerName ?? t('drafting.noSelection')}
        </span>
        <span className="font-mono-nums text-[11px] text-[var(--ps-panel-muted)] shrink-0">
          {layers.length} {t('drafting.layers').toLowerCase()}
        </span>
      </div>

      <AccordionCard title={t('drafting.general')} open={openGeneral} onToggle={() => setOpenGeneral((v) => !v)}>
        <div className="px-2.5 py-1.5 grid grid-cols-[88px_1fr] items-center gap-2">
          <span className="text-[var(--ps-panel-muted)]">{t('drafting.activeLayer')}</span>
          <select
            aria-label="Active Layer Selector"
            value={selectedLayerId ?? ''}
            onChange={(e) => {
              if (e.target.value) onSelectLayer(e.target.value);
            }}
            className="w-full px-1.5 py-0.5 rounded-[5px] bg-[var(--ps-panel-input)] border border-[var(--ps-panel-border)] text-[11px] text-[var(--ps-panel-text)] truncate"
          >
            {layers.length === 0 && <option value="">None</option>}
            {layers.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div className="px-2.5 py-1.5 grid grid-cols-[88px_1fr] items-center gap-2">
          <span className="text-[var(--ps-panel-muted)]">{t('drafting.activePreset')}</span>
          <span className="font-mono-nums text-[#29b6f6] truncate">{activePresetName ?? 'None'}</span>
        </div>
        <div className="px-2.5 py-1.5 grid grid-cols-[88px_1fr] items-center gap-2">
          <span className="text-[var(--ps-panel-muted)]">{t('drafting.bitDepth')}</span>
          <span className="font-mono-nums text-[var(--ps-panel-text)]">{bitDepth}-bit</span>
        </div>
        <div className="px-2.5 py-1.5 grid grid-cols-[88px_1fr] items-center gap-2">
          <span className="text-[var(--ps-panel-muted)]">{t('drafting.file')}</span>
          <span className="font-mono-nums text-[var(--ps-panel-text)] truncate">{docName}</span>
        </div>
      </AccordionCard>

      <AccordionCard title={t('drafting.aids')} open={openAids} onToggle={() => setOpenAids((v) => !v)}>
        <div className="px-2.5 py-1.5 grid grid-cols-[88px_1fr] items-center gap-2">
          <span className="text-[var(--ps-panel-muted)]">{t('drafting.grid')} / {t('drafting.snap')}</span>
          <div className="flex items-center gap-1.5">
            <button type="button" aria-pressed={showGrid} onClick={onToggleGrid} className={aidBtnCls(showGrid)}>
              {t('drafting.grid')}
            </button>
            <button
              type="button"
              aria-pressed={snapModes.enabled}
              onClick={() => onToggleSnapMode('enabled')}
              className={aidBtnCls(snapModes.enabled)}
            >
              {t('drafting.snap')}
            </button>
          </div>
        </div>
        <div className="px-2.5 py-1.5 grid grid-cols-[88px_1fr] items-center gap-2">
          <span className="text-[var(--ps-panel-muted)]">{t('drafting.rulers')} / {t('drafting.polar')}</span>
          <div className="flex items-center gap-1.5">
            <button type="button" aria-pressed={showRulers} onClick={onToggleRulers} className={aidBtnCls(showRulers)}>
              {t('drafting.rulers')}
            </button>
            <button
              type="button"
              aria-pressed={snapModes.polar}
              onClick={() => onToggleSnapMode('polar')}
              className={aidBtnCls(snapModes.polar)}
            >
              {t('drafting.polar')}
            </button>
          </div>
        </div>
        <div className="px-2.5 py-1.5 grid grid-cols-[88px_1fr] items-center gap-2">
          <span className="text-[var(--ps-panel-muted)]">{t('drafting.osnap')} / {t('drafting.grid')}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-pressed={snapModes.endpoint}
              onClick={() => onToggleSnapMode('endpoint')}
              className={aidBtnCls(snapModes.endpoint)}
            >
              {t('drafting.osnap')}
            </button>
            <button
              type="button"
              aria-pressed={snapModes.grid}
              onClick={() => onToggleSnapMode('grid')}
              className={aidBtnCls(snapModes.grid)}
            >
              {t('drafting.gsnap')}
            </button>
          </div>
        </div>
        <div className="px-2.5 py-1.5 grid grid-cols-[88px_1fr] items-center gap-2">
          <span className="text-[var(--ps-panel-muted)]">{t('drafting.tileScale')}</span>
          <span className="font-mono-nums text-[var(--ps-panel-text)]">{tileSize}px</span>
        </div>
      </AccordionCard>

      <AccordionCard
        title={t('drafting.stats')}
        countBadge={layers.length}
        open={openStats}
        onToggle={() => setOpenStats((v) => !v)}
      >
        <div className="px-2.5 py-1.5 grid grid-cols-[88px_1fr] items-center gap-2">
          <span className="text-[var(--ps-panel-muted)]">{t('drafting.dimensions')}</span>
          <span className="font-mono-nums text-[var(--ps-panel-text)]">
            {docWidth} × {docHeight}
          </span>
        </div>
        <div className="px-2.5 py-1.5 grid grid-cols-[88px_1fr] items-center gap-2">
          <span className="text-[var(--ps-panel-muted)]">{t('drafting.layers')}</span>
          <span className="font-mono-nums text-[var(--ps-panel-text)]">{layers.length}</span>
        </div>
        <div className="px-2.5 py-1.5 grid grid-cols-[88px_1fr] items-center gap-2">
          <span className="text-[var(--ps-panel-muted)]">{t('drafting.tileGrid')}</span>
          <span className="font-mono-nums text-[var(--ps-panel-text)]">
            {tileCols} × {tileRows}
          </span>
        </div>
        <div className="px-2.5 py-1.5 grid grid-cols-[88px_1fr] items-center gap-2">
          <span className="text-[var(--ps-panel-muted)]">{t('drafting.mipLevels')}</span>
          <span className="font-mono-nums text-[var(--ps-panel-text)]">{mipLevels}</span>
        </div>
        <div className="px-2.5 py-1.5 grid grid-cols-[88px_1fr] items-center gap-2">
          <span className="text-[var(--ps-panel-muted)]">{t('drafting.history')}</span>
          <span className="font-mono-nums text-[var(--ps-panel-text)]">{historyCount}</span>
        </div>
      </AccordionCard>
    </>
  );
};
