export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function srgbToLinear(v: number): number {
  const c = Math.max(0, Math.min(1, v / 255));
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(lin: number): number {
  const c = Math.max(0, Math.min(1, lin));
  const out = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(out * 255)));
}

/**
 * Pure-JS 32-bit BGRA BMP encoder used as universal DataURL serializer
 * (works even in headless jsdom environments without node-canvas).
 */
export function encodeRgbaToBmpDataUrl(rgba: Uint8ClampedArray, w: number, h: number): string {
  const width = Math.max(1, Math.round(w));
  const height = Math.max(1, Math.round(h));
  const rowBytes = width * 4;
  const pixelSize = rowBytes * height;
  const fileSize = 54 + pixelSize;
  const buf = new ArrayBuffer(fileSize);
  const view = new DataView(buf);
  view.setUint16(0, 0x424d, false);
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 32, true);
  view.setUint32(34, pixelSize, true);

  const bytes = new Uint8Array(buf);
  for (let y = 0; y < height; y++) {
    const srcRow = height - 1 - y;
    const dstOff = 54 + y * rowBytes;
    for (let x = 0; x < width; x++) {
      const si = (srcRow * width + x) * 4;
      const di = dstOff + x * 4;
      bytes[di] = rgba[si + 2] ?? 0;
      bytes[di + 1] = rgba[si + 1] ?? 0;
      bytes[di + 2] = rgba[si] ?? 0;
      bytes[di + 3] = rgba[si + 3] ?? 255;
    }
  }
  return `data:image/bmp;base64,${uint8ToBase64(bytes)}`;
}
