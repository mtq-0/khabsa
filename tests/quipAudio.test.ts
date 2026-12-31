import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_USER_SETTINGS } from '../src/shared/protocol.ts';
import { QUICK_CHAT, QUIP_AUDIO_DIR, QUIP_AUDIO_FILES, QUIP_IDS } from '../src/shared/quips.ts';
import { isDuplicateQuip, quipAudioUrl } from '../src/client/fx/quickChatAudio.ts';

const EXPECTED: Record<string, string> = {
  not_me: 'not-me.mp3', what_chaos: 'what-chaos.mp3', ya_zalameh: 'ya-zalameh.mp3', nice_cheat: 'nice-cheat.mp3', scandal: 'scandal.mp3',
  chill: 'chill.mp3', respect: 'respect.mp3', dont_believe: 'dont-believe.mp3', gotcha: 'gotcha.mp3', king: 'king.mp3',
};

describe('quick-chat voice clips', () => {
  it('maps every quick-chat line to exactly one file, and no file is shared', () => {
    expect(QUIP_AUDIO_FILES).toEqual(EXPECTED);
    expect(Object.keys(QUIP_AUDIO_FILES).sort()).toEqual([...QUIP_IDS].sort());
    expect(new Set(Object.values(QUIP_AUDIO_FILES)).size).toBe(QUICK_CHAT.length);
    expect(quipAudioUrl('king')).toMatch(/audio\/quick-chat\/king\.mp3$/);
  });

  it('the ten files exist, are real small MP3s of a punchy length, and are all different', () => {
    const hashes = new Set<string>();
    for (const id of QUIP_IDS) {
      const path = `public/${QUIP_AUDIO_DIR}${QUIP_AUDIO_FILES[id]}`;
      expect(existsSync(path), path).toBe(true);
      const b = readFileSync(path);
      expect(statSync(path).size).toBeLessThan(40_000);
      // an MP3 frame sync (0xFFEx) at the start, or after an ID3 tag
      const off = b.subarray(0, 3).toString() === 'ID3' ? 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) : 0;
      expect(b[off], id).toBe(0xff);
      expect(b[off + 1] & 0xe0, id).toBe(0xe0);
      // 48 kbps mono: seconds = bytes * 8 / 48000
      const seconds = (b.length * 8) / 48_000;
      expect(seconds, `${id} duration`).toBeGreaterThan(0.3);
      expect(seconds, `${id} duration`).toBeLessThan(2.5);
      hashes.add(createHash('sha256').update(b).digest('hex'));
    }
    expect(hashes.size).toBe(10);
  });

  it('has its own switch and volume, on by default and separate from the sound effects', () => {
    expect(DEFAULT_USER_SETTINGS.quickChatVoice).toBe(true);
    expect(DEFAULT_USER_SETTINGS.quickChatVolume).toBeGreaterThan(0);
    expect(DEFAULT_USER_SETTINGS.quickChatVolume).toBeLessThanOrEqual(1);
    expect('quickChatVoice' in DEFAULT_USER_SETTINGS && 'sound' in DEFAULT_USER_SETTINGS).toBe(true);
  });

  it('plays a message once: the same id, or the same line from the same player in a moment, is a duplicate', () => {
    expect(isDuplicateQuip('m1', 'u1:king', 1000)).toBe(false);
    expect(isDuplicateQuip('m1', 'u1:king', 1100)).toBe(true); // the same message again (socket + P2P copy)
    expect(isDuplicateQuip('m2', 'u1:king', 1500)).toBe(true); // another copy with a different id
    expect(isDuplicateQuip('m3', 'u2:king', 1600)).toBe(false); // another player says it too
    expect(isDuplicateQuip('m4', 'u1:chill', 1700)).toBe(false); // another line
    expect(isDuplicateQuip('m5', 'u1:king', 9000)).toBe(false); // much later
  });
});
