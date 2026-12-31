import { Link } from 'react-router';
import { Mascot } from '../art/index.tsx';

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <Mascot mood="dizzy" className="mx-auto size-44" />
      <p className="font-display text-8xl leading-none text-gradient">404</p>
      <h1 className="mt-2 font-display text-3xl">ضعنا بالخبصة!</h1>
      <p className="mt-2 text-ink-300">هالصفحة مش موجودة. يمكن الرابط غلط أو انشال.</p>
      <Link to="/" className="mt-6 inline-flex h-11 min-h-10 items-center justify-center rounded-xl bg-brand-500 px-5 font-semibold text-[#fff] shadow-[var(--shadow-raise)] hover:brightness-110">
        ارجع للرئيسية
      </Link>
    </div>
  );
}
