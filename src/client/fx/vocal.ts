/**
 * Cartoon character vocalizations: laughs, gasps, cheers, grunts, cries, hums... never words.
 *
 * A small formant synthesiser: a buzzing "vocal cord" (sawtooth at the voice's pitch) goes through three band-pass
 * filters tuned to a vowel ("a", "e", "i", "o", "u") and scaled to the size of the character's throat; breath is
 * filtered noise; the voice's rasp is a fast wobble of the loudness (vocal fry), its tremble a slow wobble of the pitch.
 * Every character has its own settings (characters/voices.ts), so the same reaction sounds different for each one:
 * a deep "ho-ho-ho" for the chef, a squeaky "hee-hee-hee" for the kid, a gurgle for the camel, a meow for the cat.
 *
 * `planVocal` is pure (what to say, when, at which pitch: tested in tests/characterVoices.test.ts);
 * `renderVocal` turns a plan into Web Audio nodes on a given output (real time or OfflineAudioContext).
 */
import type { Reaction } from '../../shared/quips.ts';
import type { Quirk, Vowel, VoiceProfile } from '../characters/voices.ts';

/** 'm': a closed-mouth hum; 'kh': a throaty rasp (the Arabic خ); 'h': only breath */
export type Sound = Vowel | 'm' | 'kh' | 'h';

export interface Syllable {
  /** start and length (s) */
  t: number;
  d: number;
  sound: Sound;
  /** glide the mouth shape to another vowel during the syllable (the cat's "mi-a-u") */
  glide?: Vowel[];
  /** pitch at the start / end, as a multiple of the voice's pitch */
  p0: number;
  p1: number;
  gain: number;
  /** a breathy "h" burst before the voice */
  onset?: boolean;
  /** extra rasp / breath for this syllable (0..1, added to the voice's) */
  rasp?: number;
  breath?: number;
  /** a fast warble of pitch and mouth (the zaghrouta), Hz */
  trill?: number;
}

export type Extra = { kind: 'clap' | 'snort' | 'whistle' | 'beep' | 'cough' | 'raspberry' | 'gasp'; t: number; d: number; gain: number };

export interface VocalPlan {
  reaction: Reaction;
  syllables: Syllable[];
  extras: Extra[];
  /** total length (s) */
  length: number;
}

/** a deterministic random per character: the same character always laughs the same way, two characters never alike */
function rng(seed: number) {
  let s = (seed * 2654435761) % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** the quirks that decorate each reaction (who snorts after laughing, who whistles when cheering...) */
const QUIRK_IN: Partial<Record<Quirk, Reaction[]>> = {
  snort: ['laugh', 'sneaky', 'victory'],
  whistle: ['celebrate', 'victory', 'greet', 'clap'],
  beep: ['victory', 'greet', 'confused'],
  cough: ['facepalm', 'confused', 'laugh'],
  tongue: ['sneaky', 'deny', 'laugh'],
  sob: ['cry', 'facepalm', 'deny'],
  squeal: ['surprised', 'celebrate', 'laugh'],
  zaghrouta: ['celebrate', 'victory', 'clap'],
  yawn: ['facepalm', 'greet', 'confused'],
  grunt: ['angry', 'facepalm', 'laugh', 'deny'],
};

export function planVocal(voice: VoiceProfile, reaction: Reaction, characterIndex: number): VocalPlan {
  const r = rng(characterIndex * 97 + reaction.length * 13 + reaction.charCodeAt(0));
  const k = 1 / voice.tempo;
  /** pitch contour: expressive voices move more */
  const P = (x: number) => 1 + (x - 1) * voice.range;
  const quirk = QUIRK_IN[voice.quirk]?.includes(reaction) ? voice.quirk : 'none';
  const cat = voice.quirk === 'meow';
  const camel = voice.quirk === 'grunt';
  const laughVowel: Vowel = voice.laugh.vowel === 'kh' ? 'a' : voice.laugh.vowel;
  const syl: Syllable[] = [];
  const extras: Extra[] = [];
  let t = 0;
  const add = (s: Omit<Syllable, 't'> & { gap?: number }) => {
    const { gap = 0.03, ...rest } = s;
    syl.push({ t, ...rest, d: rest.d * k });
    t += (rest.d + gap) * k;
  };
  const jitter = (x: number, amount = 0.08) => x * (1 - amount + r() * amount * 2);

  switch (reaction) {
    case 'laugh': {
      const beats = voice.laugh.beats;
      for (let i = 0; i < beats; i++) {
        const fall = 1.35 - (0.35 * i) / Math.max(1, beats - 1);
        const up = i % 2 ? 0.06 : 0;
        add({ sound: voice.laugh.vowel === 'kh' ? 'kh' : laughVowel, d: jitter(0.11), p0: P(fall + up), p1: P(fall - 0.08), gain: 0.9 - i * 0.05, onset: true, gap: jitter(0.035) });
      }
      break;
    }
    case 'sneaky': {
      // a snicker: quick, quiet, breathy "heh-heh-heh" through the nose
      const n = 4 + Math.round(r() * 2);
      for (let i = 0; i < n; i++) add({ sound: i % 2 && !cat ? 'm' : 'e', d: jitter(0.07), p0: P(1.12), p1: P(1.05), gain: 0.55, onset: true, breath: 0.35, gap: 0.03 });
      break;
    }
    case 'surprised': {
      extras.push({ kind: 'gasp', t: 0, d: 0.16 * k, gain: 0.7 });
      t = 0.18 * k;
      const top = quirk === 'squeal' ? 2.1 : 1.6;
      add({ sound: r() < 0.5 ? 'o' : 'a', d: 0.34, p0: P(1.2), p1: P(top), gain: 1 });
      break;
    }
    case 'celebrate': {
      if (quirk === 'zaghrouta') {
        add({ sound: 'a', d: 0.18, p0: P(1.4), p1: P(1.7), gain: 0.8 });
        add({ sound: 'i', d: 0.9, p0: P(1.85), p1: P(1.9), gain: 0.9, trill: 9 + r() * 2 });
      } else {
        add({ sound: 'u', d: 0.22, p0: P(1.0), p1: P(1.35), gain: 0.9, onset: true, gap: 0.06 });
        add({ sound: 'u', d: 0.38, p0: P(1.25), p1: P(1.8), gain: 1 });
      }
      break;
    }
    case 'victory': {
      add({ sound: 'a', d: 0.5, p0: P(1.0), p1: P(1.5), gain: 1, onset: true, gap: 0.08 });
      if (quirk === 'zaghrouta') add({ sound: 'i', d: 0.6, p0: P(1.8), p1: P(1.9), gain: 0.85, trill: 10 });
      else for (let i = 0; i < 2; i++) add({ sound: laughVowel, d: 0.09, p0: P(1.3 - i * 0.1), p1: P(1.2 - i * 0.1), gain: 0.7, onset: true });
      break;
    }
    case 'angry': {
      // "grrr... hmph!"
      add({ sound: 'u', d: 0.38, p0: P(0.82), p1: P(0.76), gain: 0.9, rasp: 0.55, gap: 0.05 });
      add({ sound: 'm', d: 0.13, p0: P(0.95), p1: P(0.8), gain: 0.9, onset: true, breath: 0.3 });
      break;
    }
    case 'cry': {
      // "waaah... waaah"
      add({ sound: 'a', d: 0.44, p0: P(1.5), p1: P(0.92), gain: 0.9, onset: true, gap: 0.08 });
      add({ sound: 'a', d: 0.5, p0: P(1.42), p1: P(0.85), gain: 0.85 });
      break;
    }
    case 'confused': {
      // "hmm... eh?"
      add({ sound: 'm', d: 0.28, p0: P(1.0), p1: P(0.95), gain: 0.8, gap: 0.07 });
      add({ sound: 'e', d: 0.22, p0: P(1.0), p1: P(1.55), gain: 0.9 });
      break;
    }
    case 'greet': {
      // a friendly "hey~"
      add({ sound: 'e', d: 0.28, p0: P(1.15), p1: P(1.4), gain: 0.9, onset: true, gap: 0.02 });
      add({ sound: 'i', d: 0.16, p0: P(1.35), p1: P(1.1), gain: 0.7 });
      break;
    }
    case 'clap': {
      // an impressed "ooooh!" and applause
      add({ sound: 'o', d: 0.46, p0: P(1.0), p1: P(1.35), gain: 0.9 });
      for (let i = 0; i < 9; i++) extras.push({ kind: 'clap', t: (0.1 + i * 0.075 + (i % 3) * 0.012) * k, d: 0.06, gain: 0.35 + r() * 0.15 });
      break;
    }
    case 'facepalm': {
      if (quirk === 'yawn') add({ sound: 'a', d: 0.8, p0: P(1.15), p1: P(0.8), gain: 0.8, breath: 0.5 });
      // a long tired groan "uuuhh"
      else add({ sound: camel ? 'kh' : 'u', d: 0.7, p0: P(1.0), p1: P(0.7), gain: 0.85, breath: 0.45, onset: true });
      break;
    }
    case 'deny': {
      // "uh-uh" (no, no)
      add({ sound: 'm', d: 0.15, p0: P(1.2), p1: P(1.2), gain: 0.85, gap: 0.08 });
      add({ sound: 'm', d: 0.22, p0: P(1.02), p1: P(0.85), gain: 0.85 });
      break;
    }
  }

  // the cat says everything as a meow: the mouth glides i → a → u on each voiced syllable
  if (cat) for (const s of syl) if (s.sound !== 'h') Object.assign(s, { sound: 'i', glide: ['a', 'u'] });
  // the camel: every syllable gurgles
  if (camel) for (const s of syl) s.rasp = Math.max(s.rasp ?? 0, 0.3);

  // the signature noise
  const end = t;
  if (quirk === 'snort') extras.push({ kind: 'snort', t: end, d: 0.14, gain: 0.8 });
  if (quirk === 'whistle') extras.push({ kind: 'whistle', t: end, d: 0.45, gain: 0.35 });
  if (quirk === 'beep') extras.push({ kind: 'beep', t: end, d: 0.2, gain: 0.25 });
  if (quirk === 'cough') extras.push({ kind: 'cough', t: end + 0.05, d: 0.25, gain: 0.6 });
  if (quirk === 'tongue') extras.push({ kind: 'raspberry', t: end, d: 0.35, gain: 0.5 });
  if (quirk === 'sob') for (let i = 0; i < 2; i++) syl.push({ t: end + 0.05 + i * 0.16, d: 0.08, sound: 'u', p0: P(1.5), p1: P(1.3), gain: 0.55, breath: 0.5 });
  if (quirk === 'squeal' && reaction === 'laugh') syl.push({ t: end, d: 0.18, sound: 'i', p0: P(2.0), p1: P(2.3), gain: 0.6 });
  if (quirk === 'grunt' && reaction !== 'angry' && reaction !== 'facepalm') syl.push({ t: end, d: 0.2, sound: 'kh', p0: 0.7, p1: 0.65, gain: 0.7, rasp: 0.6 });

  const length = Math.max(...syl.map((s) => s.t + s.d), ...extras.map((e) => e.t + e.d), 0);
  return { reaction, syllables: syl, extras, length };
}

// ------------------------------------------------------------------------------------------------ rendering
/** formants F1 F2 F3 (Hz) of an adult voice for each vowel; a character's `tract` scales them */
const FORMANTS: Record<Vowel | 'm' | 'kh', [number, number, number]> = {
  a: [730, 1090, 2440],
  e: [530, 1840, 2480],
  i: [300, 2290, 3010],
  o: [570, 840, 2410],
  u: [320, 870, 2240],
  m: [250, 1000, 2200],
  kh: [800, 1300, 2600],
};
const BAND_GAIN = [1, 0.55, 0.25];
const MAKEUP = 3.2;

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (seed / 0x7fffffff) * 2 - 1;
    }
    noiseCache.set(ctx, b);
  }
  return b;
}

function env(p: AudioParam, at: number, d: number, peak: number, attack = 0.015) {
  const a = Math.min(attack, d / 3);
  p.setValueAtTime(0.0001, at);
  p.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + a);
  p.setValueAtTime(Math.max(0.0002, peak), at + Math.max(a, d * 0.6));
  p.exponentialRampToValueAtTime(0.0001, at + d);
}

function noiseBurst(ctx: BaseAudioContext, out: AudioNode, at: number, d: number, gain: number, type: BiquadFilterType, f: number, q = 1, f2?: number) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const filt = ctx.createBiquadFilter();
  filt.type = type;
  filt.frequency.setValueAtTime(f, at);
  if (f2) filt.frequency.exponentialRampToValueAtTime(f2, at + d);
  filt.Q.value = q;
  const g = ctx.createGain();
  env(g.gain, at, d, gain, 0.005);
  src.connect(filt).connect(g).connect(out);
  src.start(at, (at * 7.3) % 0.5);
  src.stop(at + d + 0.02);
}

function voiced(ctx: BaseAudioContext, out: AudioNode, voice: VoiceProfile, s: Syllable, t0: number) {
  const at = t0 + s.t;
  const f0 = voice.pitch;
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(Math.max(40, f0 * s.p0), at);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, f0 * s.p1), at + s.d);
  // a living voice always wobbles a little; an old one trembles
  const vib = ctx.createOscillator();
  const vibGain = ctx.createGain();
  vib.frequency.value = voice.shake > 0.2 ? 6.5 : 5;
  vibGain.gain.value = f0 * (0.012 + voice.shake * 0.05);
  vib.connect(vibGain).connect(osc.frequency);
  if (s.trill) {
    const tr = ctx.createOscillator();
    const trg = ctx.createGain();
    tr.frequency.value = s.trill;
    trg.gain.value = f0 * s.p0 * 0.12;
    tr.connect(trg).connect(osc.frequency);
    tr.start(at);
    tr.stop(at + s.d + 0.02);
  }
  const sum = ctx.createGain();
  sum.gain.value = MAKEUP;
  const sound = s.sound === 'h' ? 'a' : s.sound;
  const path = [sound as Vowel, ...(s.glide ?? [])];
  FORMANTS[sound].forEach((_, band) => {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = band === 0 ? 5 : 9;
    path.forEach((vw, i) => {
      const f = FORMANTS[vw][band] * voice.tract;
      const when = at + (s.d * i) / Math.max(1, path.length - 1 || 1);
      if (i === 0) bp.frequency.setValueAtTime(f, at);
      else bp.frequency.linearRampToValueAtTime(f, when);
    });
    const bg = ctx.createGain();
    // a hum is closed-mouth: the higher bands almost disappear
    bg.gain.value = BAND_GAIN[band] * (sound === 'm' ? (band === 0 ? 1.4 : 0.15) : 1);
    osc.connect(bp).connect(bg).connect(sum);
  });
  // rasp: the loudness flutters (vocal fry / the camel's gurgle)
  const rasp = Math.min(1, voice.rasp + (s.rasp ?? 0) + (s.sound === 'kh' ? 0.4 : 0));
  const flutter = ctx.createGain();
  flutter.gain.value = 1 - rasp * 0.45;
  if (rasp > 0.05) {
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.type = 'square';
    lfo.frequency.value = 28 + voice.pitch / 12;
    lg.gain.value = rasp * 0.45;
    lfo.connect(lg).connect(flutter.gain);
    lfo.start(at);
    lfo.stop(at + s.d + 0.02);
  }
  const g = ctx.createGain();
  env(g.gain, at, s.d, 0.32 * s.gain);
  sum.connect(flutter).connect(g).connect(out);
  osc.start(at);
  vib.start(at);
  osc.stop(at + s.d + 0.02);
  vib.stop(at + s.d + 0.02);
  // breath through the same mouth
  const breath = Math.min(1, voice.breath + (s.breath ?? 0) + (s.sound === 'kh' ? 0.5 : 0));
  if (breath > 0.05) noiseBurst(ctx, out, at, s.d, 0.18 * breath * s.gain, 'bandpass', FORMANTS[sound][1] * voice.tract, 1.2);
  if (s.onset) noiseBurst(ctx, out, at - 0.035, 0.05, 0.22 * s.gain, 'bandpass', 1600 * voice.tract, 0.8);
}

function extra(ctx: BaseAudioContext, out: AudioNode, voice: VoiceProfile, e: Extra, t0: number) {
  const at = t0 + e.t;
  switch (e.kind) {
    case 'clap':
      return noiseBurst(ctx, out, at, e.d, e.gain, 'bandpass', 1300 + (at * 997) % 700, 1.4);
    case 'gasp':
      return noiseBurst(ctx, out, at, e.d, e.gain * 0.5, 'bandpass', 1400 * voice.tract, 0.9, 3800 * voice.tract);
    case 'snort':
      noiseBurst(ctx, out, at, e.d * 0.5, e.gain, 'lowpass', 500, 4);
      return noiseBurst(ctx, out, at + e.d * 0.55, e.d * 0.45, e.gain * 0.8, 'lowpass', 450, 4);
    case 'cough':
      noiseBurst(ctx, out, at, 0.09, e.gain, 'bandpass', 700 * voice.tract, 1.5);
      return noiseBurst(ctx, out, at + 0.14, 0.08, e.gain * 0.8, 'bandpass', 650 * voice.tract, 1.5);
    case 'whistle':
    case 'beep': {
      const o = ctx.createOscillator();
      o.type = e.kind === 'beep' ? 'square' : 'sine';
      const g = ctx.createGain();
      if (e.kind === 'whistle') {
        // the wolf whistle: up, then a long slide down
        o.frequency.setValueAtTime(1600, at);
        o.frequency.exponentialRampToValueAtTime(2700, at + e.d * 0.35);
        o.frequency.setValueAtTime(1900, at + e.d * 0.5);
        o.frequency.exponentialRampToValueAtTime(1300, at + e.d);
      } else {
        o.frequency.setValueAtTime(1320, at);
        o.frequency.setValueAtTime(1760, at + e.d / 2);
      }
      env(g.gain, at, e.d, e.gain, 0.01);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + e.d + 0.02);
      return;
    }
    case 'raspberry': {
      // blowing a raspberry: a low buzz with fluttering lips
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 70;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      const g = ctx.createGain();
      env(g.gain, at, e.d, e.gain, 0.01);
      o.connect(lp).connect(g).connect(out);
      o.start(at);
      o.stop(at + e.d + 0.02);
      return noiseBurst(ctx, out, at, e.d, e.gain * 0.5, 'bandpass', 500, 2);
    }
  }
}

/** schedule a plan on `out`, starting `delay` seconds from now; returns its length (s) */
export function renderVocal(ctx: BaseAudioContext, out: AudioNode, voice: VoiceProfile, plan: VocalPlan, delay = 0.02): number {
  const t0 = ctx.currentTime + delay + 0.04;
  const trim = ctx.createGain();
  trim.gain.value = voice.level;
  trim.connect(out);
  for (const s of plan.syllables) voiced(ctx, trim, voice, s, t0);
  // applause is the room, not the voice: not trimmed
  for (const e of plan.extras) extra(ctx, e.kind === 'clap' ? out : trim, voice, e, t0);
  setTimeout(() => trim.disconnect(), (delay + plan.length + 0.5) * 1000);
  return plan.length + 0.06;
}
