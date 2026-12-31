/** The maths of lip-sync, kept free of React and Web Audio so it can be tested on its own. */

/** the four mouth states by loudness: closed, slightly open, half open, fully open */
export const SLIGHT = 0.06;
export const HALF = 0.16;
export const OPEN = 0.42;
export type Mouth = 'closed' | 'slight' | 'half' | 'open';
export const mouthFor = (level: number): Mouth => (level >= OPEN ? 'open' : level >= HALF ? 'half' : level >= SLIGHT ? 'slight' : 'closed');

/** RMS of a time-domain byte buffer (0..255 centred on 128), 0..1 */
export function rmsOf(buf: ArrayLike<number>): number {
  if (!buf.length) return 0;
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = (buf[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / buf.length);
}

/** speech RMS to a 0..1 level: below the noise floor is silence, about 0.2 RMS is a loud voice */
export const levelFromRms = (rms: number): number => Math.max(0, Math.min(1, (rms - 0.015) / 0.2));

/** fast attack, slower release, and tiny tails snap to 0: the mouth follows syllables without flickering */
export function smoothLevel(prev: number, raw: number): number {
  const next = raw > prev ? prev + (raw - prev) * 0.65 : prev + (raw - prev) * 0.22;
  return next < 0.02 ? 0 : next;
}

/**
 * What the mouth should follow: our own microphone is gated by the mute button (the track keeps running while muted),
 * and nothing is heard when there is no stream (not in voice, disconnected, microphone denied).
 */
export function effectiveLevel(opts: { raw: number; isMe: boolean; muted: boolean; hasStream: boolean }): number {
  if (!opts.hasStream) return 0;
  if (opts.isMe && opts.muted) return 0;
  return Math.max(0, Math.min(1, opts.raw));
}
