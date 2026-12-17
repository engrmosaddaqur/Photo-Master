/**
 * Hardware Stylus Telemetry & Coalesced High-Frequency Pen Ink Utility
 * Supports Windows Ink / Wacom / S-Pen / Apple Pencil PointerEvent extensions:
 * - tiltX / tiltY -> tiltMagnitudeDeg (0..90 deg) & tiltAzimuthRad
 * - twist (0..359 deg) -> barrel rotation radians
 * - getCoalescedEvents() high-rate 120Hz–240Hz batch capture
 * - Barrel tail eraser detection (buttons === 32 || button === 5)
 */

export interface StylusBrushSample {
  pointerType: string;
  isStylus: boolean;
  isEraserTail: boolean;
  pressure: number;
  tiltX: number;
  tiltY: number;
  twist: number;
  tiltMagnitudeDeg: number;
  tiltAzimuthRad: number;
  /** Elliptical major/minor tip squash factor for calligraphy & airbrush tilt shading */
  ellipseScaleX: number;
  ellipseScaleY: number;
  /** Canvas rotation angle in radians combining twist + tilt azimuth */
  dabRotationRad: number;
  clientX: number;
  clientY: number;
}

export function extractStylusBrushSample(e: {
  pointerType?: string;
  buttons?: number;
  button?: number;
  pressure?: number;
  tiltX?: number;
  tiltY?: number;
  twist?: number;
  clientX?: number;
  clientY?: number;
}): StylusBrushSample {
  const pointerType = e.pointerType ?? 'mouse';
  const isStylus = pointerType === 'pen';
  const isEraserTail = isStylus && (e.buttons === 32 || e.button === 5);

  const rawPressure = typeof e.pressure === 'number' ? e.pressure : 0.75;
  const pressure = rawPressure > 0 ? Math.max(0.02, Math.min(1, rawPressure)) : isStylus ? 0.5 : 0.85;
  const tiltX = Number.isFinite(e.tiltX) ? (e.tiltX as number) : 0;
  const tiltY = Number.isFinite(e.tiltY) ? (e.tiltY as number) : 0;
  const twist = Number.isFinite(e.twist) ? (e.twist as number) : 0;

  const tiltMagnitudeDeg = Math.min(90, Math.hypot(tiltX, tiltY));
  const tiltAzimuthRad = tiltMagnitudeDeg > 4 ? Math.atan2(tiltY, tiltX) : 0;

  // Mild elongation when tilting a pencil/brush past 15 degrees
  const tiltNorm = Math.max(0, (tiltMagnitudeDeg - 10) / 75);
  const ellipseScaleX = 1 + tiltNorm * 0.75;
  const ellipseScaleY = Math.max(0.45, 1 - tiltNorm * 0.35);

  const twistRad = (twist * Math.PI) / 180;
  const dabRotationRad = twistRad + tiltAzimuthRad;

  return {
    pointerType,
    isStylus,
    isEraserTail,
    pressure,
    tiltX,
    tiltY,
    twist,
    tiltMagnitudeDeg,
    tiltAzimuthRad,
    ellipseScaleX,
    ellipseScaleY,
    dabRotationRad,
    clientX: e.clientX ?? 0,
    clientY: e.clientY ?? 0,
  };
}

/**
 * Extracts high-frequency sub-frame coalesced events if supported by browser/OS,
 * falling back cleanly to the single PointerEvent.
 */
export function extractCoalescedStylusSamples(
  nativeEvent: PointerEvent | {
    pointerType?: string;
    buttons?: number;
    button?: number;
    pressure?: number;
    tiltX?: number;
    tiltY?: number;
    twist?: number;
    clientX?: number;
    clientY?: number;
    getCoalescedEvents?: () => PointerEvent[];
  }
): StylusBrushSample[] {
  const coalesced =
    typeof nativeEvent.getCoalescedEvents === 'function'
      ? nativeEvent.getCoalescedEvents()
      : [];
  if (coalesced && coalesced.length > 0) {
    return coalesced.map((ev) => extractStylusBrushSample(ev));
  }
  return [extractStylusBrushSample(nativeEvent)];
}
