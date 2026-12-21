import React, { useEffect, useState } from 'react';
import { X, MoveHorizontal, MoveVertical } from 'lucide-react';
import { DocumentUnit } from '../../types/editor';
import { signedPixelsToUnit, signedUnitToPixels } from '../../services/rulerEngine';
import { DEFAULT_DOCUMENT_DPI } from '../../services/documentUnits';

export type GuideInputUnit = DocumentUnit | '%';

export interface NewGuideModalProps {
  open: boolean;
  initialAxis?: 'h' | 'v';
  initialNorm?: number;
  editingGuideId?: string | null;
  docWidth: number;
  docHeight: number;
  dpi?: number;
  defaultUnit: DocumentUnit;
  originNormX: number;
  originNormY: number;
  onClose: () => void;
  onConfirm: (axis: 'h' | 'v', positionNorm: number, editingGuideId?: string | null) => void;
}

export const NewGuideModal: React.FC<NewGuideModalProps> = ({
  open,
  initialAxis = 'v',
  initialNorm = 0.5,
  editingGuideId = null,
  docWidth,
  docHeight,
  dpi = DEFAULT_DOCUMENT_DPI,
  defaultUnit,
  originNormX,
  originNormY,
  onClose,
  onConfirm,
}) => {
  const [axis, setAxis] = useState<'h' | 'v'>(initialAxis);
  const [unit, setUnit] = useState<GuideInputUnit>(defaultUnit);
  const [rawPos, setRawPos] = useState('50');

  useEffect(() => {
    if (!open) return;
    setAxis(initialAxis);
    setUnit(defaultUnit);
    const dim = initialAxis === 'h' ? docHeight : docWidth;
    const originNorm = initialAxis === 'h' ? originNormY : originNormX;
    const val = signedPixelsToUnit((initialNorm - originNorm) * dim, defaultUnit, dpi);
    setRawPos(defaultUnit === 'px' ? String(Math.round(val)) : val.toFixed(2).replace(/\.?0+$/, ''));
  }, [open, initialAxis, initialNorm, defaultUnit, docWidth, docHeight, dpi, originNormX, originNormY]);

  if (!open) return null;

  const handleUnitChange = (nextUnit: GuideInputUnit) => {
    const num = Number(rawPos);
    const dim = axis === 'h' ? docHeight : docWidth;
    const originNorm = axis === 'h' ? originNormY : originNormX;
    if (Number.isFinite(num)) {
      const currentNorm =
        unit === '%'
          ? num / 100
          : originNorm + signedUnitToPixels(num, unit, dpi) / Math.max(1, dim);
      if (nextUnit === '%') {
        setRawPos((currentNorm * 100).toFixed(1).replace(/\.0$/, ''));
      } else {
        const converted = signedPixelsToUnit((currentNorm - originNorm) * dim, nextUnit, dpi);
        setRawPos(
          nextUnit === 'px'
            ? String(Math.round(converted))
            : converted.toFixed(2).replace(/\.?0+$/, '')
        );
      }
    }
    setUnit(nextUnit);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(rawPos);
    if (!Number.isFinite(num)) return;
    const dim = axis === 'h' ? docHeight : docWidth;
    const originNorm = axis === 'h' ? originNormY : originNormX;
    const norm =
      unit === '%'
        ? num / 100
        : originNorm + signedUnitToPixels(num, unit, dpi) / Math.max(1, dim);
    onConfirm(axis, Math.max(0.005, Math.min(0.995, norm)), editingGuideId);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px]"
      onPointerDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editingGuideId ? 'Edit Guide' : 'New Guide'}
        onPointerDown={(e) => e.stopPropagation()}
        className="ps-panel w-72 rounded-sm shadow-2xl border border-[#2c2c2c] bg-[#4b4b4b] text-[#ededed] overflow-hidden"
      >
        <div className="ps-panel-tabbar flex items-center justify-between px-3 py-2 border-b border-[#2c2c2c] bg-[#424242]">
          <h3 className="text-[11px] font-semibold tracking-wide">
            {editingGuideId ? 'Edit Guide' : 'New Guide'}
          </h3>
          <button
            type="button"
            aria-label="Close New Guide Dialog"
            onClick={onClose}
            className="p-0.5 rounded hover:bg-white/10 text-[#c2c2c2]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-3 space-y-3 text-[11px]">
          <div className="space-y-1.5">
            <span className="text-[10px] uppercase tracking-wider text-[#c2c2c2]">Orientation</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={axis === 'h'}
                onClick={() => setAxis('h')}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-xs border text-[11px] transition-colors ${
                  axis === 'h'
                    ? 'bg-[#1473e6] border-[#1473e6] text-white font-medium'
                    : 'bg-[#3a3a3a] border-[#2c2c2c] text-[#ededed] hover:bg-[#5c5c5c]'
                }`}
              >
                <MoveHorizontal className="w-3.5 h-3.5" />
                Horizontal
              </button>
              <button
                type="button"
                aria-pressed={axis === 'v'}
                onClick={() => setAxis('v')}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-xs border text-[11px] transition-colors ${
                  axis === 'v'
                    ? 'bg-[#1473e6] border-[#1473e6] text-white font-medium'
                    : 'bg-[#3a3a3a] border-[#2c2c2c] text-[#ededed] hover:bg-[#5c5c5c]'
                }`}
              >
                <MoveVertical className="w-3.5 h-3.5" />
                Vertical
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="new-guide-pos" className="text-[10px] uppercase tracking-wider text-[#c2c2c2] block">
              Position ({axis === 'h' ? 'Y' : 'X'})
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="new-guide-pos"
                type="number"
                step="any"
                autoFocus
                value={rawPos}
                onChange={(e) => setRawPos(e.target.value)}
                className="flex-1 px-2 py-1 rounded-xs bg-[#3a3a3a] border border-[#2c2c2c] text-[#ededed] font-mono-nums text-[11px] focus:outline-none focus:border-[#1473e6]"
              />
              <select
                aria-label="Guide Position Unit"
                value={unit}
                onChange={(e) => handleUnitChange(e.target.value as GuideInputUnit)}
                className="w-16 px-1.5 py-1 rounded-xs bg-[#3a3a3a] border border-[#2c2c2c] text-[#ededed] text-[11px] focus:outline-none focus:border-[#1473e6]"
              >
                <option value="px">px</option>
                <option value="pt">pt</option>
                <option value="mm">mm</option>
                <option value="cm">cm</option>
                <option value="in">in</option>
                <option value="%">%</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-[#383838]">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1 rounded-xs bg-[#3a3a3a] border border-[#2c2c2c] hover:bg-[#5c5c5c] text-[#ededed]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3 py-1 rounded-xs bg-[#1473e6] hover:bg-[#0d66d0] text-white font-medium"
            >
              {editingGuideId ? 'Update' : 'OK'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
