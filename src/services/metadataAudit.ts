import { PhotoDocument } from '../types/editor';

export interface MetadataAuditItem {
  label: string;
  value: string;
  sensitive: boolean;
}

export interface MetadataAuditReport {
  riskLevel: 'clean' | 'info' | 'sensitive';
  sensitiveCount: number;
  items: MetadataAuditItem[];
  summaryText: string;
}

/**
 * Inspects a document's embedded EXIF/metadata fields and highlights
 * privacy-sensitive fields (GPS location, capture timestamp, device model).
 */
export function auditDocumentMetadata(doc?: PhotoDocument | null): MetadataAuditReport {
  if (!doc) {
    return {
      riskLevel: 'clean',
      sensitiveCount: 0,
      items: [],
      summaryText: 'No active document.',
    };
  }

  const items: MetadataAuditItem[] = [
    { label: 'File', value: doc.name, sensitive: false },
    { label: 'Dimensions', value: `${doc.width} × ${doc.height} px`, sensitive: false },
    { label: 'DPI / Depth', value: `${doc.dpi ?? 72} PPI · ${doc.bitDepth ?? 8}-bit`, sensitive: false },
  ];

  const exif = doc.exif;
  if (exif?.cameraMakeModel) {
    items.push({ label: 'Camera', value: exif.cameraMakeModel, sensitive: true });
  }
  if (exif?.lens) {
    items.push({ label: 'Lens', value: exif.lens, sensitive: false });
  }
  const exposure = [exif?.focalLength, exif?.aperture, exif?.shutterSpeed, exif?.iso]
    .filter(Boolean)
    .join(' ');
  if (exposure) {
    items.push({ label: 'Exposure', value: exposure, sensitive: false });
  }
  if (exif?.captureDate) {
    items.push({ label: 'Captured', value: exif.captureDate, sensitive: true });
  }
  if (exif?.location) {
    items.push({ label: 'Location / GPS', value: exif.location, sensitive: true });
  }

  const sensitiveCount = items.filter((i) => i.sensitive).length;
  const riskLevel: MetadataAuditReport['riskLevel'] =
    exif?.location ? 'sensitive' : sensitiveCount > 0 ? 'info' : 'clean';

  const summaryText = items
    .map((i) => `${i.label}: ${i.value}${i.sensitive ? ' [sensitive]' : ''}`)
    .join('\n');

  return {
    riskLevel,
    sensitiveCount,
    items,
    summaryText,
  };
}
