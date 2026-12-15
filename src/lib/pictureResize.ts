import { MAX_PICTURE_BASE64_LENGTH } from './stratbook';

/** Largest edge and JPEG quality to try, from best to smallest. */
const ATTEMPTS = [
  { edge: 1600, quality: 0.85 },
  { edge: 1600, quality: 0.7 },
  { edge: 1280, quality: 0.7 },
  { edge: 1024, quality: 0.6 },
] as const;

/** Scales `width`×`height` down so the longer edge is at most `edge`. */
export function fitWithin(
  width: number,
  height: number,
  edge: number
): { width: number; height: number } {
  const scale = Math.min(1, edge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/* v8 ignore start -- canvas and createImageBitmap do not exist in jsdom */
/**
 * Turns an image file into a JPEG data URL small enough to be stored in the
 * database: screenshots are several MB, a lineup picture needs ~200 kB.
 */
export async function fileToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    for (const { edge, quality } of ATTEMPTS) {
      const { width, height } = fitWithin(bitmap.width, bitmap.height, edge);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) break;
      context.drawImage(bitmap, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= MAX_PICTURE_BASE64_LENGTH) {
        return dataUrl;
      }
    }
  } finally {
    bitmap.close();
  }
  throw new Error('Picture is too large');
}
/* v8 ignore stop */
