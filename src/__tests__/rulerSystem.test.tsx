import { describe, expect, it } from 'vitest';
import {
  computeRulerTicks,
  constrainRulerAngle,
  formatRulerCoord,
  pickRulerStep,
  signedPixelsToUnit,
  signedUnitToPixels,
  snapNormToRulerTick,
} from '../services/rulerEngine';

describe('Ruler System Engine', () => {
  it('converts signed pixel coordinates accurately across px, pt, mm, cm, and in', () => {
    expect(signedPixelsToUnit(-300, 'in', 300)).toBeCloseTo(-1, 5);
    expect(signedUnitToPixels(-1, 'in', 300)).toBeCloseTo(-300, 5);
    expect(signedPixelsToUnit(300, 'pt', 300)).toBeCloseTo(72, 5);
    expect(signedPixelsToUnit(300, 'mm', 300)).toBeCloseTo(25.4, 5);
    expect(signedPixelsToUnit(300, 'cm', 300)).toBeCloseTo(2.54, 5);
    expect(signedPixelsToUnit(-120, 'px', 300)).toBe(-120);

    expect(formatRulerCoord(-300, 'in', 300)).toBe('-1 in');
    expect(formatRulerCoord(300, 'mm', 300)).toBe('25.4 mm');
    expect(formatRulerCoord(0, 'px', 300)).toBe('0 px');
  });

  it('adapts major tick interval cleanly to zoom scale and measurement unit', () => {
    const zoomedOutPx = pickRulerStep(0.25, 'px', 300);
    const zoomedInPx = pickRulerStep(4, 'px', 300);
    expect(zoomedOutPx.majorStep).toBeGreaterThan(zoomedInPx.majorStep);

    const inches = pickRulerStep(0.5, 'in', 300);
    expect(inches.subdivisions).toBeGreaterThanOrEqual(4);
  });

  it('generates zoom-synced ticks with custom zero origin offset', () => {
    const { ticks } = computeRulerTicks({
      rulerLengthPx: 800,
      canvasStartScreenPx: 100,
      canvasLengthScreenPx: 600,
      docLengthPx: 1200,
      originNorm: 0.5,
      unit: 'px',
      dpi: 300,
    });
    const majors = ticks.filter((t) => t.level === 'major');
    expect(majors.length).toBeGreaterThanOrEqual(4);
    const zeroTick = majors.find((t) => Math.abs(t.value) < 1e-5);
    expect(zeroTick).toBeTruthy();
    expect(zeroTick!.screenPos).toBeCloseTo(400, 1);
    expect(majors.some((t) => t.value < 0)).toBe(true);
    expect(majors.some((t) => t.value > 0)).toBe(true);
  });

  it('snaps normalized guide coordinates to ruler ticks and constrains ruler angle to 45°', () => {
    const snapped = snapNormToRulerTick(0.249, 1000, 1, 0, 'px', 300);
    expect(snapped).toBeCloseTo(0.25, 3);

    const constrained = constrainRulerAngle(0.2, 0.2, 0.6, 0.23, 1000, 1000);
    expect(constrained.y).toBeCloseTo(0.2, 3);
    expect(constrained.x).toBeGreaterThan(0.5);

    const diag = constrainRulerAngle(0.1, 0.1, 0.4, 0.37, 1000, 1000);
    expect(Math.abs(diag.x - 0.1 - (diag.y - 0.1))).toBeLessThan(0.01);
  });
});
