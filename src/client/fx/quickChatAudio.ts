/**
 * The spoken phrase of a quick-chat line (one short Jordanian clip per line, see QUIP_AUDIO_FILES).
 *
 * - Its own switch and its own volume (`quickChatVoice`, `quickChatVolume`), separate from the sound effects and the voice chat.
 * - The ten clips are fetched once, decoded once and reused. Playing one never creates new network traffic.
 * - Never plays before the browser allows audio (no queued sound after the first tap), never more than MAX_VOICES at once
 *   (the oldest fades out), and never twice for the same message (socket + P2P copies, replays after a reconnect).
 */
import { QUIP_AUDIO_DIR, QUIP_AUDIO_FILES, QUIP_IDS, type QuipId } from '../../shared/quips.ts';
import { BASE } from '../lib/mode.ts';
import { audioContext } from './sound.ts';

const MAX_VOICES = 2;
const FADE_S = 0.06;
/** the same player cannot send the same line twice inside this window (the server cooldown is longer), so a second copy is a duplicate */
const DUPLICATE_MS = 3000;
/** a message older than this is history (a replay after joining or reconnecting), not a reaction */
export const FRESH_MS = 4500;

export interface QuipAudioLogEntry {
  id: QuipId;
  file: string;
  gain: number;
  source: 'local' | 'remote';
  at: number;
}

let enabled = true;
let volume = 0.8;
let out: GainNode | null = null;
let outCtx: AudioContext | null = null;
const raw = new Map<QuipId, Promise<ArrayBuffer | null>>();
const buffers = new Map<QuipId, AudioBuffer>();
const decoding = new Map<QuipId, Promise<AudioBuffer | null>>();
const voices: Array<{ gain: GainNode; src: AudioBufferSourceNode }> = [];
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

export const quipAudioUrl = (id: QuipId) => `${BASE}${QUIP_AUDIO_DIR}${QUIP_AUDIO_FILES[id]}`;

export function configureQuickChatAudio(s: { enabled?: boolean; volume?: number }) {
  if (s.enabled !== undefined) enabled = s.enabled;
  if (s.volume !== undefined) volume = Math.min(1, Math.max(0, s.volume));
  if (out && outCtx) out.gain.setTargetAtTime(volume, outCtx.currentTime, 0.02);
}
export const quickChatAudioState = () => ({ enabled, volume });

function log(e: QuipAudioLogEntry) {
  const w = window as unknown as { __khabsaQuipAudio?: QuipAudioLogEntry[] };
  const l = (w.__khabsaQuipAudio ??= []);
  l.push(e);
  if (l.length > 200) l.shift();
}

function fetchRaw(id: QuipId): Promise<ArrayBuffer | null> {
  let p = raw.get(id);
  if (!p) {
    p = fetch(quipAudioUrl(id))
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null);
    // a failed download may be retried next time
    void p.then((b) => b || raw.delete(id));
    raw.set(id, p);
  }
  return p;
}

function decode(id: QuipId, ctx: AudioContext): Promise<AudioBuffer | null> {
  const have = buffers.get(id);
  if (have) return Promise.resolve(have);
  let p = decoding.get(id);
  if (!p) {
    p = fetchRaw(id)
      .then((bytes) => (bytes ? ctx.decodeAudioData(bytes.slice(0)) : null))
      .then((b) => {
        if (b) buffers.set(id, b);
        return b;
      })
      .catch(() => null)
      .finally(() => decoding.delete(id));
    decoding.set(id, p);
  }
  return p;
}

/** fetch all ten clips now (small: about 60 KB together) and decode them once the audio context exists */
export function preloadQuickChatAudio(): void {
  if (typeof window === 'undefined') return;
  for (const id of QUIP_IDS) void fetchRaw(id);
  const ctx = audioContext();
  if (ctx) for (const id of QUIP_IDS) void decode(id, ctx);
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

function fadeOut(v: { gain: GainNode; src: AudioBufferSourceNode }, ctx: AudioContext) {
  const t = ctx.currentTime;
  try {
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setValueAtTime(v.gain.gain.value, t);
    v.gain.gain.linearRampToValueAtTime(0, t + FADE_S);
    v.src.stop(t + FADE_S + 0.01);
  } catch {
    /* already stopped */
  }
}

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

/** Plays the clip of a line. Resolves to true when sound was started (false: switched off, blocked by the browser, or not loaded). */
export async function playQuickChatAudio(id: QuipId, source: 'local' | 'remote'): Promise<boolean> {
  if (!enabled || volume <= 0) return false;
  const ctx = audioContext();
  if (!ctx) return false;
  // respect autoplay: audio that is not allowed yet is dropped, never queued to blast out at the first tap
  if (ctx.state !== 'running') return false;
  const buf = buffers.get(id) ?? (await decode(id, ctx));
  if (!buf || !enabled || ctx.state !== 'running') return false;
  while (voices.length >= MAX_VOICES) fadeOut(voices.shift()!, ctx);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  src.connect(g).connect(output(ctx));
  const v = { gain: g, src };
  voices.push(v);
  src.onended = () => {
    const i = voices.indexOf(v);
    if (i >= 0) voices.splice(i, 1);
    src.disconnect();
    g.disconnect();
  };
  src.start();
  log({ id, file: QUIP_AUDIO_FILES[id], gain: volume, source, at: Date.now() });
  return true;
}
