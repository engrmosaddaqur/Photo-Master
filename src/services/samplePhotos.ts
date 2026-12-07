import { ExifMetadata } from '../types/editor';
import { extractExifFromJpegBytes } from './exif';

export interface SamplePhotoAsset {
  id: string;
  name: string;
  category: 'Portrait' | 'Landscape' | 'Product' | 'Food' | 'Street' | 'Brand';
  url: string;
  width: number;
  height: number;
  recommendedWorkflow: 'portrait' | 'landscape' | 'product' | 'social';
  exif?: ExifMetadata;
}

export const BRAND_EMBLEM_URL = '/src/assets/images/photo_master_emblem_1796617115499.jpg';

export const SAMPLE_PHOTOS: SamplePhotoAsset[] = [
  {
    id: 'sample-portrait',
    name: 'North Window Portrait.jpg',
    category: 'Portrait',
    url: '/src/assets/images/sample_portrait_studio_1796617113378.jpg',
    width: 960,
    height: 1280,
    recommendedWorkflow: 'portrait',
    exif: {
      captureDate: '2026-11-18 10:24',
      location: 'Oslo Daylight Studio',
      cameraMakeModel: 'Sony A7R V',
      lens: 'FE 85mm f/1.4 GM',
      focalLength: '85mm',
      aperture: 'f/1.8',
      shutterSpeed: '1/320s',
      iso: 'ISO 160',
    },
  },
  {
    id: 'sample-landscape',
    name: 'Alpine Golden Lake.jpg',
    category: 'Landscape',
    url: '/src/assets/images/sample_landscape_mountain_1796617113466.jpg',
    width: 1408,
    height: 792,
    recommendedWorkflow: 'landscape',
    exif: {
      captureDate: '2026-10-29 17:42',
      location: 'Zermatt Alpine Basin, Switzerland',
      cameraMakeModel: 'Canon EOS R5',
      lens: 'RF 24-70mm f/2.8L',
      focalLength: '28mm',
      aperture: 'f/8.0',
      shutterSpeed: '1/125s',
      iso: 'ISO 100',
    },
  },
  {
    id: 'sample-product',
    name: 'Chronograph Basalt.jpg',
    category: 'Product',
    url: '/src/assets/images/sample_product_watch_1796617114881.jpg',
    width: 1024,
    height: 1024,
    recommendedWorkflow: 'product',
    exif: {
      captureDate: '2026-12-01 14:15',
      location: 'Geneva Product Stage',
      cameraMakeModel: 'Fujifilm GFX 100S',
      lens: 'GF 120mm f/4 Macro',
      focalLength: '120mm',
      aperture: 'f/5.6',
      shutterSpeed: '1/160s',
      iso: 'ISO 100',
    },
  },
  {
    id: 'sample-food',
    name: 'Morning Espresso.jpg',
    category: 'Food',
    url: '/src/assets/images/sample_food_espresso_1796617114043.jpg',
    width: 1280,
    height: 960,
    recommendedWorkflow: 'social',
    exif: {
      captureDate: '2026-11-24 08:50',
      location: 'Milan Roastery Cafe',
      cameraMakeModel: 'Leica Q3',
      lens: 'Summilux 28mm f/1.7',
      focalLength: '28mm',
      aperture: 'f/2.2',
      shutterSpeed: '1/200s',
      iso: 'ISO 200',
    },
  },
  {
    id: 'sample-street',
    name: 'Evening Rain Avenue.jpg',
    category: 'Street',
    url: '/src/assets/images/sample_street_rain_1796617116168.jpg',
    width: 1408,
    height: 792,
    recommendedWorkflow: 'landscape',
    exif: {
      captureDate: '2026-11-12 20:18',
      location: 'Shinjuku, Tokyo',
      cameraMakeModel: 'Nikon Z8',
      lens: 'NIKKOR Z 35mm f/1.8 S',
      focalLength: '35mm',
      aperture: 'f/2.0',
      shutterSpeed: '1/100s',
      iso: 'ISO 800',
    },
  },
];

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export async function urlToDataUrl(url: string, maxDim = 2048): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(url);
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  if (Math.max(w, h) > maxDim) {
    const scale = maxDim / Math.max(w, h);
    w = Math.round(w * scale);
    h = Math.round(h * scale);
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0, w, h);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: w,
    height: h,
  };
}

export async function fileToDataUrl(
  file: File,
  maxDim = 2400
): Promise<{ dataUrl: string; width: number; height: number; name: string; exif?: ExifMetadata }> {
  if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
    const text = await file.text();
    const blob = new Blob([text], { type: 'image/svg+xml' });
    const objUrl = URL.createObjectURL(blob);
    try {
      const res = await urlToDataUrl(objUrl, maxDim);
      return { ...res, name: file.name };
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }

  let exif: ExifMetadata | undefined;
  try {
    const ab = await file.arrayBuffer();
    exif = extractExifFromJpegBytes(new Uint8Array(ab));
  } catch {
    // Non-JPEG or unreadable bytes; continue cleanly
  }

  const reader = new FileReader();
  const rawUrl: string = await new Promise((resolve, reject) => {
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

  const res = await urlToDataUrl(rawUrl, maxDim);
  return { ...res, name: file.name, exif };
}

