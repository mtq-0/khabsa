import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_USER_SETTINGS } from '../src/shared/protocol.ts';
import { QUICK_CHAT, QUIP_IDS, REACTIONS } from '../src/shared/quips.ts';
import { QUIP_SOUND_NAMES, isDuplicateQuip, quipSoundName } from '../src/client/fx/quickChatAudio.ts';
import { GESTURES } from '../src/client/characters/gestures.ts';

describe('quick-chat emotes: reactions and non-verbal sounds', () => {
  it('every line has its own reaction, and the sound matches it', () => {
    expect(QUICK_CHAT.map((q) => q.reaction).every((r) => (REACTIONS as readonly string[]).includes(r))).toBe(true);
    expect(new Set(QUICK_CHAT.map((q) => q.reaction)).size).toBe(QUICK_CHAT.length);
    for (const q of QUICK_CHAT) expect(quipSoundName(q.id), q.id).toBe(q.reaction);
    expect(new Set(QUIP_SOUND_NAMES).size).toBe(QUIP_IDS.length);
  });

  it('every reaction the set offers has a drawing with the hands in the character\'s own skin colour', () => {
    for (const r of REACTIONS) {
      const g = GESTURES[r];
      expect(g.reaction).toBe(r);
      expect(g.markup, r).toContain('var(--ra-skin');
      expect(g.markup, r).toMatch(/ge-hand/);
    }
    // and each one is animated (styles.css has a rule for it)
    const css = readFileSync('src/client/styles.css', 'utf8');
    for (const r of REACTIONS) expect(css, r).toContain(`.ge-${r} `);
  });

  it('no spoken words: no voice clips are shipped and nothing loads audio files for quick chat', () => {
    expect(existsSync('public/audio/quick-chat')).toBe(false);
    const audio = existsSync('public/audio') ? readdirSync('public/audio', { recursive: true }).map(String) : [];
    expect(audio.filter((f) => /\.(mp3|ogg|wav|m4a|webm)$/.test(f))).toEqual([]);
    const src = readFileSync('src/client/fx/quickChatAudio.ts', 'utf8');
    expect(src).not.toMatch(/fetch\(|decodeAudioData|\.mp3|speechSynthesis/);
  });

  it('has its own switch and volume, on by default and separate from the sound effects', () => {
    expect(DEFAULT_USER_SETTINGS.quickChatVoice).toBe(true);
    expect(DEFAULT_USER_SETTINGS.quickChatVolume).toBeGreaterThan(0);
    expect(DEFAULT_USER_SETTINGS.quickChatVolume).toBeLessThanOrEqual(1);
    expect('quickChatVoice' in DEFAULT_USER_SETTINGS && 'sound' in DEFAULT_USER_SETTINGS).toBe(true);
  });

  it('plays a message once: the same id, or the same line from the same player in a moment, is a duplicate', () => {
    expect(isDuplicateQuip('m1', 'u1:king', 1000)).toBe(false);
    expect(isDuplicateQuip('m1', 'u1:king', 1100)).toBe(true);
    expect(isDuplicateQuip('m2', 'u1:king', 1500)).toBe(true);
    expect(isDuplicateQuip('m3', 'u2:king', 1600)).toBe(false);
    expect(isDuplicateQuip('m4', 'u1:chill', 1700)).toBe(false);
    expect(isDuplicateQuip('m5', 'u1:king', 9000)).toBe(false);
  });
});
