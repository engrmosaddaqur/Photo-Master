import React, { useState } from 'react';
import { BookmarkPlus, Check, Sparkles, Trash2, Type } from 'lucide-react';
import { LayerItem } from '../types/editor';
import {
  BUILTIN_TEXT_STYLES,
  CURATED_FONT_PAIRINGS,
  TextStylePreset,
  deleteCustomTextStyle,
  loadCustomTextStyles,
  saveCustomTextStyle,
} from '../services/textStylesStore';

interface TextStylePresetsCardProps {
  layer: LayerItem;
  onApply: (patch: Partial<LayerItem>, pushHistory?: boolean) => void;
  onNotify?: (msg: string) => void;
}

const DEFAULT_DROP_SHADOW = {
  enabled: true,
  offsetX: 0,
  offsetY: 4,
  blur: 12,
  color: '#000000',
  opacity: 65,
  useGlobalLight: false,
};

export const TextStylePresetsCard: React.FC<TextStylePresetsCardProps> = ({
  layer,
  onApply,
  onNotify,
}) => {
  const [customStyles, setCustomStyles] = useState<TextStylePreset[]>(() =>
    loadCustomTextStyles()
  );
  const [styleName, setStyleName] = useState('');
  const [role, setRole] = useState<TextStylePreset['role']>('heading');
  const [feedback, setFeedback] = useState<string | null>(null);

  const flash = (msg: string) => {
    setFeedback(msg);
    onNotify?.(msg);
    window.setTimeout(() => {
      setFeedback((cur) => (cur === msg ? null : cur));
    }, 2400);
  };

  const applyPreset = (preset: TextStylePreset) => {
    const nextEffects = preset.shadow
      ? {
          ...(layer.effects ?? {}),
          dropShadow: {
            ...(layer.effects?.dropShadow ?? DEFAULT_DROP_SHADOW),
            enabled: true,
          },
        }
      : {
          ...(layer.effects ?? {}),
          dropShadow: layer.effects?.dropShadow
            ? { ...layer.effects.dropShadow, enabled: false }
            : undefined,
        };

    onApply(
      {
        fontFamily: preset.fontFamily,
        fontSize: preset.fontSize,
        fontWeight: preset.fontWeight,
        letterSpacing: preset.letterSpacing,
        textColor: preset.color,
        effects: nextEffects,
      },
      true
    );
    flash(`Applied "${preset.name}"`);
  };

  const handleSaveCurrent = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = styleName.trim();
    if (!trimmed) {
      flash('Enter a style name first.');
      return;
    }
    const weightRaw = layer.fontWeight;
    const weightNum =
      typeof weightRaw === 'number'
        ? weightRaw
        : weightRaw === 'bold'
          ? 700
          : 400;

    const res = saveCustomTextStyle({
      name: trimmed,
      role,
      fontFamily: layer.fontFamily || 'Inter, sans-serif',
      fontSize: layer.fontSize || 32,
      fontWeight: weightNum,
      letterSpacing: layer.letterSpacing ?? 0,
      color: layer.textColor || '#ffffff',
      shadow: Boolean(layer.effects?.dropShadow?.enabled),
    });

    if (res.error) {
      flash(res.error);
      return;
    }
    setCustomStyles(res.styles);
    setStyleName('');
    flash(`Saved "${res.saved?.name ?? trimmed}"`);
  };

  const handleDelete = (style: TextStylePreset) => {
    const next = deleteCustomTextStyle(style.id);
    setCustomStyles(next);
    flash(`Deleted "${style.name}"`);
  };

  const allStyles = [...BUILTIN_TEXT_STYLES, ...customStyles];

  return (
    <section
      data-testid="text-style-presets-card"
      className="rounded-md border border-[var(--ps-panel-border)] bg-[var(--ps-panel-surface)] overflow-hidden"
    >
      <div className="px-2.5 py-1.5 border-b border-[var(--ps-panel-border)] flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-400">
          <Type className="w-3.5 h-3.5" />
          Typography Styles &amp; Pairings
        </span>
        {feedback && (
          <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 truncate max-w-[130px]">
            <Check className="w-3 h-3 shrink-0" />
            {feedback}
          </span>
        )}
      </div>

      <div className="p-2.5 space-y-2.5">
        {/* Saved & Built-in Style Chips */}
        <div className="grid grid-cols-2 gap-1.5">
          {allStyles.map((preset) => (
            <div
              key={preset.id}
              className="group relative flex items-center rounded bg-[#050b12]/70 border border-[#1c334c] hover:border-sky-400/70 transition-colors overflow-hidden"
            >
              <button
                type="button"
                onClick={() => applyPreset(preset)}
                className="flex-1 min-w-0 text-left px-2 py-1.5"
                title={`Apply ${preset.name} (${preset.fontFamily}, ${preset.fontSize}px)`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0"
                    style={{ backgroundColor: preset.color }}
                  />
                  <span className="text-[11px] font-medium text-slate-100 truncate">
                    {preset.name}
                  </span>
                </div>
                <div className="text-[9px] text-slate-400 truncate font-mono-nums mt-0.5">
                  {preset.role} · {preset.fontSize}px · w{preset.fontWeight}
                </div>
              </button>
              {!preset.builtIn && (
                <button
                  type="button"
                  aria-label={`Delete text style ${preset.name}`}
                  onClick={() => handleDelete(preset)}
                  className="px-1.5 self-stretch flex items-center text-slate-500 hover:text-rose-400 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Save Current Layer Style */}
        <form onSubmit={handleSaveCurrent} className="space-y-1.5 pt-2 border-t border-[var(--ps-panel-border)]">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Save Current Layer Style
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              aria-label="New text style name"
              value={styleName}
              onChange={(e) => setStyleName(e.target.value)}
              placeholder="e.g. Brand Poster Title"
              className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--ps-panel-input)] border border-[var(--ps-panel-border)] text-[11px] text-[var(--ps-panel-text)]"
            />
            <select
              aria-label="Text style role"
              value={role}
              onChange={(e) => setRole(e.target.value as TextStylePreset['role'])}
              className="px-1.5 py-1 rounded bg-[var(--ps-panel-input)] border border-[var(--ps-panel-border)] text-[10px] text-[var(--ps-panel-text)]"
            >
              <option value="heading">Heading</option>
              <option value="subhead">Subhead</option>
              <option value="body">Body</option>
              <option value="caption">Caption</option>
            </select>
            <button
              type="submit"
              aria-label="Save text style"
              className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-semibold inline-flex items-center gap-1 shrink-0"
            >
              <BookmarkPlus className="w-3 h-3" />
              Save
            </button>
          </div>
        </form>

        {/* Curated Font Pairings */}
        <div className="space-y-1.5 pt-2 border-t border-[var(--ps-panel-border)]">
          <div className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <Sparkles className="w-3 h-3 text-sky-400" />
            Curated Font Pairings
          </div>
          <div className="space-y-1.5">
            {CURATED_FONT_PAIRINGS.map((pair) => (
              <div
                key={pair.id}
                className="p-2 rounded bg-[#050b12]/60 border border-[#1c334c] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-slate-100 truncate">
                    {pair.label}
                  </div>
                  <div className="text-[9px] text-slate-400 truncate">{pair.vibe}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Apply heading font from ${pair.label}`}
                    onClick={() => {
                      onApply({ fontFamily: pair.headingFont, fontWeight: 700 }, true);
                      flash(`${pair.label} heading`);
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#0e1c2c] hover:bg-sky-600 border border-[#1c334c] text-[9px] font-semibold text-sky-200 hover:text-white"
                  >
                    Head
                  </button>
                  <button
                    type="button"
                    aria-label={`Apply body font from ${pair.label}`}
                    onClick={() => {
                      onApply({ fontFamily: pair.bodyFont, fontWeight: 400 }, true);
                      flash(`${pair.label} body`);
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#0e1c2c] hover:bg-sky-600 border border-[#1c334c] text-[9px] font-semibold text-slate-200 hover:text-white"
                  >
                    Body
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
