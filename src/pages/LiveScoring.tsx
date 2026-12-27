import { ArrowLeft, CalendarX, Construction, RefreshCw } from 'lucide-react';
import React from 'react';
import { Link, useParams, useSearchParams } from 'react-router';

import { LiveMatchView } from '@/components/live-scoring/LiveMatchView';
import SeoHead from '@/components/seo/SeoHead';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { useCanScoreMatch } from '@/hooks/live-scoring/useCanScoreMatch';
import { useLiveMatch } from '@/hooks/live-scoring/useLiveMatch';
import { useLiveMatchRealtime } from '@/hooks/live-scoring/useLiveMatchRealtime';
import { NotFoundError } from '@/types/errors';

const LiveScoring: React.FC = () => {
  const { matchId } = useParams<{ matchId: string }>();
  // Opt-in by link only, for the two-phone test. The normal page is unchanged.
  const [searchParams] = useSearchParams();
  const steadyEntry = searchParams.get('entry') === 'steady';
  const { bundle, derived, isLoading, isFetching, error, isNotEnabled, refetch } =
    useLiveMatch(matchId);
  const { status: realtimeStatus } = useLiveMatchRealtime(matchId);
  const { canScore, isAdmin, isLoading: isPermissionLoading } = useCanScoreMatch(bundle?.match);

  // Every branch below owns a level-1 heading, because every one of them is the
  // whole page: the success branch has its own inside LiveMatchView, the empty
  // states promote their title with `titleAs`, and the loading branch carries a
  // hidden one of its own. It is how a screen-reader user is told where they
  // have landed — RouteAnnouncer skips the first render, so a deep link or a
  // refresh onto a failed load is announced by nothing else. Audit Q12 / X-08.
  let content: React.ReactNode;
  // `isFetching && !bundle`: a Try again after a failed first load shows the
  // loading screen again, so the press visibly does something.
  if (isLoading || isPermissionLoading || (isFetching && !bundle)) {
    content = (
      <>
        <h1 className="sr-only">Live scoring</h1>
        <LoadingState message="Loading match…" variant="section" size="lg" />
      </>
    );
  } else if (isNotEnabled) {
    content = (
      <EmptyState
        icon={Construction}
        title="Live scoring is not enabled yet"
        titleAs="h1"
        description="The database update for live scoring has not been applied. Check back soon."
      />
    );
  } else if (error instanceof NotFoundError) {
    content = (
      <EmptyState
        icon={CalendarX}
        title="Match not found"
        titleAs="h1"
        description="This match does not exist or was removed from the schedule."
      />
    );
    // `!bundle`, not just `error`: a background refetch that fails after a good
    // load keeps the bundle and sets the error beside it. Realtime invalidates
    // this query on nearly every match event, so one blip on venue wifi would
    // otherwise replace a working scoring panel — and every control on it — with
    // an error card mid-match. The screen below is for a cold open that failed,
    // which is what the spec reserves it for. Same distinction `useTimeslots`
    // draws with `hasData`.
  } else if (!bundle || !derived) {
    content = (
      <EmptyState
        icon={CalendarX}
        title="Could not load the match"
        titleAs="h1"
        description="Something went wrong loading live scoring. Please try again."
        actions={[
          {
            label: 'Try again',
            icon: RefreshCw,
            onClick: () => {
              refetch().catch(() => undefined);
            },
          },
        ]}
      />
    );
  } else if (!bundle.match.team1_id || !bundle.match.team2_id) {
    content = (
      <EmptyState
        icon={CalendarX}
        title="Teams not set"
        titleAs="h1"
        description="Live scoring opens once both teams are assigned to this match."
      />
    );
  } else {
    content = (
      <LiveMatchView
        matchId={bundle.match.id}
        bundle={bundle}
        derived={derived}
        canScore={canScore}
        isAdmin={isAdmin}
        realtimeStatus={realtimeStatus}
        steadyEntry={steadyEntry}
      />
    );
  }

  return (
    // Paper ground (src/styles/paper.css, "Live scoring").
    <div className="paper-ground paper-live">
      <section className="container mx-auto max-w-lg px-4 pb-24 pt-4">
        <SeoHead
          title="Live Match Scoring | 717REC"
          description="Follow and score a 717REC cornhole match live, game by game."
          path={`/matches/${matchId ?? ''}/live`}
        />
        <Link
          to="/schedule"
          className="mb-3 inline-flex min-h-[44px] items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Schedule
        </Link>
        {steadyEntry && (
          <p className="mb-3 border border-dashed border-foreground px-3 py-1 text-xs">
            Test version of score entry. Saved rounds are real.{' '}
            <Link
              to={`/matches/${matchId ?? ''}/live`}
              replace
              className="inline-flex min-h-[44px] items-center font-semibold underline underline-offset-4"
            >
              Use the normal version
            </Link>
          </p>
        )}
        {content}
      </section>
    </div>
  );
};

export default LiveScoring;
