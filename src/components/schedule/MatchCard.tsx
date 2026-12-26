import React from 'react';

import { MatchInteractions } from '@/components/matches';
import { useCanScoreMatch } from '@/hooks/live-scoring/useCanScoreMatch';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import type { HeadToHeadData } from '@/hooks/useBatchHeadToHead';
import { useMatchPrediction } from '@/hooks/useMatchPrediction';
import { cn } from '@/lib/utils';
import { Match } from '@/types';
import { leagueNightKey, leagueTodayKey } from '@/utils/leagueNight';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';
import { type MatchResult, readMatchResult } from '@/utils/matchResult';
import { deriveMatchStatus, isMatchOpenForScoring } from '@/utils/matchStatus';

import { MatchCardAdminActions } from './match-card/MatchCardAdminActions';
import { MatchCardCtas } from './match-card/MatchCardCtas';
import { MatchCardStatusBadge } from './match-card/MatchCardStatusBadge';
import { MatchCardTeamsRow } from './match-card/MatchCardTeamsRow';
import { MatchCardUpcomingExtras } from './match-card/MatchCardUpcomingExtras';
import { useScoreAnimation } from './match-card/useScoreAnimation';
import { MatchHeadToHead } from './MatchHeadToHead';

interface MatchCardProps {
  match: Match;
  onEdit?: (match: Match) => void;
  onDelete?: (matchId: string) => void;
  /** The time-slot group's batch read for this pair. Null: no record to show. */
  prefetchedH2H: HeadToHeadData | null;
  isBatchH2HLoading: boolean;
  /**
   * Set of match IDs known to have live-scoring data. When provided, the
   * "View match recap" CTA is only shown for matches contained in the set.
   * Undefined = unknown (CTA hidden to avoid dead-end links).
   */
  liveScoredMatchIds?: ReadonlySet<string>;
  /** How far live scoring is with this match, while it is open. */
  liveProgress?: LiveProgress;
}

/** Which side won, from the recorded winner. Neither, on a tie or an unfinished match. */
const winnerSides = (result: MatchResult | null) => ({
  team1: result?.winnerSide === 'team1',
  team2: result?.winnerSide === 'team2',
});

const teamNames = (match: Match) => ({
  team1Name: match.team1Details?.name || 'Unknown Team',
  team2Name: match.team2Details?.name || 'Unknown Team',
});

/**
 * Live progress, when the card may act on it: the match is open and its league
 * night is today or earlier. A match on a later night keeps its plain card.
 */
const currentLiveProgress = (match: Match, liveProgress: LiveProgress | undefined) => {
  const nightKey = leagueNightKey(match.date);
  const hasNightCome = nightKey !== null && nightKey <= leagueTodayKey();
  return hasNightCome && isMatchOpenForScoring(match) ? liveProgress : undefined;
};

const MatchCardHeadToHeadRow: React.FC<React.ComponentProps<typeof MatchHeadToHead>> = (props) => (
  <div className="mt-1.5">
    <MatchHeadToHead {...props} />
  </div>
);

const MatchCard: React.FC<MatchCardProps> = ({
  match,
  onEdit,
  onDelete,
  prefetchedH2H,
  isBatchH2HLoading,
  liveScoredMatchIds,
  liveProgress,
}) => {
  const { isAdminAccessGranted } = useAdminAccess();

  // One question, asked once. Every branch below reads the answer.
  const status = deriveMatchStatus(match);
  const isCompleted = status === 'completed';
  const { team1Name, team2Name } = teamNames(match);

  const { prediction, isUpsetResult } = useMatchPrediction({
    team1Details: match.team1Details,
    team2Details: match.team2Details,
    isCompleted,
    winnerId: match.winnerId,
    prefetchedH2H,
  });

  const result = readMatchResult(match);
  const winners = winnerSides(result);
  const isAnimating = useScoreAnimation(match.team1Score, match.team2Score);

  const { canScore, isLoading: isScoringAccessLoading } = useCanScoreMatch({
    team1_id: match.team1Id ?? null,
    team2_id: match.team2Id ?? null,
    iscompleted: match.iscompleted,
    status: match.status,
  });

  const currentProgress = currentLiveProgress(match, liveProgress);
  // A live score is provisional: only someone who may score the match sees it.
  const liveScore = canScore ? currentProgress : undefined;

  return (
    // The gradient border is also the positioned, animated wrapper: two divs
    // that only ever wrapped each other are one.
    <div
      // The anchor a link to one match points at, e.g. Home's "my match" row.
      // scroll-mt keeps the card clear of the sticky header on arrival.
      id={`match-${match.id}`}
      className={cn(
        'paper-match relative rounded-xl p-[1.5px] scroll-mt-24',
        isCompleted
          ? 'bg-gradient-to-br from-emerald-500/40 via-transparent to-emerald-500/20'
          : 'bg-gradient-to-br from-primary/30 via-transparent to-accent/20'
      )}
    >
      <div className="rounded-xl overflow-hidden bg-card">
        <MatchCardStatusBadge status={status} isUpsetResult={isUpsetResult} />

        <div className="px-3 py-2">
          <MatchCardTeamsRow
            match={match}
            team1Name={team1Name}
            team2Name={team2Name}
            isCompleted={isCompleted}
            winners={winners}
            games={result?.games ?? null}
            isAnimating={isAnimating}
            liveScore={liveScore}
          />

          {/* Quiet paper: the ticket-stub tear line with a notch on each side.
              Hidden outside the paper pages. */}
          <div className="paper-tear" aria-hidden="true" />

          {/* H2H Record */}
          <MatchCardHeadToHeadRow
            team1Name={team1Name}
            team2Name={team2Name}
            prefetchedData={prefetchedH2H}
            isBatchLoading={isBatchH2HLoading}
          />

          {/* The match has started: nothing to count down to or to predict. */}
          {!currentProgress && (
            <MatchCardUpcomingExtras
              isCompleted={isCompleted}
              matchDate={match.date}
              prediction={prediction}
              team1Name={team1Name}
              team2Name={team2Name}
            />
          )}

          <MatchCardCtas
            match={match}
            isCompleted={isCompleted}
            canScore={canScore}
            isScoringAccessLoading={isScoringAccessLoading}
            team1Name={team1Name}
            team2Name={team2Name}
            liveScoredMatchIds={liveScoredMatchIds}
            liveProgress={liveProgress}
            isLiveScoreShown={Boolean(liveScore)}
          />

          {isAdminAccessGranted && (
            <MatchCardAdminActions
              match={match}
              isCompleted={isCompleted}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          )}

          {isCompleted && <MatchInteractions matchId={match.id} className="mt-2" />}
        </div>
      </div>
    </div>
  );
};

export default React.memo(MatchCard);
