import { useEffect, useState, type RefObject } from 'react';
import { audioContext } from '../fx/sound.ts';
import { useSession } from '../lib/session.ts';
import { SPEAK_MIN, useVoice } from './voiceStore.ts';
import { getVoiceStream, onVoiceStreams } from './voiceStreams.ts';

/** louder than this the mouth is "half" open, louder than this fully "open" */
const HALF = 0.14;
const OPEN = 0.42;
export type Mouth = 'closed' | 'half' | 'open';
export const mouthFor = (level: number): Mouth => (level >= OPEN ? 'open' : level >= HALF ? 'half' : 'closed');

/**
 * Lip-sync data of one player from the voice chat's live audio: an AnalyserNode on the player's MediaStream (our microphone, or the
 * remote WebRTC audio) read in a requestAnimationFrame loop at about 30 fps. The smoothed loudness (0..1) is written straight to the
 * element as the CSS variable `--voice-level` and `data-mouth` (closed / half / open), so React never re-renders at 60 fps.
 * Only `isSpeaking` is React state, and it changes a few times per sentence at most.
 *
 * It is 0 when the player is muted, not in voice, the stream is gone or the microphone permission was denied. When there is no
 * stream to analyse (the LiveKit and relay editions) it falls back to the level the voice engine publishes for that player.
 */
export function useVoiceLevel(playerId: string, target: RefObject<HTMLElement | SVGElement | null>, enabled = true): { isSpeaking: boolean } {
  const [isSpeaking, setSpeaking] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(() => getVoiceStream(playerId));
  const muted = useVoice((s) => s.muted);
  const status = useVoice((s) => s.status);
  // our own mute button gates our mouth; a muted remote player just sends silence
  const isMe = useSession((s) => s.user?.id === playerId);

  useEffect(() => {
    setStream(getVoiceStream(playerId));
    return onVoiceStreams(() => setStream(getVoiceStream(playerId)));
  }, [playerId]);

  useEffect(() => {
    const el = target.current;
    if (!el || !enabled) return;
    const write = (lvl: number) => {
      el.style.setProperty('--voice-level', lvl.toFixed(2));
      const m = mouthFor(lvl);
      if (el.dataset.mouth !== m) el.dataset.mouth = m;
    };
    let level = 0;
    let speaking = false;
    let quietSince = 0;
    const report = (raw: number, now: number) => {
      // fast attack, slow release: the mouth follows the syllables without flickering
      level = raw > level ? level + (raw - level) * 0.65 : level + (raw - level) * 0.22;
      if (level < 0.02) level = 0;
      write(level);
      if (level >= SPEAK_MIN + 0.02) {
        quietSince = 0;
        if (!speaking) setSpeaking((speaking = true));
      } else if (speaking) {
        quietSince ||= now;
        if (now - quietSince > 280) setSpeaking((speaking = false));
      }
    };

    const silentAll = isMe && muted;
    let raf = 0;
    let stop = () => {};
    const ctx = audioContext();
    if (stream && ctx && ctx.state === 'running' && stream.getAudioTracks().some((t) => t.readyState === 'live')) {
      let analyser: AnalyserNode | null = null;
      let src: MediaStreamAudioSourceNode | null = null;
      try {
        analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.3;
        src = ctx.createMediaStreamSource(stream);
        src.connect(analyser);
      } catch {
        analyser = null;
      }
      if (analyser) {
        const buf = new Uint8Array(analyser.fftSize);
        let last = 0;
        const loop = (t: number) => {
          raf = requestAnimationFrame(loop);
          if (t - last < 33) return; // ~30 fps is plenty for a mouth
          last = t;
          analyser!.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) {
            const v = (buf[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / buf.length);
          // our own mic is gated by the mute button (the track keeps running); remote muted players just send silence
          report(isMe && useVoice.getState().muted ? 0 : Math.max(0, Math.min(1, (rms - 0.015) / 0.2)), t);
        };
        raf = requestAnimationFrame(loop);
        stop = () => {
          src?.disconnect();
          analyser?.disconnect();
        };
      }
    }
    if (!raf) {
      // no stream to analyse: follow the level the voice engine publishes (rounded to tenths) without re-rendering
      const read = () => report(silentAll ? 0 : (useVoice.getState().levels[playerId] ?? 0), performance.now());
      read();
      const unsub = useVoice.subscribe(read);
      const tick = setInterval(read, 60); // lets the release ease out between store updates
      stop = () => {
        unsub();
        clearInterval(tick);
      };
    }
    return () => {
      cancelAnimationFrame(raf);
      stop();
      write(0);
      if (speaking) setSpeaking(false);
    };
    // the loop restarts when the stream, the mute state or the voice status changes
  }, [playerId, stream, muted, status, enabled, target, isMe]);

  return { isSpeaking };
}
