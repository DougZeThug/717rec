import { ClipboardList, Eye, Radio } from 'lucide-react';
import React from 'react';

import { MatchRecapDialog } from '@/components/live-scoring/MatchRecapDialog';
import { TransitionLink } from '@/components/transitions/TransitionLink';
import { Match } from '@/types';
import { leagueNightKey, leagueTodayKey } from '@/utils/leagueNight';
import {
  AWAITING_CONFIRMATION,
  formatGameWins,
  type LiveProgress,
} from '@/utils/liveScoring/liveProgress';
import { isMatchOpenForScoring } from '@/utils/matchStatus';

// 44px tall, like every other button: these two were 40px.
const ctaClasses =
  'flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-colors';

interface MatchCardCtasProps {
  match: Match;
  isCompleted: boolean;
  canScore: boolean;
  /** True while the scorer check is still loading; nothing is offered until it answers. */
  isScoringAccessLoading?: boolean;
  team1Name: string;
  team2Name: string;
  liveScoredMatchIds?: ReadonlySet<string>;
  /** How far live scoring is with an open match. Missing: nobody started it. */
  liveProgress?: LiveProgress;
  /** The score row above already prints the live games and their state. */
  isLiveScoreShown?: boolean;
}

type LiveScoringLinkProps = Pick<
  MatchCardCtasProps,
  'match' | 'team1Name' | 'team2Name' | 'liveProgress' | 'isLiveScoreShown'
>;

/** A scorer's link: start, resume, or see the games that wait for an admin. */
const LiveScoringLink: React.FC<LiveScoringLinkProps> = ({
  match,
  team1Name,
  team2Name,
  liveProgress,
  isLiveScoreShown,
}) => {
  const teams = `${team1Name} vs ${team2Name}`;
  const to = `/matches/${match.id}/live`;

  if (liveProgress?.isDecided) {
    const games = formatGameWins(liveProgress, match.team1Id, match.team2Id);
    const provisional = `${games} · ${AWAITING_CONFIRMATION}`;
    // The score is said once: here only when the score row does not have it.
    const label = isLiveScoreShown ? 'View games' : provisional;
    return (
      <div className="mt-1.5">
        <TransitionLink
          to={to}
          className={`${ctaClasses} bg-muted text-foreground/80 hover:bg-muted/70`}
          aria-label={isLiveScoreShown ? `${label}, ${teams}` : `${label}, view games, ${teams}`}
        >
          <ClipboardList className="size-4" aria-hidden />
          {label}
        </TransitionLink>
      </div>
    );
  }

  const label = liveProgress ? 'Resume live scoring' : 'Live score this match';
  return (
    <div className="mt-1.5">
      <TransitionLink
        to={to}
        className={`${ctaClasses} bg-primary/10 text-primary-text hover:bg-primary/20`}
        // The visible words first, then the teams: a voice command that says
        // the words finds it, and a screen reader tells the cards apart.
        aria-label={`${label}, ${teams}`}
      >
        <Radio className="size-4" aria-hidden />
        {label}
      </TransitionLink>
    </div>
  );
};

/**
 * The one full-width button a card can offer, if any.
 *
 * A match still open for a score offers live scoring to whoever may score it:
 * start, resume, or, once a side has won, the games that wait for an admin.
 * On the match's own day everyone else (other teams, signed-out visitors) gets
 * "Watch live" instead, which opens the same page view-only (Doug, 2026-11-09).
 * A finished one offers its recap, but only when it was actually live-scored —
 * a match resulted by bulk entry or an approved report has nothing to show.
 */
export const MatchCardCtas: React.FC<MatchCardCtasProps> = ({
  match,
  isCompleted,
  canScore,
  isScoringAccessLoading = false,
  team1Name,
  team2Name,
  liveScoredMatchIds,
  liveProgress,
  isLiveScoreShown = false,
}) => {
  if (isMatchOpenForScoring(match) && canScore) {
    return (
      <LiveScoringLink
        match={match}
        team1Name={team1Name}
        team2Name={team2Name}
        liveProgress={liveProgress}
        isLiveScoreShown={isLiveScoreShown}
      />
    );
  }

  // Not while the scorer check loads: a scorer would see "Watch live" flash
  // before "Live score this match". Both teams must be set to have a match to
  // watch. "Today" is the league night: the match's date in league time
  // (America/New_York) is today there, like "Tonight" in the
  // Schedule's night band. A phone in Tokyo still sees "Watch live" at 9 PM Eastern.
  const isMatchDay = leagueNightKey(match.date) === leagueTodayKey();
  const isWatchable =
    isMatchOpenForScoring(match) &&
    !canScore &&
    !isScoringAccessLoading &&
    Boolean(match.team1Id && match.team2Id) &&
    isMatchDay;

  if (isWatchable) {
    return (
      <div className="mt-1.5">
        <TransitionLink
          to={`/matches/${match.id}/live`}
          className={`${ctaClasses} bg-primary/10 text-primary-text hover:bg-primary/20`}
          aria-label={`Watch live, ${team1Name} vs ${team2Name}`}
        >
          <Eye className="size-4" aria-hidden />
          Watch live
        </TransitionLink>
      </div>
    );
  }

  if (isCompleted && liveScoredMatchIds?.has(match.id)) {
    return (
      <div className="mt-1.5">
        <MatchRecapDialog
          matchId={match.id}
          team1Name={team1Name}
          team2Name={team2Name}
          trigger={
            <button
              type="button"
              className={`${ctaClasses} bg-muted text-foreground/80 hover:bg-muted/70`}
              aria-label={`View match recap for ${team1Name} vs ${team2Name}`}
            >
              <ClipboardList className="size-4" aria-hidden />
              View match recap
            </button>
          }
        />
      </div>
    );
  }

  return null;
};
