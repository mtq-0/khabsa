/**
 * The sound of a quick-chat emote. NO spoken words: the phrase is never said out loud, it stays written on screen.
 * Each of the ten lines has its own short non-verbal sound effect, synthesised with the Web Audio API (no files to
 * download, nothing to license), matching its reaction: a bouncy giggle for the laugh, a gasp and a sting for the shock,
 * applause for the clap, a fanfare for the king...
 *
 * - Its own switch and its own volume (`quickChatVoice`, `quickChatVolume`), separate from the other sound effects.
 * - Never plays before the browser allows audio (nothing is queued to blast out at the first tap), never more than
 *   MAX_VOICES emotes at once (the oldest fades out), and never twice for the same message (socket + P2P copies,
 *   history replayed after a reconnect).
 */
import { QUIP_IDS, type QuipId } from '../../shared/quips.ts';
import { audioContext } from './sound.ts';

const MAX_VOICES = 3;
const FADE_S = 0.06;
/** the same player cannot send the same line twice inside this window (the server cooldown is longer), so a second copy is a duplicate */
const DUPLICATE_MS = 3000;
/** a message older than this is history (a replay after joining or reconnecting), not a reaction */
export const FRESH_MS = 4500;

export interface QuipAudioLogEntry {
  id: QuipId;
  /** which synthesised effect played (the same name as the line's reaction) */
  sound: string;
  gain: number;
  source: 'local' | 'remote';
  at: number;
}

let enabled = true;
let volume = 0.8;
let out: GainNode | null = null;
let outCtx: AudioContext | null = null;
const voices: GainNode[] = [];
const SEEN_KEY = 'khabsa.quipSeen';
/** ids of messages already handled; kept for the tab's life so a page reload that replays the chat history stays quiet */
const seenIds = new Set<string>(
  (() => {
    try {
      return JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? '[]') as string[];
    } catch {
      return [];
    }
  })(),
);
const lastByKey = new Map<string, number>();

export function configureQuickChatAudio(s: { enabled?: boolean; volume?: number }) {
  if (s.enabled !== undefined) enabled = s.enabled;
  if (s.volume !== undefined) volume = Math.min(1, Math.max(0, s.volume));
  if (out && outCtx) out.gain.setTargetAtTime(volume, outCtx.currentTime, 0.02);
}
export const quickChatAudioState = () => ({ enabled, volume });

/** nothing to download any more (the sounds are synthesised); kept so callers need no change */
export function preloadQuickChatAudio(): void {}

function log(e: QuipAudioLogEntry) {
  const w = window as unknown as { __khabsaQuipAudio?: QuipAudioLogEntry[] };
  const l = (w.__khabsaQuipAudio ??= []);
  l.push(e);
  if (l.length > 200) l.shift();
}

function output(ctx: AudioContext): GainNode {
  if (!out || outCtx !== ctx) {
    out = ctx.createGain();
    out.gain.value = volume;
    out.connect(ctx.destination);
    outCtx = ctx;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the synthesiser
type Osc = OscillatorType;
interface Tone {
  /** start (s) */
  t: number;
  /** length (s) */
  d: number;
  f: number;
  /** glide to this frequency */
  to?: number;
  type?: Osc;
  v?: number;
  /** vibrato depth (Hz) and speed */
  vib?: [number, number];
}
interface Noise {
  t: number;
  d: number;
  v?: number;
  /** band-pass centre and Q */
  bp?: [number, number];
  /** glide the band-pass centre to */
  to?: number;
}

let noiseBuf: AudioBuffer | null = null;
function noise(ctx: AudioContext): AudioBuffer {
  if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let seed = 7;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 16807) % 2147483647;
      d[i] = (seed / 2147483647) * 2 - 1;
    }
  }
  return noiseBuf;
}

function envelope(g: GainNode, at: number, d: number, v: number) {
  const a = Math.min(0.02, d / 4);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(v, at + a);
  g.gain.exponentialRampToValueAtTime(0.0001, at + d);
}

function render(ctx: AudioContext, bus: GainNode, tones: Tone[], noises: Noise[] = []): number {
  const t0 = ctx.currentTime + 0.01;
  let end = 0;
  for (const n of tones) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = n.type ?? 'triangle';
    o.frequency.setValueAtTime(n.f, t0 + n.t);
    if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, t0 + n.t + n.d);
    if (n.vib) {
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = n.vib[1];
      lg.gain.value = n.vib[0];
      lfo.connect(lg).connect(o.frequency);
      lfo.start(t0 + n.t);
      lfo.stop(t0 + n.t + n.d + 0.05);
    }
    envelope(g, t0 + n.t, n.d, n.v ?? 0.35);
    o.connect(g).connect(bus);
    o.start(t0 + n.t);
    o.stop(t0 + n.t + n.d + 0.05);
    end = Math.max(end, n.t + n.d);
  }
  for (const n of noises) {
    const src = ctx.createBufferSource();
    src.buffer = noise(ctx);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(n.bp?.[0] ?? 1500, t0 + n.t);
    if (n.to) f.frequency.exponentialRampToValueAtTime(n.to, t0 + n.t + n.d);
    f.Q.value = n.bp?.[1] ?? 1;
    const g = ctx.createGain();
    envelope(g, t0 + n.t, n.d, n.v ?? 0.4);
    src.connect(f).connect(g).connect(bus);
    src.start(t0 + n.t, Math.random() * 0.5);
    src.stop(t0 + n.t + n.d + 0.05);
    end = Math.max(end, n.t + n.d);
  }
  return end;
}

/** a burst of hand claps: short band-passed noise hits with a little random timing (it sounds like a few people) */
const claps = (from: number, count: number, gap: number, v = 0.55): Noise[] =>
  Array.from({ length: count }, (_, i) => ({ t: from + i * gap + (i % 3) * 0.013, d: 0.07, v: v * (0.8 + ((i * 37) % 10) / 50), bp: [1200 + ((i * 53) % 5) * 180, 1.4] as [number, number] }));

/**
 * One effect per line, matched to its reaction (see QUICK_CHAT in shared/quips.ts). Returns the sound's name and
 * its tones / noises. Nothing in here is speech.
 */
const SOUNDS: Record<QuipId, { name: string; tones: Tone[]; noises?: Noise[] }> = {
  // deny: two quick "nuh-uh" buzzes falling down, a nervous wobble
  not_me: {
    name: 'deny',
    tones: [
      { t: 0, d: 0.13, f: 520, to: 390, type: 'square', v: 0.16 },
      { t: 0.17, d: 0.2, f: 440, to: 300, type: 'square', v: 0.16 },
      { t: 0.42, d: 0.3, f: 330, to: 310, type: 'triangle', v: 0.22, vib: [18, 14] },
    ],
  },
  // confused: a slide-whistle question going up and wobbling, a "boing?"
  what_chaos: {
    name: 'confused',
    tones: [
      { t: 0, d: 0.35, f: 300, to: 620, type: 'sine', v: 0.32, vib: [10, 9] },
      { t: 0.42, d: 0.22, f: 480, to: 700, type: 'triangle', v: 0.26 },
    ],
  },
  // facepalm: a slap, then a long "womp womp" sliding down
  ya_zalameh: {
    name: 'facepalm',
    tones: [
      { t: 0.1, d: 0.32, f: 294, to: 262, type: 'sawtooth', v: 0.12 },
      { t: 0.46, d: 0.55, f: 262, to: 196, type: 'sawtooth', v: 0.12, vib: [6, 6] },
    ],
    noises: [{ t: 0, d: 0.09, v: 0.7, bp: [900, 0.8] }],
  },
  // sneaky: tiptoeing pizzicato, low-high-low, with a sly wink "ting"
  nice_cheat: {
    name: 'sneaky',
    tones: [
      { t: 0, d: 0.09, f: 196, type: 'triangle', v: 0.32 },
      { t: 0.14, d: 0.09, f: 247, type: 'triangle', v: 0.3 },
      { t: 0.28, d: 0.09, f: 196, type: 'triangle', v: 0.3 },
      { t: 0.42, d: 0.09, f: 294, type: 'triangle', v: 0.32 },
      { t: 0.6, d: 0.35, f: 2093, type: 'sine', v: 0.16 },
    ],
  },
  // surprised: a sharp intake "hhh" (noise rising), then a dramatic three-note sting
  scandal: {
    name: 'surprised',
    tones: [
      { t: 0.2, d: 0.16, f: 392, type: 'sawtooth', v: 0.14 },
      { t: 0.36, d: 0.16, f: 370, type: 'sawtooth', v: 0.14 },
      { t: 0.52, d: 0.5, f: 311, type: 'sawtooth', v: 0.16, vib: [8, 7] },
    ],
    noises: [{ t: 0, d: 0.2, v: 0.35, bp: [1800, 0.7], to: 4200 }],
  },
  // greet: a relaxed two-note chime and a soft shimmer
  chill: {
    name: 'greet',
    tones: [
      { t: 0, d: 0.35, f: 784, type: 'sine', v: 0.24 },
      { t: 0.18, d: 0.5, f: 1047, type: 'sine', v: 0.22 },
      { t: 0.2, d: 0.6, f: 1568, type: 'sine', v: 0.06 },
    ],
  },
  // clap: applause that swells and dies away, with a bright "ding" of approval
  respect: {
    name: 'clap',
    tones: [{ t: 0, d: 0.5, f: 1319, type: 'sine', v: 0.14 }],
    noises: claps(0.02, 14, 0.075, 0.5),
  },
  // cry: a whiny falling "waah" wobble, twice
  dont_believe: {
    name: 'cry',
    tones: [
      { t: 0, d: 0.4, f: 660, to: 440, type: 'triangle', v: 0.26, vib: [22, 8] },
      { t: 0.45, d: 0.55, f: 620, to: 370, type: 'triangle', v: 0.26, vib: [26, 7] },
    ],
  },
  // laugh: a bouncy giggle, quick notes bubbling down and back up (a "ha-ha" in tones, no voice)
  gotcha: {
    name: 'laugh',
    tones: [523, 659, 587, 740, 659, 880, 784, 988].map((f, i) => ({ t: i * 0.085, d: 0.075, f, to: f * 0.85, type: 'square' as Osc, v: 0.13 })),
  },
  // victory: a fanfare (three pick-ups and a long chord)
  king: {
    name: 'victory',
    tones: [
      { t: 0, d: 0.1, f: 523, type: 'sawtooth', v: 0.14 },
      { t: 0.12, d: 0.1, f: 523, type: 'sawtooth', v: 0.14 },
      { t: 0.24, d: 0.1, f: 523, type: 'sawtooth', v: 0.14 },
      { t: 0.38, d: 0.55, f: 784, type: 'sawtooth', v: 0.15 },
      { t: 0.38, d: 0.55, f: 988, type: 'triangle', v: 0.14 },
      { t: 0.38, d: 0.55, f: 1175, type: 'triangle', v: 0.1 },
    ],
  },
};

/** the effect's name for a line (tests, the character check page) */
export const quipSoundName = (id: QuipId) => SOUNDS[id].name;
export const QUIP_SOUND_NAMES: readonly string[] = QUIP_IDS.map((id) => SOUNDS[id].name);

/** true when this message (or the same line from the same player a moment ago) was already played; remembers it otherwise */
export function isDuplicateQuip(messageId: string | null, key: string, now = Date.now()): boolean {
  if (messageId) {
    if (seenIds.has(messageId)) return true;
    seenIds.add(messageId);
    if (seenIds.size > 200) seenIds.delete(seenIds.values().next().value as string);
    try {
      sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seenIds].slice(-50)));
    } catch {
      /* private mode */
    }
  }
  const last = lastByKey.get(key);
  lastByKey.set(key, now);
  if (lastByKey.size > 100) lastByKey.delete(lastByKey.keys().next().value as string);
  return last !== undefined && now - last < DUPLICATE_MS;
}

/** Plays the emote sound of a line. Resolves to true when sound was started (false: switched off, or blocked by the browser). */
export async function playQuickChatAudio(id: QuipId, source: 'local' | 'remote'): Promise<boolean> {
  if (!enabled || volume <= 0) return false;
  const ctx = audioContext();
  if (!ctx) return false;
  // respect autoplay: audio that is not allowed yet is dropped, never queued to blast out at the first tap
  if (ctx.state !== 'running') return false;
  const s = SOUNDS[id];
  if (!s) return false;
  while (voices.length >= MAX_VOICES) {
    const old = voices.shift()!;
    old.gain.setTargetAtTime(0, ctx.currentTime, FADE_S / 3);
    setTimeout(() => old.disconnect(), 300);
  }
  const bus = ctx.createGain();
  bus.connect(output(ctx));
  voices.push(bus);
  const len = render(ctx, bus, s.tones, s.noises);
  setTimeout(
    () => {
      const i = voices.indexOf(bus);
      if (i >= 0) voices.splice(i, 1);
      bus.disconnect();
    },
    (len + 0.3) * 1000,
  );
  log({ id, sound: s.name, gain: volume, source, at: Date.now() });
  return true;
}
