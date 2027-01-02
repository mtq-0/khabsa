/** Audio UI glue: the sound-effects toggle and a click sound for anything you press. (There is no background music.) */
import { useEffect } from 'react';
import { MessageSquareOff, MessageSquareQuote, Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import type { SessionUser } from '../../shared/protocol.ts';
import { api, errorText } from '../lib/api.ts';
import { useSession } from '../lib/session.ts';
import { useTheme } from '../lib/theme.ts';
import { cx, toast } from '../components/ui.tsx';
import { setSoundEnabled, sfx, unlockAudio } from './sound.ts';
import { configureQuickChatAudio, preloadQuickChatAudio } from './quickChatAudio.ts';

export function useAudioSettings() {
  const user = useSession((s) => s.user);
  const set = useSession((s) => s.set);
  const soundOn = user?.settings.sound !== false;
  const toggle = async () => {
    const next = !soundOn;
    // apply at once (and play the click if sound was just turned on); the server keeps the choice
    setSoundEnabled(next);
    if (next) sfx.click();
    if (!user) return;
    try {
      const r = await api<{ user: SessionUser }>('/api/me', { method: 'PATCH', body: { settings: { sound: next } } });
      set(r.user);
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const voiceOn = user?.settings.quickChatVoice !== false;
  const toggleVoice = async () => {
    const next = !voiceOn;
    configureQuickChatAudio({ enabled: next });
    if (!user) return;
    try {
      const r = await api<{ user: SessionUser }>('/api/me', { method: 'PATCH', body: { settings: { quickChatVoice: next } } });
      set(r.user);
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  return { soundOn, toggle, voiceOn, toggleVoice };
}

/** Day / night switch. */
export function ThemeToggle({ className }: { className?: string }) {
  const theme = useTheme((s) => s.theme);
  const toggle = useTheme((s) => s.toggle);
  const night = theme === 'dark';
  return (
    <button
      type="button"
      className={cx('relative grid size-9 place-items-center rounded-xl text-ink-300 transition hover:bg-white/10', className)}
      onClick={toggle}
      aria-label={night ? 'غيّر لوضع النهار' : 'غيّر لوضع الليل'}
      title={night ? 'وضع النهار ☀️' : 'وضع الليل 🌙'}
      data-testid="theme-toggle"
      data-theme-now={theme}
    >
      {night ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </button>
  );
}

/** The sound-effects button. */
export function AudioToggles({ className }: { className?: string }) {
  const { soundOn, toggle, voiceOn, toggleVoice } = useAudioSettings();
  const btn = 'relative grid size-9 place-items-center rounded-xl text-ink-300 transition hover:bg-white/10';
  return (
    <div className={cx('flex items-center', className)}>
      <button type="button" className={btn} onClick={() => void toggle()} aria-label={soundOn ? 'سكّر الصوت' : 'شغّل الصوت'} aria-pressed={!soundOn} title="الأصوات" data-testid="sound-toggle">
        {soundOn ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
      </button>
      <button type="button" className={btn} onClick={() => void toggleVoice()} aria-label={voiceOn ? 'سكّر صوت الجمل السريعة' : 'شغّل صوت الجمل السريعة'} aria-pressed={!voiceOn} title="صوت الجمل السريعة" data-sfx="none" data-testid="quipvoice-toggle" data-on={voiceOn ? '1' : '0'}>
        {voiceOn ? <MessageSquareQuote className="size-5" /> : <MessageSquareOff className="size-5" />}
      </button>
    </div>
  );
}

const PRESSABLE = 'button, a[href], [role="button"], [role="tab"], [role="radio"], [role="switch"], [role="checkbox"], [role="option"], input[type="checkbox"], input[type="radio"], select, summary';

function clickSound(el: Element) {
  const hint = el.getAttribute('data-sfx');
  if (hint === 'none') return;
  if (hint === 'press' || hint === 'thud' || hint === 'swish' || hint === 'tick2') return sfx[hint]();
  const role = el.getAttribute('role');
  if (role === 'tab' || role === 'radio' || role === 'switch' || role === 'checkbox' || role === 'option' || el.matches('input, select, summary')) return sfx.tick2();
  if (el.matches('a[href]')) return sfx.swish();
  const cls = el.getAttribute('class') ?? '';
  if (cls.includes('bg-zing-500')) return sfx.thud();
  if (cls.includes('from-brand-500') || cls.includes('shadow-glow')) return sfx.press();
  return sfx.click();
}

/** Mount once (in the Layout): wires the sound setting and the click sounds. */
export function useAudioRuntime() {
  const settings = useSession((s) => s.user?.settings);
  useEffect(() => {
    setSoundEnabled(settings?.sound !== false);
  }, [settings?.sound]);

  useEffect(() => {
    configureQuickChatAudio({ enabled: settings?.quickChatVoice !== false, volume: settings?.quickChatVolume ?? 0.8 });
  }, [settings?.quickChatVoice, settings?.quickChatVolume]);

  useEffect(() => {
    // browsers only allow audio after a user gesture
    const unlock = () => {
      unlockAudio();
      preloadQuickChatAudio();
    };
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.(PRESSABLE);
      if (!el || el.matches(':disabled, [aria-disabled="true"]')) return;
      clickSound(el);
    };
    // older iOS Safari only counts touchend / click as a gesture that may start audio, newer browsers also pointerdown
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchend', unlock, { passive: true });
    window.addEventListener('click', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    window.addEventListener('click', onClick, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('click', onClick, { capture: true });
    };
  }, []);
}
