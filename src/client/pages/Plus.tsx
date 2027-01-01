import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Check, Crown, Gamepad2, Palette, Sparkles, SlidersHorizontal, Users } from 'lucide-react';
import { PLUS_PLANS, type PlusPlanId, type PlusState } from '../../shared/plus.ts';
import { Button, PageTitle, Skeleton, cx, toast } from '../components/ui.tsx';
import { api, errorText } from '../lib/api.ts';
import { useSession } from '../lib/session.ts';

/** `soon`: announced, not released yet (shown as such, never as if it worked already) */
const BENEFITS = [
  { icon: Users, t: 'غرفتك بتفتح للشلة كلها', d: 'إذا إنت المضيف، أصحابك بيلعبوا ألعاب PLUS معك بدون اشتراك.', soon: false },
  { icon: Gamepad2, t: 'ألعاب PLUS حصرية', d: 'ألعاب جديدة للمشتركين. كل الألعاب الموجودة بتضل ببلاش للكل.', soon: true },
  { icon: Palette, t: 'ثيمات وتصاميم خاصة', d: 'أشكال وألوان للغرفة والشخصيات.', soon: true },
  { icon: Sparkles, t: 'حركات وتأثيرات مميزة', d: 'احتفالات وتأثيرات إضافية بالغرفة.', soon: true },
  { icon: SlidersHorizontal, t: 'تخصيص متقدم للغرفة', d: 'إعدادات أكثر للمضيف.', soon: true },
];

const STATUS_TEXT: Record<string, string> = {
  active: 'فعّال',
  canceled: 'ملغي (شغّال لآخر المدة)',
  payment_failed: 'فشل التجديد (شغّال لآخر المدة)',
  expired: 'منتهي',
  pending: 'بانتظار الدفع',
};
const RETURN_TEXT: Record<string, string> = {
  paid: 'تم الدفع، أهلاً بـ PLUS! 👑',
  pending: 'الدفع لسا ما اكتمل. إذا دفعت، بيتفعّل اشتراكك خلال دقايق.',
  failed: 'ما اكتمل الدفع وما انسحب منك شي. جرّب مرة ثانية.',
  unknown: 'ما قدرنا نتأكد من الدفع هلأ. إذا انسحب المبلغ بيتفعّل اشتراكك تلقائياً.',
};
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ar-JO', { year: 'numeric', month: 'long', day: 'numeric' }) : '—');
const money = (n: number, c: string) => `${n.toFixed(2)} ${c === 'JOD' ? 'دينار' : c}`;

/** KHABSA PLUS: plans, the player's subscription (status, renewal, cancel) and payment history. Payments are verified on the server. */
export default function PlusPage() {
  const user = useSession((s) => s.user);
  const [st, setSt] = useState<PlusState | null>(null);
  const [busy, setBusy] = useState<PlusPlanId | 'cancel' | null>(null);
  const [params, setParams] = useSearchParams();

  const load = () =>
    api<PlusState>('/api/plus')
      .then(setSt)
      .catch((e) => toast.error(errorText(e)));
  useEffect(() => {
    void load();
  }, [user?.id]);
  useEffect(() => {
    const s = params.get('status');
    if (!s) return;
    (s === 'paid' ? toast.success : s === 'failed' ? toast.error : toast.info)(RETURN_TEXT[s] ?? RETURN_TEXT.unknown);
    params.delete('status');
    setParams(params, { replace: true });
  }, [params, setParams]);

  const buy = async (plan: PlusPlanId) => {
    setBusy(plan);
    try {
      const r = await api<{ url: string }>('/api/plus/checkout', { body: { plan } });
      // MyFatoorah's own payment page: the card is entered there, never here
      window.location.assign(r.url);
    } catch (e) {
      toast.error(errorText(e));
      setBusy(null);
    }
  };
  const cancel = async () => {
    if (!confirm('بدك توقف التجديد التلقائي؟ اشتراكك بيضل شغّال لآخر المدة المدفوعة.')) return;
    setBusy('cancel');
    try {
      setSt(await api<PlusState>('/api/plus/cancel', { body: {} }));
      toast.success('انلغى التجديد. PLUS شغّال لآخر المدة.');
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const sub = st?.subscription;
  const registered = !!user && !user.isGuest;
  return (
    <div className="mx-auto max-w-5xl" data-testid="plus-page">
      <PageTitle title="خبصة PLUS" emoji="🏆" subtitle="ادعم خبصة وافتح ألعاب وميزات جديدة... والشلة بتلعب معك ببلاش" />

      {st && st.active && sub && (
        <section className="stage mb-6 rounded-[var(--radius-tile)] p-6" style={{ ['--game' as string]: '#ffc23d' }} data-testid="plus-status">
          <p className="flex items-center gap-2 font-display text-3xl">
            <Crown className="size-7 text-gold-300" aria-hidden /> إنت مشترك بـ PLUS
          </p>
          <p className="mt-2 text-ink-200">
            الخطة: <b>{PLUS_PLANS[sub.plan].name}</b> · الحالة: <b data-testid="plus-state">{STATUS_TEXT[sub.status]}</b>
          </p>
          <p className="mt-1 text-ink-300">
            {sub.autoRenew ? 'بيتجدد تلقائياً بتاريخ' : 'شغّال لحد'} <b>{date(sub.periodEnd)}</b>
          </p>
          {sub.autoRenew && (
            <Button className="mt-4" variant="secondary" loading={busy === 'cancel'} onClick={() => void cancel()} data-testid="plus-cancel">
              إلغاء التجديد التلقائي
            </Button>
          )}
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {(st?.plans ?? Object.values(PLUS_PLANS)).map((p) => {
          const best = p.id === 'monthly';
          return (
            <section key={p.id} className={cx('card relative overflow-hidden p-6', best && 'ring-2 ring-brand-400')} data-testid={`plan-${p.id}`}>
              {best && <span className="absolute end-4 top-4 rounded-full bg-grad-brand px-3 py-1 text-xs font-bold text-[#fff]">أوفر</span>}
              <h2 className="font-display text-3xl">{p.name}</h2>
              <p className="mt-2">
                <span className="font-display text-5xl text-ink-100">{p.price.toFixed(2)}</span> <span className="text-ink-300">دينار / {p.id === 'weekly' ? 'أسبوع' : 'شهر'}</span>
              </p>
              <p className="mt-1 text-sm text-ink-400">{st?.autoRenewSupported === false ? 'دفعة لمدة وحدة (التجديد يدوي)' : 'بيتجدد تلقائياً، وبتقدر تلغي أي وقت'}</p>
              {!st ? (
                <Skeleton className="mt-5 h-11 w-full" />
              ) : !st.available ? (
                <p className="mt-5 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm text-ink-300" data-testid="plus-unavailable">
                  الاشتراك مش متاح للبيع حالياً.
                </p>
              ) : !registered ? (
                <Link to="/register" className="mt-5 block">
                  <Button className="w-full" variant="secondary">سجّل حساب لتشترك</Button>
                </Link>
              ) : st.active && sub?.autoRenew ? (
                <p className="mt-5 text-sm text-lime-300">اشتراكك فعّال.</p>
              ) : (
                <Button className="mt-5 w-full" loading={busy === p.id} disabled={!!busy} onClick={() => void buy(p.id)} data-testid={`buy-${p.id}`}>
                  اشترك {p.name}
                </Button>
              )}
            </section>
          );
        })}
      </div>

      <section className="mt-10">
        <h2 className="mb-4 font-display text-3xl">شو بتاخذ مع PLUS؟</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {BENEFITS.map((b) => (
            <li key={b.t} className="card flex gap-3 p-4">
              <b.icon className="size-6 shrink-0 text-brand-300" aria-hidden />
              <span>
                <span className="flex items-center gap-2 font-bold text-ink-100">
                  {b.t}
                  {b.soon && <span className="chip px-2 py-0.5 text-[11px] text-volt-300">قريباً</span>}
                </span>
                <span className="text-sm text-ink-300">{b.d}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 flex items-center gap-2 text-sm text-ink-400">
          <Check className="size-4 text-lime-300" aria-hidden /> الدفع عن طريق MyFatoorah. ما بنشوف ولا بنخزّن بيانات بطاقتك.
        </p>
      </section>

      {!!st?.payments.length && (
        <section className="card mt-10 p-5" data-testid="plus-history">
          <h2 className="mb-3 font-display text-2xl">سجل الدفعات</h2>
          <ul className="divide-y divide-white/[0.08]">
            {st.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span className="text-ink-200">{p.kind === 'initial' ? 'اشتراك' : 'تجديد'} · {date(p.paidAt ?? p.createdAt)}</span>
                <span className="font-bold tabular-nums">{money(p.amount, p.currency)}</span>
                <span className={cx('chip', p.status === 'paid' ? 'text-lime-300' : p.status === 'failed' ? 'text-zing-300' : 'text-ink-300')}>
                  {p.status === 'paid' ? 'مدفوع' : p.status === 'failed' ? 'فشل' : p.status === 'canceled' ? 'ملغي' : 'بالانتظار'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
