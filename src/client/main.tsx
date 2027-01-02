import { StrictMode, Suspense, lazy, Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, createHashRouter, Navigate, RouterProvider, useLocation, useParams, type RouteObject } from 'react-router';
import { PAGES } from './lib/mode.ts';
// KHABSA 2.0 type: Alexandria (display, variable weight) + IBM Plex Sans Arabic (text)
import '@fontsource-variable/alexandria/wght.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-500.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-600.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-700.css';
import '@fontsource/ibm-plex-sans-arabic/latin-400.css';
import '@fontsource/ibm-plex-sans-arabic/latin-600.css';
import './styles.css';
import { Layout } from './components/Layout.tsx';
import { Mascot } from './art/index.tsx';
import { Button, Spinner } from './components/ui.tsx';
import { useSession } from './lib/session.ts';
import { initTheme } from './lib/theme.ts';
import { installArabicValidation } from './lib/validation.ts';
import HomePage from './pages/Home.tsx';
import { Sheet } from './ui2/hub.tsx';

const GamesPage = lazy(() => import('./pages/Games.tsx'));
const GameDetailsPage = lazy(() => import('./pages/GameDetails.tsx'));
const CreateRoomPage = lazy(() => import('./pages/CreateRoom.tsx'));
const JoinRoomPage = lazy(() => import('./pages/JoinRoom.tsx'));
const PlayPage = lazy(() => import('./pages/Play.tsx'));
const RoomPage = lazy(() => import('./pages/Room.tsx'));
const ProfilePage = lazy(() => import('./pages/Profile.tsx'));
const SettingsPage = lazy(() => import('./pages/Settings.tsx'));
const AuthPage = lazy(() => import('./pages/Auth.tsx'));
const PacksPage = lazy(() => import('./pages/Packs.tsx'));
const AdminPage = lazy(() => import('./pages/admin/Admin.tsx'));
const PlusPage = lazy(() => import('./pages/Plus.tsx'));
const CharacterCheckPage = lazy(() => import('./pages/CharacterCheck.tsx'));
const CrewPage = lazy(() => import('./pages/Crew.tsx'));
const MePage = lazy(() => import('./pages/Me.tsx'));
const NotFoundPage = lazy(() => import('./pages/NotFound.tsx'));

initTheme();
installArabicValidation();

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error('[ui] crashed', error);
  }
  render() {
    if (this.state.error) {
      const chunk = /dynamically imported module|Failed to fetch|Loading chunk/i.test(this.state.error.message);
      return (
        <div className="mx-auto max-w-md py-20 text-center">
          <Mascot mood="dizzy" className="mx-auto size-40" />
          <h1 className="mt-4 font-display text-3xl">{chunk ? 'صار تحديث أو انقطع النت' : 'صارت خبصة غير متوقعة'}</h1>
          <p className="mt-2 text-ink-300">{chunk ? 'حدّث الصفحة لتحميل آخر نسخة.' : 'جرّب تحدّث الصفحة. إذا ضلت المشكلة بلّغنا.'}</p>
          <Button className="mt-6" onClick={() => location.reload()}>
            تحديث الصفحة
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

const page = (el: ReactNode) => (
  <ErrorBoundary>
    <Suspense fallback={<Spinner label="عم نحمّل..." />}>{el}</Suspense>
  </ErrorBoundary>
);

/** a sheet (create / join / quick match) opens over the play hub: own URL, the hub stays underneath */
const overHub = (title: string, eyebrow: string, el: ReactNode, opts: { wide?: boolean; testId?: string } = {}) =>
  page(
    <>
      <HomePage />
      <Sheet title={title} eyebrow={eyebrow} wide={opts.wide} testId={opts.testId}>
        {el}
      </Sheet>
    </>,
  );
/** old addresses keep working (bookmarks, shared links): they move to their new home */
function Moved({ to }: { to: string }) {
  const { search } = useLocation();
  const params = useParams();
  const target = to.replace(':id', params.id ?? '');
  const merged = target.includes('?') && search ? `${target}&${search.slice(1)}` : target + search;
  return <Navigate to={merged} replace />;
}

const allRoutes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      // الساحة: the play hub, and the sheets over it
      { path: '/', element: page(<HomePage />) },
      { path: '/create', element: overHub('غرفة جديدة', 'الساحة', <CreateRoomPage />, { wide: true, testId: 'sheet-create' }) },
      { path: '/join', element: overHub('ادخل غرفة', 'الساحة', <JoinRoomPage />, { testId: 'sheet-join' }) },
      { path: '/play', element: overHub('لعب سريع', 'غرف عامة', <PlayPage />, { wide: true, testId: 'sheet-play' }) },
      // اكتشف
      { path: '/discover', element: page(<GamesPage />) },
      { path: '/discover/:id', element: page(<GameDetailsPage />) },
      // الشلة
      { path: '/crew', element: page(<CrewPage />) },
      // أنا
      { path: '/me', element: page(<MePage />) },
      { path: '/me/settings', element: page(<SettingsPage />) },
      { path: '/plus', element: page(<PlusPage />) },
      { path: '/u/:username', element: page(<ProfilePage />) },
      // the arena
      { path: '/r/:code', element: page(<RoomPage />) },
      { path: '/packs', element: page(<PacksPage />) },
      { path: '/login', element: page(<AuthPage mode="login" />) },
      { path: '/register', element: page(<AuthPage mode="register" />) },
      { path: '/admin/*', element: page(<AdminPage />) },
      { path: '/characters-check', element: page(<CharacterCheckPage />) },
      // moved
      { path: '/games', element: <Moved to="/discover" /> },
      { path: '/games/:id', element: <Moved to="/discover/:id" /> },
      { path: '/friends', element: <Moved to="/crew" /> },
      { path: '/leaderboard', element: <Moved to="/crew?tab=leaderboard" /> },
      { path: '/achievements', element: <Moved to="/me?tab=achievements" /> },
      { path: '/settings', element: <Moved to="/me/settings" /> },
      { path: '*', element: page(<NotFoundPage />) },
    ],
  },
];

// GitHub Pages edition: no server, so account/social/admin pages are left out,
// and a hash router is used because static hosting has no SPA fallback.
const SERVER_ONLY = ['/plus', '/play', '/u/:username', '/crew', '/me', '/friends', '/leaderboard', '/achievements', '/packs', '/login', '/register', '/admin/*'];
const routes: RouteObject[] = PAGES
  ? allRoutes.map((r) => ({ ...r, children: r.children?.filter((c) => !SERVER_ONLY.includes(c.path ?? '')) }) as RouteObject)
  : allRoutes;
const router = PAGES ? createHashRouter(routes) : createBrowserRouter(routes);

void useSession.getState().load();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <RouterProvider router={router} />
    </ErrorBoundary>
  </StrictMode>,
);
