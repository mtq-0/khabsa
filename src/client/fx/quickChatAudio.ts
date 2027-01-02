/**
 * The sound of a quick-chat emote: the SENDER's character makes its reaction in its OWN voice (characters/voices.ts,
 * synthesised by fx/vocal.ts): the chef's deep "ho-ho-ho", the kid's squeaky giggle, the camel's gurgle, the cat's meow.
 * NO spoken words: the phrase is never said out loud, it stays written on screen. No files to download or license.
 *
 * - Its own switch and its own volume (`quickChatVoice`, `quickChatVolume`), separate from the other sound effects.
 * - Never plays before the browser allows audio (nothing is queued to blast out at the first tap), never more than
 *   MAX_VOICES emotes at once (the oldest fades out), and never twice for the same message (socket + P2P copies,
 *   history replayed after a reconnect).
 */
import { QUICK_CHAT, type QuipId } from '../../shared/quips.ts';
import { voiceOf } from '../characters/voices.ts';
import { planVocal, renderVocal, type VocalPlan } from './vocal.ts';
import { audioContext } from './sound.ts';

const MAX_VOICES = 3;
const FADE_S = 0.06;
/** the same player cannot send the same line twice inside this window (the server cooldown is longer), so a second copy is a duplicate */
const DUPLICATE_MS = 3000;
/** a message older than this is history (a replay after joining or reconnecting), not a reaction */
export const FRESH_MS = 4500;

export interface QuipAudioLogEntry {
  id: QuipId;
  /** the reaction that was voiced (laugh, surprised, clap...) */
  sound: string;
  /** whose voice: the sender's character (avatar index) */
  character: number;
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

// ------------------------------------------------------------------------------------------------ the character's own voice
const REACTION = new Map(QUICK_CHAT.map((q) => [q.id, q.reaction]));

/** what a line sounds like in a character's voice (pure: tests, the character check page) */
export function quipVocal(id: QuipId, characterIndex: number): VocalPlan {
  return planVocal(voiceOf(characterIndex), REACTION.get(id) ?? 'greet', characterIndex);
}
export const quipSoundName = (id: QuipId) => REACTION.get(id) ?? 'greet';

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

/**
 * Plays a line in the voice of `characterIndex` (the sender's character, never the listener's). Resolves to true when sound
 * was started (false: switched off, or blocked by the browser).
 */
export async function playQuickChatAudio(id: QuipId, source: 'local' | 'remote', characterIndex: number): Promise<boolean> {
  if (!enabled || volume <= 0) return false;
  const ctx = audioContext();
  if (!ctx) return false;
  // the first tap may still be waking the context up (Safari): give it a moment, but never queue a sound for later
  if (ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 300))]);
  // respect autoplay: audio that is still not allowed is dropped, never queued to blast out at a later tap
  if (ctx.state !== 'running') return false;
  const plan = quipVocal(id, characterIndex);
  while (voices.length >= MAX_VOICES) {
    const old = voices.shift()!;
    old.gain.setTargetAtTime(0, ctx.currentTime, FADE_S / 3);
    setTimeout(() => old.disconnect(), 300);
  }
  const bus = ctx.createGain();
  bus.connect(output(ctx));
  voices.push(bus);
  const len = renderVocal(ctx, bus, voiceOf(characterIndex), plan);
  setTimeout(
    () => {
      const i = voices.indexOf(bus);
      if (i >= 0) voices.splice(i, 1);
      bus.disconnect();
    },
    (len + 0.4) * 1000,
  );
  log({ id, sound: plan.reaction, character: characterIndex, gain: volume, source, at: Date.now() });
  return true;
}
