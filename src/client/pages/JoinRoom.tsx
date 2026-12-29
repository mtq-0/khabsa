import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { DoorOpen } from 'lucide-react';
import { normalizeRoomCode, ROOM_CODE_RE } from '../../shared/protocol.ts';
import { GAMES, type GameId } from '../../shared/games.ts';
import { api, ApiError, errorText } from '../lib/api.ts';
import { PAGES } from '../lib/mode.ts';
import { RequireSession } from '../components/GuestGate.tsx';
import { Button, PageTitle } from '../components/ui.tsx';

export default function JoinRoomPage() {
  return (
    <RequireSession title="ادخل غرفة">
      <JoinForm />
    </RequireSession>
  );
}

function JoinForm() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [code, setCode] = useState(params.get('code')?.toUpperCase() ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; retry: boolean } | null>(null);
  const [preview, setPreview] = useState<{ name: string; gameId: GameId; players: number; capacity: number } | null>(null);

  const submit = async () => {
    const c = normalizeRoomCode(code);
    if (!ROOM_CODE_RE.test(c)) {
      setErr({ text: 'رمز الغرفة لازم يكون 6 أحرف أو أرقام إنجليزية (بدون O و I و L و 0 و 1).', retry: false });
      return;
    }
    if (PAGES) {
      // no server to ask: the room page connects to the host and reports precise errors
      nav(`/r/${c}`);
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ name: string; gameId: GameId; players: number; capacity: number; full: boolean }>(`/api/rooms/${c}`);
      setPreview(r);
      if (r.full) {
        setErr({ text: 'الغرفة مليانة. اطلب من المضيف يكبّر عدد اللاعبين.', retry: true });
        return;
      }
      nav(`/r/${c}`);
    } catch (e) {
      // network failures are reported as such, never as "room not found"
      const retry = e instanceof ApiError && (e.code === 'NETWORK' || e.code === 'TIMEOUT' || e.code === 'SERVER_ERROR');
      setErr({ text: errorText(e), retry });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="ادخل غرفة" emoji="🚪" subtitle="اكتب الرمز اللي بعتلك إياه صاحبك" />
      <form
        className="space-y-4 rounded-[2rem] bg-[#fff6e3] p-6 text-[#1d1518] shadow-[0_7px_0_rgb(0_0_0/0.28)] [&_.label]:text-[#1d1518]"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label className="label" htmlFor="code">
          رمز الغرفة
        </label>
        <input
          id="code"
          className="h-20 w-full rounded-2xl bg-[#ffe3a1] text-center font-mono text-4xl font-bold tracking-[0.3em] uppercase outline-none placeholder:text-[#8a6a35] focus:ring-4 focus:ring-[#d93917]"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
          placeholder="ABC234"
          autoComplete="off"
          inputMode="text"
          dir="ltr"
          autoFocus
          data-testid="join-code"
        />
        {preview && (
          <p className="text-sm font-semibold">
            {GAMES[preview.gameId].emoji} {preview.name} · <bdi dir="ltr">{preview.players}/{preview.capacity}</bdi>
          </p>
        )}
        {err && (
          <div className="rounded-xl bg-[#a9290c] px-4 py-3 text-sm font-semibold text-[#fff]" role="alert">
            {err.text}
            {err.retry && (
              <Button type="button" size="sm" variant="secondary" className="ms-2" onClick={() => void submit()}>
                جرّب مرة ثانية
              </Button>
            )}
          </div>
        )}
        <Button type="submit" size="lg" className="w-full" loading={busy} icon={<DoorOpen className="size-5" />} data-testid="join-submit">
          ادخل
        </Button>
      </form>
    </div>
  );
}
