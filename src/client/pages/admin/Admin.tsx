import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router';
import { Clapperboard, Download, Flag, Gamepad2, Gauge, Images as ImagesIcon, ListChecks, ScrollText, Settings2, Tags, Upload, Users as UsersIcon } from 'lucide-react';
import { GAMES, isGameId, type GameId } from '../../../shared/games.ts';
import { api, errorText } from '../../lib/api.ts';
import { useSession } from '../../lib/session.ts';
import { Avatar, Button, EmptyState, GameArt, Modal, Skeleton, Toggle, cx, toast } from '../../components/ui.tsx';
import { linesToItems } from '../Packs.tsx';
import { Mascot, WORLD } from '../../art/index.tsx';
import type { Mood } from '../../art/kit.tsx';
import { TmdbNotice } from '../../components/TmdbNotice.tsx';

const KINDS: readonly (readonly [string, string, GameId])[] = [
  ['word', 'كلمات برا السالفة', 'outsider-word'],
  ['question-pair', 'أسئلة الأطرش', 'odd-question'],
  ['picture-pair', 'أزواج الصور', 'outsider-picture'],
  ['most-likely', 'مين غالباً', 'most-likely'],
  ['taboo-card', 'بطاقات ممنوع تحكي', 'taboo'],
  ['trivia', 'أسئلة السرعة', 'speed-quiz'],
  ['draw-word', 'كلمات الرسم', 'draw-guess'],
];
const STATUS: Record<string, { label: string; dot: string }> = {
  active: { label: 'فعّال', dot: '#64c36e' },
  pending: { label: 'بانتظار المراجعة', dot: '#ffc42e' },
  disabled: { label: 'موقوف', dot: '#ff8db4' },
};
const LEVEL: Record<string, string> = { easy: 'سهل', medium: 'متوسط', hard: 'صعب' };

const TABS: { path: string; label: string; hint: string; icon: typeof Gauge; mood: Mood }[] = [
  { path: '', label: 'نظرة عامة', hint: 'شو صاير بالطنجرة هلأ', icon: Gauge, mood: 'happy' },
  { path: 'games', label: 'الألعاب', hint: 'مين بيطلع ع الطاولة ومين بيرتاح', icon: Gamepad2, mood: 'laugh' },
  { path: 'content', label: 'المحتوى', hint: 'الأسئلة والكلمات والبطاقات', icon: ListChecks, mood: 'think' },
  { path: 'images', label: 'الصور', hint: 'ضيف أزواج جديدة لـ «مين برا الصورة»', icon: ImagesIcon, mood: 'happy' },
  { path: 'tmdb', label: 'صور TMDB', hint: 'بوسترات الأفلام والمسلسلات', icon: Clapperboard, mood: 'happy' },
  { path: 'categories', label: 'التصنيفات', hint: 'رتّب المكوّنات', icon: Tags, mood: 'think' },
  { path: 'reports', label: 'البلاغات', hint: 'مين خرّب الطبخة؟', icon: Flag, mood: 'sly' },
  { path: 'users', label: 'المستخدمين', hint: 'كل اللي ذاقوا الخبصة', icon: UsersIcon, mood: 'laugh' },
  { path: 'settings', label: 'الإعدادات', hint: 'مفاتيح اللعبة كلها هون', icon: Settings2, mood: 'think' },
  { path: 'audit', label: 'السجل', hint: 'مين غيّر شو، وإيمتى', icon: ScrollText, mood: 'sleep' },
];

export default function AdminPage() {
  const user = useSession((s) => s.user);
  const section = useLocation().pathname.split('/')[2] ?? '';
  if (!user || user.role !== 'admin') return <EmptyState emoji="⛔" title="هالصفحة للإدارة بس" />;
  const tab = TABS.find((t) => t.path === section) ?? TABS[0];
  return (
    <div>
      <header className="dots mb-4 flex items-end gap-3 overflow-hidden rounded-[var(--radius-card)] bg-[#ffc42e] px-5 pt-4 text-[#1d1518] sm:px-7">
        <div className="min-w-0 flex-1 self-center pb-4">
          <h1 className="font-display text-4xl leading-none sm:text-5xl">لوحة الإدارة</h1>
          <p className="mt-2 text-sm font-semibold sm:text-base">{tab.hint}</p>
        </div>
        <Mascot mood={tab.mood} className="-mb-2 size-24 shrink-0 sm:size-32" />
      </header>
      {/* every section stays on screen: two rows of five on phones, one row on desktop */}
      <nav className="mb-6 grid grid-cols-5 gap-1 rounded-2xl bg-ink-900 p-1 lg:grid-cols-10" aria-label="أقسام الإدارة">
        {TABS.map(({ path, label, icon: Icon }) => (
          <Link
            key={path}
            to={`/admin/${path}`}
            aria-current={tab.path === path ? 'page' : undefined}
            className={cx('press flex min-w-0 flex-col items-center gap-1 rounded-xl px-0.5 py-2 text-center text-[11px] leading-tight font-semibold sm:text-sm', tab.path === path ? 'bg-brand-500 text-[#fff]' : 'text-ink-300 hover:bg-white/8 hover:text-ink-100')}
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
      <Routes>
        <Route index element={<Overview />} />
        <Route path="games" element={<Games />} />
        <Route path="content" element={<Content />} />
        <Route path="images" element={<Images />} />
        <Route path="tmdb" element={<TmdbPosters />} />
        <Route path="categories" element={<Categories />} />
        <Route path="reports" element={<Reports />} />
        <Route path="users" element={<Users />} />
        <Route path="settings" element={<PlatformSettings />} />
        <Route path="audit" element={<Audit />} />
      </Routes>
    </div>
  );
}

function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const load = useCallback(() => api<T>(path).then(setData).catch((e) => toast.error(errorText(e))), [path]);
  useEffect(() => {
    void load();
  }, [load]);
  return [data, load] as const;
}

const run = async (fn: () => Promise<unknown>, after?: () => void, msg = 'تم ✔') => {
  try {
    await fn();
    toast.success(msg);
    after?.();
  } catch (e) {
    toast.error(errorText(e));
  }
};

function Overview() {
  const [d] = useLoad<Record<string, any>>('/api/admin/overview');
  if (!d) return <Skeleton className="h-64" />;
  const max = Math.max(1, ...d.daily.map((x: { matches: number }) => x.matches));
  const maxGame = Math.max(1, ...d.perGame.map((g: { matches: number }) => g.matches));
  const count = (kind: string, status: string): number => d.contentByKind.find((c: { kind: string; status: string }) => c.kind === kind && c.status === status)?.n ?? 0;
  const now: [string, number, string, string][] = [
    ['أونلاين الآن', d.live.online, '#64c36e', '#1d1518'],
    ['غرف مفتوحة', d.live.rooms, '#58bfeb', '#1d1518'],
    ['ألعاب اليوم', d.matchesToday, '#ff9440', '#1d1518'],
    ['بلاغات مفتوحة', d.reportsOpen, d.reportsOpen ? '#d93917' : '#8fdcc0', d.reportsOpen ? '#fff' : '#1d1518'],
  ];
  const totals: [string, number][] = [
    ['المستخدمين', d.users],
    ['المسجلين', d.registered],
    ['جدد هالأسبوع', d.newUsersWeek],
    ['ألعاب منتهية', d.matches],
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {now.map(([l, v, bg, ink]) => (
          <div key={l} className="dots flex flex-col justify-between rounded-[var(--radius-card)] p-4" style={{ backgroundColor: bg, color: ink }}>
            <p className="text-sm font-bold">{l}</p>
            <p className="font-display text-6xl leading-none">{v}</p>
          </div>
        ))}
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y-3 border-dashed border-ink-700 py-4 lg:grid-cols-4">
        {totals.map(([l, v]) => (
          <div key={l} className="flex items-baseline gap-2">
            <dd className="font-display text-3xl">{v}</dd>
            <dt className="text-sm text-ink-300">{l}</dt>
          </div>
        ))}
      </dl>
      <section>
        <h2 className="mb-3 font-display text-2xl">الألعاب آخر 14 يوم</h2>
        {d.daily.length ? (
          <div className="flex h-40 items-end gap-1.5">
            {d.daily.map((x: { day: string; matches: number }) => (
              <div key={x.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${x.day}: ${x.matches}`}>
                <span className="text-xs font-bold">{x.matches}</span>
                <div className="min-h-1 w-full max-w-14 rounded-t-lg bg-[#ffc42e]" style={{ height: `${(x.matches / max) * 75}%` }} />
                <span className="text-[10px] text-ink-400" dir="ltr">{x.day.slice(5)}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Mascot mood="sleep" className="size-16" />
            <p className="text-ink-300">ما حدا لعب لسا. أول لعبة بتخلص بتطلع هون.</p>
          </div>
        )}
      </section>
      <div className="grid gap-8 lg:grid-cols-2">
        {d.perGame.length > 0 && (
          <section>
            <h2 className="mb-3 font-display text-2xl">حسب اللعبة</h2>
            <ul className="space-y-2">
              {d.perGame.map((g: { game_id: string; matches: number; avg_players: number }) => (
                <li key={g.game_id} className="flex items-center gap-3">
                  <Mascot game={isGameId(g.game_id) ? g.game_id : null} className="size-11 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="flex justify-between gap-2 text-sm">
                      <b>{isGameId(g.game_id) ? GAMES[g.game_id].name : g.game_id}</b>
                      <span className="text-ink-300">
                        {g.matches} لعبة · {g.avg_players.toFixed(1)} لاعب
                      </span>
                    </p>
                    <div className="mt-1 h-2.5 rounded-full bg-ink-900">
                      <div className="h-full rounded-full" style={{ width: `${(g.matches / maxGame) * 100}%`, backgroundColor: isGameId(g.game_id) ? WORLD[g.game_id].bg : '#ffc42e' }} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className={cx(!d.perGame.length && 'lg:col-span-2')}>
          <h2 className="mb-3 font-display text-2xl">المحتوى</h2>
          <ul className={cx('grid gap-x-8 gap-y-2', !d.perGame.length && 'lg:grid-cols-2')}>
            {KINDS.map(([kind, label, game]) => (
              <li key={kind} className="flex items-center gap-3">
                <Mascot game={game} className="size-11 shrink-0" />
                <p className="min-w-0 flex-1 text-sm">
                  <b className="block">{label}</b>
                  <span className="text-ink-400">
                    {[count(kind, 'pending') && `${count(kind, 'pending')} بانتظار المراجعة`, count(kind, 'disabled') && `${count(kind, 'disabled')} موقوف`].filter(Boolean).join(' · ') || 'كله فعّال'}
                  </span>
                </p>
                <span className="font-display text-2xl">{count(kind, 'active')}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Games() {
  const [d, load] = useLoad<{ games: { id: string; enabled: boolean; featured: boolean; sort: number }[] }>('/api/admin/games');
  if (!d) return <Skeleton className="h-64" />;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {d.games.map((g) => (
        <div key={g.id} className="card flex overflow-hidden">
          {isGameId(g.id) && <GameArt gameId={g.id} className={cx('w-28 shrink-0 transition sm:w-40', !g.enabled && 'opacity-40 grayscale')} />}
          <div className="min-w-0 flex-1 p-4">
          <p className="mb-1 font-display text-2xl leading-tight">{isGameId(g.id) ? GAMES[g.id].name : g.id}</p>
          <Toggle label="مفعّلة" checked={g.enabled} onChange={(v) => run(() => api(`/api/admin/games/${g.id}`, { method: 'PATCH', body: { enabled: v } }), load)} />
          <Toggle label="مميزة بالرئيسية" checked={g.featured} onChange={(v) => run(() => api(`/api/admin/games/${g.id}`, { method: 'PATCH', body: { featured: v } }), load)} />
          </div>
        </div>
      ))}
    </div>
  );
}

function summarize(kind: string, data: Record<string, unknown>) {
  switch (kind) {
    case 'question-pair':
      return `${data.majority}  ⟷  ${data.outsider}`;
    case 'taboo-card':
      return `${data.word} — 🚫 ${(data.forbidden as string[]).join('، ')}`;
    case 'trivia':
      return `${data.question} — ✅ ${(data.options as string[])[data.answer as number]}`;
    case 'most-likely':
      return String(data.text);
    case 'picture-pair':
      return `${data.labelA} / ${data.labelB} (${data.mode})`;
    default:
      return String(data.word);
  }
}

function Content() {
  const [kind, setKind] = useState<string>('question-pair');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; items: { id: string; category: string; difficulty: string; data: Record<string, unknown>; status: string }[] } | null>(null);
  const [edit, setEdit] = useState<{ id?: string; category: string; difficulty: string; json: string; status: string } | null>(null);
  const [importing, setImporting] = useState(false);
  const [cats, setCats] = useState<{ slug: string; name: string }[]>([]);
  useEffect(() => {
    api<{ categories: { slug: string; name: string }[] }>('/api/admin/categories').then((r) => setCats(r.categories)).catch(() => {});
  }, []);
  const load = useCallback(() => {
    const p = new URLSearchParams({ kind, page: String(page) });
    if (status) p.set('status', status);
    if (q) p.set('q', q);
    api<typeof data>(`/api/admin/content?${p}`).then(setData).catch((e) => toast.error(errorText(e)));
  }, [kind, status, q, page]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-2 lg:grid-cols-7" role="group" aria-label="نوع المحتوى">
        {KINDS.map(([k, l, game]) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => { setKind(k); setPage(1); }}
            className={cx('press flex min-w-0 flex-col items-center gap-1 rounded-2xl px-1 pt-2 pb-2.5 text-center text-xs leading-tight font-bold sm:text-sm', kind !== k && 'bg-ink-850 text-ink-200 hover:bg-ink-700')}
            style={kind === k ? { backgroundColor: WORLD[game].bg, color: WORLD[game].ink } : undefined}
          >
            <Mascot game={game} className="size-12 sm:size-14" />
            {l}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <select className="field w-auto flex-1 py-2 sm:flex-none" aria-label="الحالة" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">كل الحالات</option>
          <option value="active">فعّال</option>
          <option value="pending">بانتظار المراجعة</option>
          <option value="disabled">موقوف</option>
        </select>
        <input className="field w-40 flex-1 py-2 sm:max-w-xs" placeholder="بحث" aria-label="بحث" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <div className="flex w-full flex-wrap gap-2 md:ms-auto md:w-auto">
          {kind !== 'picture-pair' && (
            <Button size="sm" onClick={() => setEdit({ category: cats[0]?.slug ?? 'general', difficulty: 'medium', json: '{}', status: 'active' })}>
              + عنصر
            </Button>
          )}
          {kind !== 'picture-pair' && (
            <Button size="sm" variant="secondary" icon={<Upload className="size-4" />} onClick={() => setImporting(true)}>
              استيراد
            </Button>
          )}
          <a href={`/api/admin/content/export?kind=${kind}&format=csv`} className="inline-flex h-9 items-center gap-1 rounded-lg bg-white/8 px-3 text-sm">
            <Download className="size-4" /> CSV
          </a>
          <a href={`/api/admin/content/export?kind=${kind}&format=json`} className="inline-flex h-9 items-center gap-1 rounded-lg bg-white/8 px-3 text-sm">
            <Download className="size-4" /> JSON
          </a>
        </div>
      </div>
      {!data ? (
        <Skeleton className="h-64" />
      ) : (
        <>
          <p className="text-sm text-ink-400">{data.total} عنصر</p>
          <ul className="space-y-1.5">
            {data.items.map((it) => (
              <li key={it.id} className={cx('card flex flex-col gap-2 p-3 ps-4 text-sm md:flex-row md:items-center', it.status === 'disabled' && 'opacity-70')}>
                <div className="min-w-0 flex-1">
                  <p className="text-base leading-snug font-semibold break-words">{summarize(kind, it.data)}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-ink-300">
                    <span className="size-2.5 rotate-45 rounded-[2px]" style={{ backgroundColor: STATUS[it.status]?.dot }} aria-hidden />
                    <span>{STATUS[it.status]?.label ?? it.status}</span>
                    <span>· {cats.find((c) => c.slug === it.category)?.name ?? it.category}</span>
                    <span>· {LEVEL[it.difficulty] ?? it.difficulty}</span>
                  </p>
                </div>
                <div className="-ms-3 flex shrink-0 md:ms-0">
                <Button size="sm" variant="ghost" onClick={() => setEdit({ id: it.id, category: it.category, difficulty: it.difficulty, json: JSON.stringify(it.data, null, 2), status: it.status })}>
                  تعديل
                </Button>
                <Button size="sm" variant="ghost" onClick={() => run(() => api(`/api/admin/content/${it.id}`, { method: 'PATCH', body: { status: it.status === 'active' ? 'disabled' : 'active' } }), load)}>
                  {it.status === 'active' ? 'وقّف' : 'فعّل'}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => confirm('حذف نهائي؟') && run(() => api(`/api/admin/content/${it.id}`, { method: 'DELETE' }), load)}>
                  حذف
                </Button>
                </div>
              </li>
            ))}
          </ul>
          {!data.items.length && <EmptyState emoji="🤷" title="ما لقينا إشي" text="جرّب كلمة ثانية أو غيّر الحالة." />}
          <div className="flex justify-center gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              السابق
            </Button>
            <span className="self-center text-sm">
              {page} / {Math.max(1, Math.ceil(data.total / 50))}
            </span>
            <Button size="sm" variant="secondary" disabled={page * 50 >= data.total} onClick={() => setPage((p) => p + 1)}>
              التالي
            </Button>
          </div>
        </>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'تعديل عنصر' : 'عنصر جديد'} wide>
        {edit && (
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              let dataObj: unknown;
              try {
                dataObj = JSON.parse(edit.json);
              } catch {
                return toast.error('JSON غير صالح');
              }
              await run(
                () =>
                  edit.id
                    ? api(`/api/admin/content/${edit.id}`, { method: 'PATCH', body: { category: edit.category, difficulty: edit.difficulty, data: dataObj, status: edit.status } })
                    : api('/api/admin/content', { body: { kind, category: edit.category, difficulty: edit.difficulty, data: dataObj, status: edit.status } }),
                () => {
                  setEdit(null);
                  load();
                },
              );
            }}
          >
            <div className="grid grid-cols-3 gap-2">
              <select className="field" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>
                {cats.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select className="field" value={edit.difficulty} onChange={(e) => setEdit({ ...edit, difficulty: e.target.value })}>
                <option value="easy">سهل</option>
                <option value="medium">متوسط</option>
                <option value="hard">صعب</option>
              </select>
              <select className="field" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                <option value="active">فعّال</option>
                <option value="pending">مراجعة</option>
                <option value="disabled">موقوف</option>
              </select>
            </div>
            <textarea className="field min-h-48 font-mono text-sm" dir="ltr" value={edit.json} onChange={(e) => setEdit({ ...edit, json: e.target.value })} />
            <p className="text-xs text-ink-400">
              أمثلة: {'{"majority":"...","outsider":"..."}'} · {'{"word":"منسف","forbidden":["رز","جميد","لحمة"]}'} · {'{"question":"...","options":["أ","ب","ج","د"],"answer":0}'}
            </p>
            <Button type="submit">احفظ</Button>
          </form>
        )}
      </Modal>
      <ImportModal open={importing} kind={kind} onClose={() => setImporting(false)} onDone={load} />
    </div>
  );
}

function ImportModal({ open, kind, onClose, onDone }: { open: boolean; kind: string; onClose: () => void; onDone: () => void }) {
  const [format, setFormat] = useState<'csv' | 'json' | 'lines'>('csv');
  const [payload, setPayload] = useState('');
  const [status, setStatus] = useState('active');
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <Modal open={open} onClose={onClose} title="استيراد جماعي" wide>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <select className="field w-auto py-2" value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
            <option value="csv">CSV</option>
            <option value="json">JSON</option>
            <option value="lines">سطور (بفاصل |)</option>
          </select>
          <select className="field w-auto py-2" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="active">فعّال مباشرة</option>
            <option value="pending">بانتظار المراجعة</option>
          </select>
          <input ref={fileRef} type="file" accept=".csv,.json,.txt" className="hidden" onChange={async (e) => setPayload(await e.target.files![0].text())} />
          <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
            اختار ملف
          </Button>
        </div>
        <p className="text-xs text-ink-400">CSV للأسئلة: category,difficulty,majority,outsider · للبطاقات: category,difficulty,word,forbidden (ممنوعات بفاصل |) · للتريفيا: category,difficulty,question,options,answer</p>
        <textarea className="field min-h-56 font-mono text-xs" dir="ltr" value={payload} onChange={(e) => setPayload(e.target.value)} />
        {result && <p className="rounded-xl bg-white/5 p-3 text-sm">{result}</p>}
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const body =
                format === 'lines'
                  ? { kind, format: 'json', status, payload: JSON.stringify(linesToItems(kind, payload).map((x) => ({ category: 'custom', difficulty: 'medium', data: x.data }))) }
                  : { kind, format, status, payload };
              const r = await api<{ inserted: number; skipped: number; errorCount: number; total: number; errors: { index: number; message: string }[] }>('/api/admin/content/import', { body, timeoutMs: 120_000 });
              setResult(`من ${r.total}: انضاف ${r.inserted} · مكرر ${r.skipped} · أخطاء ${r.errorCount}${r.errors[0] ? ` (أول خطأ بالصف ${r.errors[0].index + 1}: ${r.errors[0].message})` : ''}`);
              onDone();
            } catch (e) {
              setResult(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          استورد
        </Button>
      </div>
    </Modal>
  );
}

function Images() {
  const [a, setA] = useState<string | null>(null);
  const [b, setB] = useState<string | null>(null);
  const [form, setForm] = useState({ labelA: '', labelB: '', mode: 'normal', category: 'objects' });
  const upload = async (file: File, set: (id: string) => void) => {
    const fd = new FormData();
    fd.append('file', file);
    try {
      const r = await api<{ id: string }>('/api/admin/images', { form: fd, timeoutMs: 60_000 });
      set(r.id);
      toast.success('انرفعت الصورة (مخزنة بشكل خاص)');
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const Slot = ({ id, set, label }: { id: string | null; set: (v: string) => void; label: string }) => (
    <label className="card flex cursor-pointer flex-col items-center gap-2 p-4 text-center">
      <span className="font-bold">{label}</span>
      {id ? <img src={`/api/admin/images/${id}`} alt="" className="aspect-[4/3] w-full rounded-xl object-cover" /> : <span className="grid aspect-[4/3] w-full place-items-center rounded-xl border-3 border-dashed border-ink-600 text-ink-300"><span className="flex flex-col items-center gap-1"><Mascot game="outsider-picture" className="size-20" />اختار صورة</span></span>}
      <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0], set)} />
    </label>
  );
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-300">ارفع صورتين (الأغلبية والبرّا) لتعمل زوج جديد للعبة "مين برا الصورة". الصور بتنعاد معالجتها وبتتخزن بشكل خاص، وما بتوصل للاعبين إلا بروابط مؤقتة.</p>
      <div className="grid max-w-3xl grid-cols-2 gap-3 sm:gap-4">
        <Slot id={a} set={setA} label="صورة الأغلبية (A)" />
        <Slot id={b} set={setB} label="صورة البرّا (B)" />
      </div>
      <div className="grid max-w-3xl gap-3 sm:grid-cols-2">
        <input className="field" placeholder="وصف A" value={form.labelA} onChange={(e) => setForm({ ...form, labelA: e.target.value })} />
        <input className="field" placeholder="وصف B" value={form.labelB} onChange={(e) => setForm({ ...form, labelB: e.target.value })} />
        <select className="field" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
          <option value="normal">عادي (مختلفة)</option>
          <option value="hard">صعب (فرق بسيط)</option>
        </select>
        <input className="field" placeholder="التصنيف (slug)" dir="ltr" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
      </div>
      <Button disabled={!a || !b || !form.labelA || !form.labelB} onClick={() => run(() => api('/api/admin/picture-pairs', { body: { imageA: a, imageB: b, ...form } }), () => { setA(null); setB(null); setForm({ ...form, labelA: '', labelB: '' }); })}>
        أضف الزوج
      </Button>
    </div>
  );
}

interface Poster {
  tmdbId: number;
  type: 'movie' | 'tv';
  path: string;
  title?: string;
}
interface Match {
  tmdbId: number;
  type: 'movie' | 'tv';
  title: string;
  originalTitle: string;
  year: string | null;
  posterPath: string;
}
const CAT_NAMES: Record<string, string> = { cartoons: 'كرتون', movies: 'أفلام', tv: 'مسلسلات وبرامج' };

function TmdbPosters() {
  const [d, load] = useLoad<{ configured: boolean; words: { id: string; category: string; word: string; poster: Poster | null; hasPicture: boolean; suggestedQuery: string | null }[] }>('/api/admin/tmdb/words');
  const [matches, setMatches] = useState<Record<string, { match: Match | null; error?: string; query: string }>>({});
  const [queries, setQueries] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  if (!d) return <Skeleton className="h-64" />;
  if (!d.configured)
    return (
      <div className="card max-w-2xl space-y-2 p-5 text-sm">
        <p className="font-display text-2xl">TMDB مش مفعّل لسا</p>
        <p className="text-ink-300">١. اعمل حساب ببلاش على themoviedb.org ← Settings ← API ← اطلب مفتاح (Developer).</p>
        <p className="text-ink-300">٢. انسخ <b>API Read Access Token</b> (الطويل اللي بيبلّش بـ eyJ).</p>
        <p className="text-ink-300">٣. بـ Render: khabsa ← Environment ← ضيف <code dir="ltr">TMDB_TOKEN</code> والصق المفتاح ← Save. لا تبعته لحدا.</p>
      </div>
    );
  const search = async (ids: string[]) => {
    setBusy(true);
    try {
      for (let i = 0; i < ids.length; i += 30) {
        const items = ids.slice(i, i + 30).map((id) => ({ id, ...(queries[id] ? { query: queries[id] } : {}) }));
        const r = await api<{ results: { id: string; match: Match | null; error?: string; query: string }[] }>('/api/admin/tmdb/search', { body: { items }, timeoutMs: 120_000 });
        setMatches((m) => ({ ...m, ...Object.fromEntries(r.results.map((x) => [x.id, x])) }));
      }
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const apply = (id: string, poster: Poster | null) => run(() => api('/api/admin/tmdb/apply', { body: { id, poster } }), load, poster ? 'انحفظت الصورة' : 'رجعت الرسمة');
  const missing = d.words.filter((w) => !w.poster && w.suggestedQuery).map((w) => w.id);
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-3 p-4 text-sm">
        <span className="text-ink-300">
          اكتب <code dir="ltr">tv:</code> أو <code dir="ltr">movie:</code> قبل الاسم لتدوّر على مسلسلات أو أفلام بس (مثلاً <code dir="ltr">tv:Jinn</code>). 
          {d.words.filter((w) => w.poster).length} من {d.words.length} كلمة إلها صورة TMDB. راجع كل نتيجة قبل ما توافق، البحث أحياناً بيجيب عمل ثاني.
        </span>
        <Button size="sm" className="ms-auto" loading={busy} disabled={!missing.length} onClick={() => void search(missing)}>
          دوّر على الكل ({missing.length})
        </Button>
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {d.words.map((w) => {
          const m = matches[w.id];
          return (
            <li key={w.id} className="card flex gap-3 p-3 text-sm">
              <div className="w-20 shrink-0">
                {w.poster ? (
                  <img src={`/api/admin/tmdb/poster?path=${encodeURIComponent(w.poster.path)}`} alt="" className="aspect-[2/3] w-full rounded-lg object-cover" loading="lazy" />
                ) : m?.match ? (
                  <img src={`/api/admin/tmdb/poster?path=${encodeURIComponent(m.match.posterPath)}`} alt="" className="aspect-[2/3] w-full rounded-lg object-cover opacity-80 ring-2 ring-sun-400" loading="lazy" />
                ) : (
                  <div className="grid aspect-[2/3] place-items-center rounded-lg bg-white/5 text-xs text-ink-500">{w.hasPicture ? 'رسمة' : '—'}</div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="font-bold">
                  {w.word} <span className="chip">{CAT_NAMES[w.category] ?? w.category}</span>
                </p>
                {w.poster ? (
                  <>
                    <p className="text-xs text-lime-400">✓ صورة TMDB: {w.poster.title}</p>
                    <Button size="sm" variant="ghost" onClick={() => apply(w.id, null)}>
                      شيلها (ارجع للرسمة)
                    </Button>
                  </>
                ) : m ? (
                  m.match ? (
                    <>
                      <p className="text-xs text-sun-400">
                        لقينا: {m.match.title} {m.match.originalTitle && m.match.originalTitle !== m.match.title ? `(${m.match.originalTitle})` : ''} {m.match.year ? `· ${m.match.year}` : ''} · {m.match.type === 'tv' ? 'مسلسل' : 'فيلم'}
                      </p>
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => apply(w.id, { tmdbId: m.match!.tmdbId, type: m.match!.type, path: m.match!.posterPath, title: m.match!.title })}>
                          صح، اعتمدها
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setMatches((x) => ({ ...x, [w.id]: { ...x[w.id], match: null, error: 'رفضتها. جرّب اسم ثاني.' } }))}>
                          غلط
                        </Button>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-ink-400">{m.error ?? 'ما لقينا صورة. جرّب اسم ثاني (مثلاً بالإنجليزي).'}</p>
                  )
                ) : null}
                {!w.poster && (
                  <div className="flex gap-2">
                    <input className="field py-1.5 text-xs" placeholder={w.suggestedQuery && w.suggestedQuery !== w.word ? `بحث: ${w.suggestedQuery}` : 'اسم بديل للبحث (اختياري)'} value={queries[w.id] ?? ''} onChange={(e) => setQueries((q) => ({ ...q, [w.id]: e.target.value }))} />
                    <Button size="sm" variant="secondary" disabled={busy} onClick={() => void search([w.id])}>
                      دوّر
                    </Button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <TmdbNotice />
    </div>
  );
}

function Categories() {
  const [d, load] = useLoad<{ categories: { slug: string; name: string; emoji: string; items: number }[] }>('/api/admin/categories');
  const [f, setF] = useState({ slug: '', name: '', emoji: '🎲' });
  return (
    <div className="space-y-4">
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => api('/api/admin/categories', { body: f }), () => { setF({ slug: '', name: '', emoji: '🎲' }); void load(); }); }}>
        <input className="field w-32" placeholder="slug" dir="ltr" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} required pattern="[a-z0-9-]{1,40}" />
        <input className="field w-48" placeholder="الاسم" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        <input className="field w-20" value={f.emoji} onChange={(e) => setF({ ...f, emoji: e.target.value })} />
        <Button type="submit">حفظ</Button>
      </form>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {d?.categories.map((c) => (
          <li key={c.slug} className="card flex items-center gap-2 p-3 text-sm">
            <span className="text-xl">{c.emoji}</span>
            <span className="flex-1">
              {c.name} <span className="text-ink-500" dir="ltr">({c.slug})</span>
            </span>
            <span className="chip">{c.items}</span>
            <button className="rounded-lg px-2 py-1 font-semibold text-ink-200 hover:bg-white/8" onClick={() => setF({ slug: c.slug, name: c.name, emoji: c.emoji })}>
              تعديل
            </button>
            {!c.items && (
              <button className="rounded-lg px-2 py-1 font-semibold text-zing-400 hover:bg-white/8" onClick={() => run(() => api(`/api/admin/categories/${c.slug}`, { method: 'DELETE' }), load)}>
                حذف
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Reports() {
  const [status, setStatus] = useState('open');
  const [d, load] = useLoad<{ reports: Record<string, any>[] }>(`/api/admin/reports?status=${status}`);
  return (
    <div className="space-y-3">
      <select className="field w-auto py-2" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="open">مفتوحة</option>
        <option value="resolved">محلولة</option>
        <option value="dismissed">مرفوضة</option>
      </select>
      {!d ? (
        <Skeleton className="h-40" />
      ) : !d.reports.length ? (
        <EmptyState emoji="😇" title="ما في بلاغات" />
      ) : (
        d.reports.map((r) => (
          <div key={r.id} className="card space-y-2 p-4 text-sm">
            <p>
              <b>{r.reporter_name}</b> بلّغ عن <b>{r.target_name ?? `محتوى (${r.content_kind})`}</b> · {r.reason} {r.room_code && <span className="font-mono">· {r.room_code}</span>}
            </p>
            {r.details && <p className="text-ink-300">{r.details}</p>}
            <p className="text-xs text-ink-500">{new Date(r.created_at).toLocaleString('ar')}</p>
            {status === 'open' && (
              <div className="flex flex-wrap gap-2">
                {r.target_id && !r.target_banned && (
                  <Button size="sm" variant="danger" onClick={() => run(async () => { await api(`/api/admin/users/${r.target_id}`, { method: 'PATCH', body: { banned: true } }); await api(`/api/admin/reports/${r.id}`, { method: 'PATCH', body: { status: 'resolved', resolution: 'banned' } }); }, load)}>
                    أوقف الحساب
                  </Button>
                )}
                {r.content_item_id && (
                  <Button size="sm" variant="danger" onClick={() => run(async () => { await api(`/api/admin/content/${r.content_item_id}`, { method: 'PATCH', body: { status: 'disabled' } }); await api(`/api/admin/reports/${r.id}`, { method: 'PATCH', body: { status: 'resolved', resolution: 'content disabled' } }); }, load)}>
                    أوقف المحتوى
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={() => run(() => api(`/api/admin/reports/${r.id}`, { method: 'PATCH', body: { status: 'resolved' } }), load)}>
                  تم الحل
                </Button>
                <Button size="sm" variant="ghost" onClick={() => run(() => api(`/api/admin/reports/${r.id}`, { method: 'PATCH', body: { status: 'dismissed' } }), load)}>
                  رفض
                </Button>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

function Users() {
  const [q, setQ] = useState('');
  const [d, setD] = useState<{ users: Record<string, any>[] } | null>(null);
  const load = useCallback(() => api<typeof d>(`/api/admin/users?q=${encodeURIComponent(q)}`).then(setD).catch(() => {}), [q]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  return (
    <div className="space-y-3">
      <input className="field max-w-sm" placeholder="بحث بالاسم أو الإيميل" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="space-y-1.5">
        {d?.users.map((u) => (
          <li key={u.id} className="card flex flex-wrap items-center gap-2 p-3 text-sm">
            <Avatar avatar={u.avatar} url={u.avatarUrl} size={40} name={u.displayName} />
            <span className="min-w-[60%] flex-1 truncate sm:min-w-0">
              <b className="text-base">{u.displayName}</b> <span className="text-ink-400" dir="ltr">@{u.username}</span> {u.email && <span className="text-ink-500" dir="ltr">{u.email}</span>}
            </span>
            {u.isGuest && <span className="chip">ضيف</span>}
            {u.role === 'admin' && <span className="chip text-sun-400">أدمن</span>}
            {u.banned && <span className="chip text-zing-400">موقوف</span>}
            <span className="chip">{u.xp} XP</span>
            <Button size="sm" variant="ghost" onClick={() => run(() => api(`/api/admin/users/${u.id}`, { method: 'PATCH', body: { banned: !u.banned } }), load)}>
              {u.banned ? 'فك الإيقاف' : 'أوقف'}
            </Button>
            {!u.isGuest && (
              <Button size="sm" variant="ghost" onClick={() => confirm('تغيير الصلاحية؟') && run(() => api(`/api/admin/users/${u.id}`, { method: 'PATCH', body: { role: u.role === 'admin' ? 'user' : 'admin' } }), load)}>
                {u.role === 'admin' ? 'شيل الأدمن' : 'خلّيه أدمن'}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlatformSettings() {
  const [d, load] = useLoad<{ settings: Record<string, any> }>('/api/admin/settings');
  const [ann, setAnn] = useState<string | null>(null);
  if (!d) return <Skeleton className="h-40" />;
  const s = d.settings;
  const save = (body: Record<string, unknown>) => run(() => api('/api/admin/settings', { method: 'PATCH', body }), load);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section className="card divide-y divide-ink-700 p-5">
      <h2 className="pb-2 font-display text-2xl">اللعب</h2>
      <div className={cx(s.maintenance && 'text-sun-400')}>
      <Toggle label="وضع الصيانة (يمنع إنشاء غرف)" checked={s.maintenance} onChange={(v) => save({ maintenance: v })} />
      {s.maintenance && <p className="pb-2 text-sm font-semibold">الصيانة شغالة: ما حدا بيقدر يعمل غرفة جديدة هلأ.</p>}
      </div>
      <Toggle label="السماح بالدخول كضيف" checked={s.guestAccess} onChange={(v) => save({ guestAccess: v })} />
      <Toggle label="السماح بالغرف العامة" checked={s.allowPublicRooms} onChange={(v) => save({ allowPublicRooms: v })} />
      <Toggle label="الشات مفعّل" checked={s.chatEnabled} onChange={(v) => save({ chatEnabled: v })} />
      <label className="flex items-center justify-between py-2 text-sm">
        أقصى عدد لاعبين بالغرفة
        <input type="number" min={2} max={12} className="field w-24 py-2" defaultValue={s.maxRoomCapacity} onBlur={(e) => save({ maxRoomCapacity: Number(e.target.value) })} />
      </label>
      </section>
      <section className="card space-y-3 p-5">
      <label className="block">
        <span className="font-display text-2xl">إعلان بالرئيسية</span>
        <textarea className="field mt-1" maxLength={300} value={ann ?? s.announcement} onChange={(e) => setAnn(e.target.value)} />
      </label>
      <Button onClick={() => save({ announcement: ann ?? s.announcement })}>احفظ الإعلان</Button>
      </section>
    </div>
  );
}

function Audit() {
  const [d] = useLoad<{ entries: { id: number; action: string; target: string | null; actor: string; created_at: string; details: unknown }[] }>('/api/admin/audit');
  return (
    <ul className="space-y-1 text-sm">
      {d?.entries.map((e) => (
        <li key={e.id} className="flex flex-wrap items-baseline gap-x-2 border-b-2 border-dashed border-ink-700 px-1 py-2">
          <span className="text-ink-500">{new Date(e.created_at).toLocaleString('ar')}</span>
          <b>{e.actor}</b>
          <span className="font-mono text-volt-300" dir="ltr">
            {e.action}
          </span>
          <span className="truncate text-ink-400" dir="ltr">
            {e.target}
          </span>
        </li>
      ))}
      {d && !d.entries.length && <EmptyState emoji="📜" title="السجل فاضي" />}
    </ul>
  );
}
