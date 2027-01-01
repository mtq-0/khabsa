/**
 * Strict WebP check for uploads. The browser decodes the picture and re-encodes it with a canvas
 * (src/client/lib/imageUpload.ts), which drops EXIF/GPS and anything hidden in the original file. The server cannot
 * decode images on Cloudflare Workers (no native modules), so it accepts exactly that output and nothing else:
 *  - a well-formed RIFF/WEBP container whose declared size matches the upload,
 *  - one still image (VP8 lossy or VP8L lossless, with optional ALPH in the extended format),
 *  - no metadata chunks (EXIF, XMP), no animation, no unknown chunks; a colour profile (ICCP) up to 8 KB is kept,
 *    because Chrome's canvas always writes its sRGB profile (456 bytes) and it says nothing about the person,
 *  - dimensions inside the limits of the upload slot.
 * Files are then served as image/webp with nosniff and a `default-src 'none'` policy.
 */
export interface WebpInfo {
  width: number;
  height: number;
  lossless: boolean;
  alpha: boolean;
}

export class WebpError extends Error {}

const ALLOWED = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ICCP']);
const MAX_ICC = 8 * 1024;

export function inspectWebp(buf: Uint8Array, limits: { maxWidth: number; maxHeight: number; maxBytes: number }): WebpInfo {
  if (buf.length > limits.maxBytes) throw new WebpError('too large');
  if (buf.length < 30) throw new WebpError('too small');
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const tag = (o: number) => String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WEBP') throw new WebpError('not a webp file');
  if (dv.getUint32(4, true) + 8 !== buf.length) throw new WebpError('size mismatch');

  let off = 12;
  let info: WebpInfo | null = null;
  let extended: { width: number; height: number; alpha: boolean } | null = null;
  let frames = 0;
  let index = 0;
  while (off < buf.length) {
    if (off + 8 > buf.length) throw new WebpError('truncated chunk header');
    const name = tag(off);
    const size = dv.getUint32(off + 4, true);
    const body = off + 8;
    const end = body + size + (size & 1);
    if (body + size > buf.length || end > buf.length) throw new WebpError('truncated chunk');
    if (!ALLOWED.has(name)) throw new WebpError(`chunk ${name.trim() || '?'} not allowed`);
    if (name === 'VP8X') {
      if (index !== 0 || size < 10) throw new WebpError('bad VP8X');
      const flags = buf[body];
      // flags: ICC 0x20, alpha 0x10, EXIF 0x08, XMP 0x04, animation 0x02
      if (flags & 0x0e) throw new WebpError('metadata or animation');
      extended = { alpha: !!(flags & 0x10), width: 1 + readU24(buf, body + 4), height: 1 + readU24(buf, body + 7) };
    } else if (name === 'ICCP') {
      if (!extended || index !== 1 || size > MAX_ICC) throw new WebpError('bad colour profile');
    } else if (name === 'ALPH') {
      if (!extended) throw new WebpError('ALPH outside VP8X');
    } else if (name === 'VP8 ') {
      // frame tag (3 bytes), start code 9d 01 2a, then 14-bit width / height
      if (size < 10 || buf[body + 3] !== 0x9d || buf[body + 4] !== 0x01 || buf[body + 5] !== 0x2a) throw new WebpError('bad VP8');
      if (buf[body] & 1) throw new WebpError('VP8 frame is not a key frame');
      info = { width: dv.getUint16(body + 6, true) & 0x3fff, height: dv.getUint16(body + 8, true) & 0x3fff, lossless: false, alpha: false };
      frames++;
    } else if (name === 'VP8L') {
      if (size < 5 || buf[body] !== 0x2f) throw new WebpError('bad VP8L');
      const bits = dv.getUint32(body + 1, true);
      if (bits >>> 29 !== 0) throw new WebpError('bad VP8L version');
      info = { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff), lossless: true, alpha: !!((bits >>> 28) & 1) };
      frames++;
    }
    off = end;
    index++;
  }
  if (frames !== 1 || !info) throw new WebpError('expected exactly one image');
  if (extended) {
    if (extended.width !== info.width || extended.height !== info.height) throw new WebpError('canvas and image sizes differ');
    info.alpha = info.alpha || extended.alpha;
  }
  if (info.width < 1 || info.height < 1 || info.width > limits.maxWidth || info.height > limits.maxHeight) throw new WebpError('dimensions out of range');
  return info;
}

function readU24(b: Uint8Array, o: number) {
  return b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
}

export const AVATAR_LIMITS = { maxWidth: 512, maxHeight: 512, maxBytes: 512 * 1024 };
export const GAME_IMAGE_LIMITS = { maxWidth: 1600, maxHeight: 1600, maxBytes: 3 * 1024 * 1024 };

/**
 * Safari cannot encode WebP from a canvas, so its uploads arrive as the canvas's baseline JPEG. Same idea: only the
 * segments a canvas writes (JFIF APP0, an ICC colour profile up to 8 KB in APP2, quantisation/huffman tables, one
 * baseline or progressive frame, scans), no APP1 (EXIF/XMP) or other application/comment segments, nothing after the end.
 */
export function inspectJpeg(buf: Uint8Array, limits: { maxWidth: number; maxHeight: number; maxBytes: number }): WebpInfo {
  if (buf.length > limits.maxBytes) throw new WebpError('too large');
  if (buf.length < 100 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new WebpError('not a jpeg file');
  if (buf[buf.length - 2] !== 0xff || buf[buf.length - 1] !== 0xd9) throw new WebpError('data after the end of the image');
  let off = 2;
  let size: { width: number; height: number } | null = null;
  let frames = 0;
  let icc = 0;
  while (off + 4 <= buf.length) {
    if (buf[off] !== 0xff) throw new WebpError('bad marker');
    const m = buf[off + 1];
    if (m === 0xff) {
      off++; // fill byte
      continue;
    }
    const len = (buf[off + 2] << 8) | buf[off + 3];
    if (len < 2 || off + 2 + len > buf.length) throw new WebpError('truncated segment');
    const seg = off + 4;
    if (m === 0xc0 || m === 0xc1 || m === 0xc2) {
      if (len < 8) throw new WebpError('bad frame header');
      size = { height: (buf[seg + 1] << 8) | buf[seg + 2], width: (buf[seg + 3] << 8) | buf[seg + 4] };
      frames++;
    } else if (m === 0xda) {
      // start of scan: the rest is entropy-coded data (and, for progressive images, more scans)
      if (!size) throw new WebpError('scan before frame');
      break;
    } else if (m === 0xe0) {
      if (len < 7 || String.fromCharCode(buf[seg], buf[seg + 1], buf[seg + 2], buf[seg + 3]) !== 'JFIF') throw new WebpError('APP0 is not JFIF');
    } else if (m === 0xe2) {
      icc += len;
      if (icc > MAX_ICC || String.fromCharCode(...buf.subarray(seg, seg + 11)) !== 'ICC_PROFILE') throw new WebpError('APP2 is not a small colour profile');
    } else if (m !== 0xdb && m !== 0xc4 && m !== 0xdd) {
      // APP1..APP15 (EXIF, XMP, ICC...), comments and anything unusual
      throw new WebpError(`segment ff${m.toString(16)} not allowed`);
    }
    off += 2 + len;
  }
  if (frames !== 1 || !size) throw new WebpError('expected exactly one image');
  if (size.width < 1 || size.height < 1 || size.width > limits.maxWidth || size.height > limits.maxHeight) throw new WebpError('dimensions out of range');
  return { ...size, lossless: false, alpha: false };
}

export interface CheckedImage extends WebpInfo {
  mime: 'image/webp' | 'image/jpeg';
  ext: 'webp' | 'jpg';
}

/** a re-encoded upload from the browser: WebP (Chrome, Firefox, Android) or JPEG (Safari) */
export function inspectUpload(buf: Uint8Array, limits: { maxWidth: number; maxHeight: number; maxBytes: number }): CheckedImage {
  if (buf[0] === 0x52 && buf[1] === 0x49) return { ...inspectWebp(buf, limits), mime: 'image/webp', ext: 'webp' };
  if (buf[0] === 0xff && buf[1] === 0xd8) return { ...inspectJpeg(buf, limits), mime: 'image/jpeg', ext: 'jpg' };
  throw new WebpError('only WebP or JPEG from the upload helper');
}
