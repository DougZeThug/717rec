import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LazyMotion, MotionConfig } from 'framer-motion';
import React, { lazy, Suspense, useEffect, useRef } from 'react';
import { HelmetProvider } from 'react-helmet-async';
import {
  createBrowserRouter,
  createRoutesFromElements,
  Navigate,
  Outlet,
  Route,
  RouterProvider,
  useLocation,
} from 'react-router';

import { LoadingState } from '@/components/ui/loading-state';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AuthProvider } from '@/contexts/AuthContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { handleMutationError, handleQueryError } from '@/hooks/queryErrorToast';
import { useFirstPartyPageview } from '@/hooks/useFirstPartyPageview';
import { useLazyRef } from '@/hooks/useLazyRef';
import { loadMotionFeatures } from '@/lib/motionFeaturesLoaded';
import { loadAnalyticsScript, trackPageView } from '@/utils/analytics';
import { routeLog } from '@/utils/logger';
import { getPageViewTitle } from '@/utils/routeName';
import { prefetchRoute, preloadCoreRoutes, registerRoutePrefetchers } from '@/utils/routePrefetch';
import { metrics } from '@/utils/sentry';
import { loadInstallScript, loadInstallScriptForSpecialLink } from '@/utils/thirdPartyScripts';

import { RouteAnnouncer } from './components/a11y/RouteAnnouncer';
import { RouteFocusManager } from './components/a11y/RouteFocusManager';
import { RouteTitleFallback } from './components/a11y/RouteTitleFallback';
import { ScrollToTop } from './components/a11y/ScrollToTop';
import ProtectedAdminRoute from './components/auth/ProtectedAdminRoute';
import { ErrorBoundary } from './components/ErrorBoundary';
import Footer from './components/layout/Footer';
import Navbar from './components/layout/Navbar';
import { OfflineBanner } from './components/layout/OfflineBanner';
import AppNavigation from './components/navigation/AppNavigation';
import { UnsavedWorkBlocker } from './components/navigation/UnsavedWorkBlocker';
import { RouteErrorBoundary } from './components/RouteErrorBoundary';

// A push message or a shared install link needs the install service at once.
// Every other visit loads it later, in PreloadAfterFirstPage.
loadInstallScriptForSpecialLink();

// One loader per page that has a nav link. The lazy line below and the prefetch
// map further down share it, so both ask for the same chunk.
const loadIndex = () => import('./pages/Index');
const loadTeamsPage = () => import('./pages/TeamsPage');
const loadSchedule = () => import('./pages/Schedule');
const loadStats = () => import('./pages/Stats');
const loadPlayoffs = () => import('./pages/Playoffs');
const loadHistory = () => import('./pages/History');
const loadCompare = () => import('./pages/Compare');
const loadInsights = () => import('./pages/Insights');
const loadMessageBoard = () => import('./pages/MessageBoard');
const loadHelp = () => import('./pages/Help');
const loadContact = () => import('./pages/Contact');
const loadAdminDashboard = () => import('./pages/AdminDashboard');
const loadAuth = () => import('./pages/Auth');

// Lazy load all page components
const Index = lazy(loadIndex);
const Help = lazy(loadHelp);
const TeamsPage = lazy(loadTeamsPage);
const TeamDetails = lazy(() => import('./pages/TeamDetails'));
const RecapEdition = lazy(() => import('./pages/RecapEdition'));
const Schedule = lazy(loadSchedule);
const Stats = lazy(loadStats);
const Playoffs = lazy(loadPlayoffs);
const History = lazy(loadHistory);
const AdminDashboard = lazy(loadAdminDashboard);
const Auth = lazy(loadAuth);
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const ProfileSetup = lazy(() => import('./pages/ProfileSetup'));
const MessageBoard = lazy(loadMessageBoard);
const MyTeam = lazy(() => import('./pages/MyTeam'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Contact = lazy(loadContact);
const Join = lazy(() => import('./pages/Join'));
const LiveBlindDraw = lazy(() => import('./pages/LiveBlindDraw'));
const Compare = lazy(loadCompare);
const Insights = lazy(loadInsights);
const PlayoffBracketE2EProof = lazy(() => import('./components/playoffs/PlayoffBracketE2EProof'));
const LiveScoring = lazy(() => import('./pages/LiveScoring'));
const OAuthConsent = lazy(() => import('./pages/OAuthConsent'));

// Hand the nav-link routes to the prefetch util, once, before the first render.
registerRoutePrefetchers({
  '/': loadIndex,
  '/teams': loadTeamsPage,
  '/schedule': loadSchedule,
  '/stats': loadStats,
  '/playoffs': loadPlayoffs,
  '/history': loadHistory,
  '/compare': loadCompare,
  '/insights': loadInsights,
  '/message-board': loadMessageBoard,
  '/help': loadHelp,
  '/contact': loadContact,
  '/admin': loadAdminDashboard,
  '/auth': loadAuth,
});

// Ask for the open page's code now, while the app starts up, instead of when
// React first draws the page. On a slow phone that first draw came about half
// a second after this module ran (measured on Standings, 4x CPU, Slow 4G). The
// lazy page then finds the same import already under way. Paths with no
// loader (a team page, an admin tab) are left to the router.
prefetchRoute(window.location.pathname);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
    },
  },
  queryCache: new QueryCache({ onError: handleQueryError }),
  // Both handlers live in queryErrorToast.ts: inline here they could not be
  // reached by a test without importing this module and every lazy page with it.
  mutationCache: new MutationCache({ onError: handleMutationError }),
});

/** Analytics and the install service. Each loader adds its script only once. */
const loadThirdPartyScripts = () => {
  loadAnalyticsScript();
  loadInstallScript();
};

// The longest the two scripts wait when the first page's code never arrives, so
// that the page below never gets to start them.
const THIRD_PARTY_LIMIT_MS = 15_000;

/**
 * Mounts beside the page inside its Suspense boundary, so its effect runs only
 * once the page's code has arrived and the page has drawn (and started its
 * queries). The preload then waits for those queries before it fetches the
 * light pages' code, then the analytics and install scripts. It mounts once,
 * with the layout, so it runs once.
 */
const PreloadAfterFirstPage = () => {
  useEffect(() => {
    preloadCoreRoutes(() => queryClient.isFetching() === 0, loadThirdPartyScripts);
  }, []);
  return null;
};

/**
 * The `<main>` landmark and the page boundary inside it. A separate component
 * so the layout above stays shallow; the markup is the same.
 */
const MainRegion = ({
  mainRef,
  pathname,
}: {
  mainRef: React.RefObject<HTMLElement | null>;
  pathname: string;
}) => (
  <main ref={mainRef} id="main-content" tabIndex={-1} className="grow focus:outline-hidden">
    {/* Above the Suspense, not inside a route.
        A page whose code fails to download rejects the lazy import, and
        React re-throws that from the Suspense boundary's own position —
        so the per-route boundaries below are not in its path and the
        app-level one catches it instead, taking the header with it.
        That was the dead end in UX audit X-12. A boundary here keeps
        the header and hands a failed download to ChunkLoadRecovery. */}
    {/* resetKey: this instance never unmounts, so without it one
        failed download latched the recovery panel on for the whole
        visit. Not `key`, which would remount Suspense and the whole
        page subtree on every navigation to fix a state that is rare. */}
    <RouteErrorBoundary routeName="this page" resetKey={pathname}>
      <Suspense
        fallback={
          // The outer min-h-screen pushes the footer below the fold while the
          // page's code loads. With only the 60vh box the footer painted on
          // screen, then jumped down when the page arrived (layout shift).
          // The inner box keeps the spinner where it was.
          <div className="min-h-screen">
            <div className="flex items-center justify-center min-h-[60vh] py-8">
              <LoadingState message="Loading page..." size="lg" />
            </div>
          </div>
        }
      >
        <Outlet />
        <RouteFocusManager mainRef={mainRef} />
        <PreloadAfterFirstPage />
      </Suspense>
    </RouteErrorBoundary>
  </main>
);

/** The page frame: header, offline banner, page area, tab bar and footer. */
const AppShell = ({
  mainRef,
  pathname,
}: {
  mainRef: React.RefObject<HTMLElement | null>;
  pathname: string;
}) => (
  <div className="flex flex-col min-h-screen supports-[height:100dvh]:min-h-dvh overflow-x-clip">
    <Navbar />
    {/* Under the header and in normal flow, never sticky: if the header is
      ever made sticky (it is not today, see Navbar), a second sticky bar
      would slide beneath it. See the same note on the admin phone menu.
      `overflow-x-clip` on this shell, not `hidden`: `hidden` also turns
      the box into a scroll container, and no `sticky` bar below it can
      stick to the page while that is so. */}
    <OfflineBanner />
    {/* Grows to fill the frame so <main>'s own `grow` works and the footer
        sits at the bottom of the screen on a short page. `isolate` keeps the
        page's own z-index layers below the tab bar and header, as the old
        fade-in wrapper (a stacking context) did. */}
    <div className="relative isolate flex grow flex-col">
      <MainRegion mainRef={mainRef} pathname={pathname} />
    </div>
    <AppNavigation />
    <Footer />
  </div>
);

/**
 * The shell every page renders inside: the header, the page area, the
 * phone tab bar and the footer, with the matched page in the `<Outlet />`.
 *
 * It is the router's one layout route rather than a component wrapped around
 * `<Routes>`, because a data router is what makes `useBlocker` available — and
 * that is the only thing that can stop the browser's Back button throwing away
 * unsaved work. See `UnsavedWorkBlocker` below.
 *
 * `AuthProvider` sits here rather than above the router: the router is built
 * once, outside React, so it cannot read context from a component above it.
 * Nothing in `AuthProvider` touches the router, so the move is a no-op.
 */
const AppLayout = () => {
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  // First-party pageview beacon (fires per route change, PWA-safe)
  useFirstPartyPageview();

  useEffect(() => {
    const timer = setTimeout(loadThirdPartyScripts, THIRD_PARTY_LIMIT_MS);
    return () => clearTimeout(timer);
  }, []);

  // Alias to a local to avoid the 'location.*' mutable-global heuristic.
  const pathname = location.pathname;

  // Log every route change, track page views, and count the view in Sentry.
  //
  // There is deliberately no timing here. A `page_load_time` distribution used
  // to sit beside the counter, measuring from a timestamp that was only reset
  // after the metric had already been sent -- so each sample was how long the
  // reader had spent on the page they just left, labelled with the page they
  // had just arrived at. Nothing read it, and it could not have measured a page
  // load anyway: this effect belongs to the layout route, above the Suspense
  // boundary, and every page is lazy, so it runs before the page's code has
  // even been fetched. A wrong number that looks authoritative is worse than no
  // number, so it was removed rather than reordered.
  useEffect(() => {
    routeLog(`Navigating to: ${pathname}`);
    trackPageView(pathname, getPageViewTitle(pathname));

    metrics.count('page_view', 1, { route: pathname });
  }, [pathname]);

  return (
    <AuthProvider>
      <NavigationProvider>
        <RouteAnnouncer />
        <RouteTitleFallback />
        <ScrollToTop />
        <UnsavedWorkBlocker />
        <AppShell mainRef={mainRef} pathname={pathname} />
      </NavigationProvider>
    </AuthProvider>
  );
};

/**
 * Every page, inside the one layout route.
 *
 * Kept as JSX through `createRoutesFromElements` rather than rewritten as route
 * objects. Two tests read this file as text and pick the paths out of the route
 * attributes with a regex — `routeReachability.test.ts` and `routeName.test.ts`
 * — and object routes would leave both matching nothing. (Which is also why no
 * comment in this file may spell one of those attributes out: the regex cannot
 * tell prose from markup, and a made-up path in a comment becomes a made-up
 * route.) The DEV-only route below likewise stays a plain `&&`, because React
 * Router skips a `false` child.
 */
const appRoutes = (
  <Route element={<AppLayout />}>
    <Route
      path="/"
      element={
        <RouteErrorBoundary routeName="Home">
          <Index />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/teams"
      element={
        <RouteErrorBoundary routeName="Teams">
          <TeamsPage />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/teams/:teamId"
      element={
        <RouteErrorBoundary routeName="Team Details">
          <TeamDetails />
        </RouteErrorBoundary>
      }
    />
    {/*
      Registered as a whole segment, not `/recap/:seasonSlug/week-:n`. React
      Router dynamic segments cannot be partial, so that form matches nothing.
      The page parses `week-6` itself; the public address is unchanged.
    */}
    <Route
      path="/recap/:seasonSlug/:week"
      element={
        <RouteErrorBoundary routeName="Weekly Recap">
          <RecapEdition />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/schedule"
      element={
        <RouteErrorBoundary routeName="Schedule">
          <Schedule />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/stats"
      element={
        <RouteErrorBoundary routeName="Standings">
          <Stats />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/playoffs"
      element={
        <RouteErrorBoundary routeName="Playoffs">
          <Playoffs />
        </RouteErrorBoundary>
      }
    />
    {import.meta.env.DEV && (
      <Route
        path="/playoffs/e2e-bracket-proof"
        element={
          <RouteErrorBoundary routeName="Playoff Bracket E2E Proof">
            <PlayoffBracketE2EProof />
          </RouteErrorBoundary>
        }
      />
    )}
    <Route
      path="/history"
      element={
        <RouteErrorBoundary routeName="History">
          <History />
        </RouteErrorBoundary>
      }
    />
    {/* This was a page nothing linked to, duplicating a section
    that lives inside the admin console. The guard stays so a
    signed-out visitor still lands on /auth, not /admin.
    `/admin/notifications` needs no redirect of its own: it is
    now the real address of the Notifications section. */}
    <Route
      path="/timeslots"
      element={
        <ProtectedAdminRoute>
          <Navigate to="/admin/timeslots" replace />
        </ProtectedAdminRoute>
      }
    />
    {/* Bare /admin reopens the last section; /admin/:section is the
    shareable address of one. Both render the same page. */}
    <Route
      path="/admin"
      element={
        <ProtectedAdminRoute>
          <RouteErrorBoundary routeName="Admin Dashboard">
            <AdminDashboard />
          </RouteErrorBoundary>
        </ProtectedAdminRoute>
      }
    />
    <Route
      path="/admin/:section"
      element={
        <ProtectedAdminRoute>
          <RouteErrorBoundary routeName="Admin Dashboard">
            <AdminDashboard />
          </RouteErrorBoundary>
        </ProtectedAdminRoute>
      }
    />
    <Route
      path="/auth"
      element={
        <RouteErrorBoundary routeName="Sign In">
          <Auth />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/forgot-password"
      element={
        <RouteErrorBoundary routeName="Forgot Password">
          <ForgotPassword />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/reset-password"
      element={
        <RouteErrorBoundary routeName="Reset Password">
          <ResetPassword />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/setup-profile"
      element={
        <RouteErrorBoundary routeName="Profile Setup">
          <ProfileSetup />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/message-board"
      element={
        <RouteErrorBoundary routeName="Message Board">
          <MessageBoard />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/my-team"
      element={
        <RouteErrorBoundary routeName="My Team">
          <MyTeam />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/help"
      element={
        <RouteErrorBoundary routeName="Help">
          <Help />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/contact"
      element={
        <RouteErrorBoundary routeName="Contact">
          <Contact />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/compare"
      element={
        <RouteErrorBoundary routeName="Compare">
          <Compare />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/live"
      element={
        <RouteErrorBoundary routeName="Live Blind Draw">
          <LiveBlindDraw />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/join"
      element={
        <RouteErrorBoundary routeName="Join the League">
          <Join />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/insights"
      element={
        <RouteErrorBoundary routeName="Insights">
          <Insights />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/matches/:matchId/live"
      element={
        <RouteErrorBoundary routeName="Live Scoring">
          <LiveScoring />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="/oauth/consent"
      element={
        <RouteErrorBoundary routeName="OAuth Consent">
          <OAuthConsent />
        </RouteErrorBoundary>
      }
    />
    <Route
      path="*"
      element={
        <RouteErrorBoundary routeName="Page Not Found">
          <NotFound />
        </RouteErrorBoundary>
      }
    />
  </Route>
);

/**
 * Built per `<App />` rather than once at module scope.
 *
 * A data router reads the address when it is created. `admin-gating.test.tsx`
 * renders the app four times, seeding a different address each time, so one
 * shared router would answer every case with the first one's address.
 * Production mounts `<App />` once, so there is no difference there.
 */
const createAppRouter = () => createBrowserRouter(createRoutesFromElements(appRoutes));

/**
 * framer-motion setup.
 *
 * `LazyMotion` keeps the bundle small by loading only DOM animation features,
 * and loads them after the first draw, in a lazy chunk, with one retry
 * (src/lib/motionFeaturesLoaded.ts). `reducedMotion="user"` makes every
 * framer-motion animation honour the operating system's reduce-motion setting;
 * CSS animation is handled by the block at the end of `src/index.css`.
 */
const MotionProviders = ({ children }: { children: React.ReactNode }) => (
  <LazyMotion features={loadMotionFeatures}>
    <MotionConfig reducedMotion="user">{children}</MotionConfig>
  </LazyMotion>
);

/** The tooltip provider, the toaster and the router, innermost in the provider chain. */
const AppRouter = ({ router }: { router: ReturnType<typeof createAppRouter> }) => (
  <TooltipProvider>
    <Toaster />
    <RouterProvider router={router} />
  </TooltipProvider>
);

/** The query client and the motion settings around the router. */
const DataAndMotionProviders = ({ router }: { router: ReturnType<typeof createAppRouter> }) => (
  <QueryClientProvider client={queryClient}>
    <MotionProviders>
      <AppRouter router={router} />
    </MotionProviders>
  </QueryClientProvider>
);

/** Provides top-level app providers and the router. */
const App = () => {
  const router = useLazyRef(createAppRouter).current;

  return (
    <ErrorBoundary>
      <HelmetProvider>
        <DataAndMotionProviders router={router} />
      </HelmetProvider>
    </ErrorBoundary>
  );
};

export default App;
