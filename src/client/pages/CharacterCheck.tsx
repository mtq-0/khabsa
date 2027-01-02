import { useEffect, useState } from 'react';
import { AVATAR_CHARACTERS } from '../../shared/avatars.ts';
import { QUIP_IDS, REACTIONS, type Expression, type Reaction } from '../../shared/quips.ts';
import { ReactiveAvatar } from '../components/ReactiveAvatar.tsx';
import { audioContext } from '../fx/sound.ts';
import { setVoiceStream } from '../voice/voiceStreams.ts';

const EXPRESSIONS: Expression[] = ['idle', ...QUIP_IDS];

/**
 * Developer page (not linked anywhere): shows every selectable character with one expression and one voice level,
 * so the automated character check (e2e/characters.spec.ts) can test all of them in a real browser.
 * "live" mode feeds a real audio stream (an oscillator) into every character through the same analyser path the voice chat uses.
 */
export default function CharacterCheckPage() {
  const [expression, setExpression] = useState<Expression>('idle');
  const [reaction, setReaction] = useState<Reaction | undefined>(undefined);
  const [level, setLevel] = useState(0);
  const [live, setLive] = useState(false);
  const [amp, setAmp] = useState(0);

  useEffect(() => {
    if (!live) return;
    const ctx = audioContext();
    if (!ctx) return;
    const stops: Array<() => void> = [];
    const gains: GainNode[] = [];
    AVATAR_CHARACTERS.forEach((_, i) => {
      const osc = ctx.createOscillator();
      osc.frequency.value = 180 + i * 3;
      const g = ctx.createGain();
      g.gain.value = 0;
      gains.push(g);
      const dest = ctx.createMediaStreamDestination();
      osc.connect(g).connect(dest);
      osc.start();
      setVoiceStream(`test-${i}`, dest.stream);
      stops.push(() => {
        osc.stop();
        setVoiceStream(`test-${i}`, null);
      });
    });
    (window as unknown as { __charGains?: GainNode[] }).__charGains = gains;
    return () => stops.forEach((s) => s());
  }, [live]);

  useEffect(() => {
    const g = (window as unknown as { __charGains?: GainNode[] }).__charGains;
    g?.forEach((n) => (n.gain.value = amp));
  }, [amp, live]);

  return (
    <div className="mx-auto max-w-6xl p-4" data-testid="characters-check">
      <h1 className="mb-3 text-xl font-bold">فحص الشخصيات</h1>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {EXPRESSIONS.map((x) => (
          <button key={x} type="button" data-testid={`cc-expr-${x}`} data-sfx="none" onClick={() => setExpression(x)} className={`rounded-lg px-2 py-1 text-xs ${expression === x ? 'bg-emerald-600 text-white' : 'bg-white/10'}`}>
            {x}
          </button>
        ))}
        <span className="text-xs text-ink-400">|</span>
        {REACTIONS.map((r) => (
          <button key={r} type="button" data-testid={`cc-react-${r}`} data-sfx="none" onClick={() => setReaction((cur) => (cur === r ? undefined : r))} className={`rounded-lg px-2 py-1 text-xs ${reaction === r ? 'bg-fuchsia-600 text-white' : 'bg-white/10'}`}>
            {r}
          </button>
        ))}
        <label className="flex items-center gap-1 text-xs">
          مستوى الصوت
          <input type="range" min={0} max={1} step={0.01} value={level} data-testid="cc-level" onChange={(e) => setLevel(Number(e.target.value))} />
        </label>
        <button type="button" data-testid="cc-live" data-sfx="none" onClick={() => setLive((v) => !v)} className="rounded-lg bg-white/10 px-2 py-1 text-xs">
          {live ? 'live: on' : 'live: off'}
        </button>
        {live && (
          <label className="flex items-center gap-1 text-xs">
            amp
            <input type="range" min={0} max={1} step={0.01} value={amp} data-testid="cc-amp" onChange={(e) => setAmp(Number(e.target.value))} />
          </label>
        )}
      </div>
      <div className="grid grid-cols-4 gap-4 sm:grid-cols-6 md:grid-cols-8">
        {AVATAR_CHARACTERS.map((name, i) => (
          <div key={name} className="flex flex-col items-center gap-1" data-testid={`cc-char-${i}`}>
            <ReactiveAvatar avatar={`${i}-0`} playerId={`test-${i}`} size={96} expression={expression} reaction={reaction} variant={reaction ? 'bust' : 'circle'} level={live ? undefined : level} />
            <span className="text-center text-[10px]">{name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
