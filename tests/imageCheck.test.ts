import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { AVATAR_LIMITS, GAME_IMAGE_LIMITS, inspectUpload } from '../src/server/security/imageCheck.ts';

const L = GAME_IMAGE_LIMITS;
const solid = (w: number, h: number, alpha = false) => sharp({ create: { width: w, height: h, channels: alpha ? 4 : 3, background: alpha ? { r: 255, g: 45, b: 114, alpha: 0.5 } : '#ff2d72' } });

describe('upload check (what the browser canvas produces, nothing else)', () => {
  it('accepts still WebP: lossy, lossless and with transparency, and reports the size', async () => {
    const lossy = inspectUpload(await solid(300, 200).webp({ quality: 80 }).toBuffer(), L);
    expect(lossy).toMatchObject({ mime: 'image/webp', ext: 'webp', width: 300, height: 200, lossless: false });
    expect(inspectUpload(await solid(64, 80).webp({ lossless: true }).toBuffer(), L)).toMatchObject({ width: 64, height: 80, lossless: true });
    expect(inspectUpload(await solid(120, 90, true).webp({ quality: 70 }).toBuffer(), L)).toMatchObject({ width: 120, height: 90, alpha: true });
  });

  it('accepts a plain baseline or progressive JPEG (Safari)', async () => {
    expect(inspectUpload(await solid(256, 256).jpeg({ quality: 85 }).toBuffer(), AVATAR_LIMITS)).toMatchObject({ mime: 'image/jpeg', ext: 'jpg', width: 256, height: 256 });
    expect(inspectUpload(await solid(200, 100).jpeg({ progressive: true }).toBuffer(), L)).toMatchObject({ width: 200, height: 100 });
  });

  it('rejects metadata (EXIF, ICC), animation, other formats, oversize pictures and tampering', async () => {
    const exif = { IFD0: { Copyright: 'x', ImageDescription: 'GPS somewhere' } };
    await expect(async () => inspectUpload(await solid(50, 50).webp().withExif(exif).toBuffer(), L)).rejects.toThrow();
    await expect(async () => inspectUpload(await solid(50, 50).jpeg().withExif(exif).toBuffer(), L)).rejects.toThrow();
    // a colour profile is fine (Chrome's canvas always writes sRGB), in WebP and in JPEG
    expect(inspectUpload(await solid(50, 50).webp().withIccProfile('p3').toBuffer(), L).width).toBe(50);
    expect(inspectUpload(await solid(50, 50).jpeg().withIccProfile('p3').toBuffer(), L).width).toBe(50);
    // animated / metadata containers built by hand around a real VP8 frame
    const vp8 = chunksOf(await solid(20, 20).webp().toBuffer()).find((c) => c.name === 'VP8 ')!;
    const vp8x = (flags: number) => chunk('VP8X', Buffer.from([flags, 0, 0, 0, 19, 0, 0, 19, 0, 0]));
    expect(inspectUpload(riff([vp8x(0), vp8.raw]), L).width).toBe(20); // the extended header alone is fine
    expect(() => inspectUpload(riff([vp8x(0x02), chunk('ANIM', Buffer.alloc(6)), chunk('ANMF', Buffer.concat([Buffer.alloc(16), vp8.raw]))]), L)).toThrow();
    expect(() => inspectUpload(riff([vp8x(0), vp8.raw, vp8.raw]), L)).toThrow(); // two frames
    expect(() => inspectUpload(riff([vp8x(0x08), vp8.raw, chunk('EXIF', Buffer.from('GPS'))]), L)).toThrow();
    expect(() => inspectUpload(riff([vp8.raw, chunk('XMP ', Buffer.from('<x/>'))]), L)).toThrow();
    expect(() => inspectUpload(riff([vp8x(0x20), chunk('ICCP', Buffer.alloc(9000)), vp8.raw]), L)).toThrow(); // a big "profile" could hide anything
    expect(() => inspectUpload(new Uint8Array(Buffer.from('<script>alert(1)</script>'.padEnd(200))), L)).toThrow();
    await expect(async () => inspectUpload(await solid(50, 50).png().toBuffer(), L)).rejects.toThrow();
    await expect(async () => inspectUpload(await solid(50, 50).gif().toBuffer(), L)).rejects.toThrow();
    await expect(async () => inspectUpload(await solid(600, 600).webp().toBuffer(), AVATAR_LIMITS)).rejects.toThrow();
    const ok = await solid(100, 100).webp().toBuffer();
    expect(() => inspectUpload(Buffer.concat([ok, Buffer.from('<html>')]), L)).toThrow(); // RIFF size no longer matches
    expect(() => inspectUpload(ok.subarray(0, ok.length - 10), L)).toThrow();
    const jpg = await solid(100, 100).jpeg().toBuffer();
    expect(() => inspectUpload(Buffer.concat([jpg, Buffer.from('PK\x03\x04zip')]), L)).toThrow(); // polyglot tail
    expect(() => inspectUpload(new Uint8Array(L.maxBytes + 1), L)).toThrow();
  });
});

function chunk(name: string, body: Buffer): Buffer {
  const h = Buffer.alloc(8);
  h.write(name, 0, 'latin1');
  h.writeUInt32LE(body.length, 4);
  return Buffer.concat([h, body, body.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0)]);
}
function riff(chunks: Buffer[]): Buffer {
  const body = Buffer.concat([Buffer.from('WEBP'), ...chunks]);
  const h = Buffer.alloc(8);
  h.write('RIFF', 0, 'latin1');
  h.writeUInt32LE(body.length, 4);
  return Buffer.concat([h, body]);
}
function chunksOf(b: Buffer) {
  const out: { name: string; raw: Buffer }[] = [];
  for (let o = 12; o < b.length; ) {
    const size = b.readUInt32LE(o + 4);
    const end = o + 8 + size + (size & 1);
    out.push({ name: b.toString('latin1', o, o + 4), raw: b.subarray(o, end) });
    o = end;
  }
  return out;
}
