/**
 * Pictures are decoded and re-encoded here, in the browser, before they are uploaded: the canvas output carries no
 * EXIF/GPS or anything else hidden in the original file, and it is small. The server (Node or Cloudflare Workers, where
 * native image libraries cannot run) accepts only this output: src/server/security/imageCheck.ts.
 * WebP where the browser can encode it (Chrome, Edge, Firefox, Android), JPEG otherwise (Safari).
 */
export const MAX_SOURCE_BYTES = 15 * 1024 * 1024;

export class ImagePrepError extends Error {}

type Fit = { kind: 'cover'; size: number } | { kind: 'inside'; max: number };

async function decode(file: Blob): Promise<{ img: CanvasImageSource; width: number; height: number; close(): void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      // honours the EXIF orientation of phone photos
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { img: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      /* fall back to an <img> element */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const el = new Image();
    el.decoding = 'async';
    el.src = url;
    await el.decode();
    return { img: el, width: el.naturalWidth, height: el.naturalHeight, close: () => {} };
  } catch {
    throw new ImagePrepError('الملف مش صورة صالحة.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function prepareImage(file: Blob, fit: Fit, quality = 0.82): Promise<Blob> {
  if (file.size > MAX_SOURCE_BYTES) throw new ImagePrepError('الصورة أكبر من 15 ميغا.');
  const src = await decode(file);
  try {
    if (!src.width || !src.height) throw new ImagePrepError('الملف مش صورة صالحة.');
    let sx = 0;
    let sy = 0;
    let sw = src.width;
    let sh = src.height;
    let w: number;
    let h: number;
    if (fit.kind === 'cover') {
      // centre square crop
      const side = Math.min(sw, sh);
      sx = (sw - side) / 2;
      sy = (sh - side) / 2;
      sw = sh = side;
      w = h = Math.min(fit.size, side);
    } else {
      const scale = Math.min(1, fit.max / Math.max(sw, sh));
      w = Math.max(1, Math.round(sw * scale));
      h = Math.max(1, Math.round(sh * scale));
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d');
    if (!g) throw new ImagePrepError('المتصفح ما قدر يجهّز الصورة.');
    g.imageSmoothingQuality = 'high';
    g.drawImage(src.img, sx, sy, sw, sh, 0, 0, w, h);
    const webp = await toBlob(canvas, 'image/webp', quality);
    if (webp && webp.type === 'image/webp') return webp;
    // no WebP encoder (Safari): JPEG has no transparency, so paint the picture on the app's night background
    g.globalCompositeOperation = 'destination-over';
    g.fillStyle = '#0d0a1a';
    g.fillRect(0, 0, w, h);
    const jpeg = await toBlob(canvas, 'image/jpeg', Math.min(0.9, quality + 0.05));
    if (!jpeg) throw new ImagePrepError('المتصفح ما قدر يجهّز الصورة.');
    return jpeg;
  } finally {
    src.close();
  }
}

export const prepareAvatar = (file: Blob) => prepareImage(file, { kind: 'cover', size: 256 }, 0.82);
export const prepareGameImage = (file: Blob) => prepareImage(file, { kind: 'inside', max: 1024 }, 0.8);

/** the multipart body for the upload endpoints */
export function imageForm(blob: Blob): FormData {
  const fd = new FormData();
  fd.append('file', blob, blob.type === 'image/webp' ? 'image.webp' : 'image.jpg');
  return fd;
}
