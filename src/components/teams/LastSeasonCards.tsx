import { CalendarClock, Gauge } from 'lucide-react';
import React from 'react';

import { SectionError } from '@/components/ui/SectionError';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { TeamSeasonResult } from '@/types/teamAdvancedStats';
import { PLACE_UNDER_REVIEW } from '@/utils/career/playoffPlace';
import type { CorrectedSeason } from '@/utils/seasonCard/trustBracket';
import { isTiesOnly, lastSeasonFinish, pickLastSeason } from '@/utils/teamDetailsUtils/lastSeason';

import { useDeniedSeasons } from './seasonCard/deniedSeason';

const CARD =
  'paper-panel rounded-xl border border-border bg-card p-3 flex flex-col items-center gap-1';
const NOTE =
  'paper-panel rounded-xl border border-border bg-card p-3 text-center text-sm text-muted-foreground';
const KICKER =
  'paper-kicker flex items-center gap-1.5 text-xs text-muted-foreground font-medium uppercase tracking-wider';
const LABEL = 'flex items-center gap-1.5 font-inter text-xs text-muted-foreground';

interface LastSeasonCardsProps {
  /**
   * The team's seasons, newest first (useTeamSeasonResults). The page starts
   * that read beside the team read, so the cards do not wait for the team.
   * Undefined until the read succeeds (an empty list is a real answer).
   */
  seasons: readonly TeamSeasonResult[] | undefined;
  isLoading: boolean;
  error: unknown;
  /** Reads the past seasons again ("Try again" after a failed read). */
  onRetry: () => void;
  /** Shown while the read has no answer yet (paused offline): the plain current cards. */
  fallback: React.ReactNode;
  /** What the results say of a season whose stored record they deny, or null (useChecksOfCard). */
  correctionOf?: (seasonId: string) => CorrectedSeason | null;
  /** The headline of that season, over its figures. It also reads the rows for `correctionOf`. */
  story?: (seasonId: string) => React.ReactNode;
}

/** A figure, or "Under review" where the results deny the stored one. */
const Figure: React.FC<{ children: string | null }> = ({ children }) => (
  <span
    className={cn(
      'mt-1 text-foreground',
      children ? 'paper-num text-3xl font-bebas tracking-wide' : 'text-sm font-medium'
    )}
  >
    {children ?? 'Under review'}
  </span>
);

/**
 * Last season's record and Power Score, side by side. After a corrected result the
 * record is the one the results give, and the old Power Score is not shown.
 */
const LastSeasonFigures: React.FC<{
  last: TeamSeasonResult;
  correction: CorrectedSeason | null;
}> = ({ last, correction }) => {
  const record = correction
    ? correction.record
    : { wins: last.matchWins, losses: last.matchLosses };
  const power = last.powerScore === null ? '—' : last.powerScore.toFixed(1);
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div className={CARD}>
          <div className={LABEL}>Record</div>
          <Figure>{record && `${record.wins}-${record.losses}`}</Figure>
          {last.divisionName !== 'Unknown' && (
            <span className="text-xs text-muted-foreground font-medium">{last.divisionName}</span>
          )}
        </div>
        <div className={CARD}>
          <div className={LABEL}>
            <Gauge className="size-3.5" aria-hidden="true" />
            Power Score
          </div>
          <Figure>{correction ? null : power}</Figure>
        </div>
      </div>
      {correction && (
        <p className="text-xs text-muted-foreground">
          A result changed after the season closed.
          {correction.record && ' The record is counted again from the results.'}
        </p>
      )}
    </>
  );
};

/**
 * The team page's top cards when the team has no game and no Power Score this
 * season (the off-season, or a season not yet begun for it). Instead of a blank
 * Power Score, a 0-0 record and an empty ranking, it shows last season's stored
 * figures under a "Last season · <name>" label, so they are never read as
 * current. There is no last-season standings rank (none is stored), so none is
 * shown. A season of only ties has no record and no Power Score to show, so it
 * reads "Ties only", until a tie was corrected to a win. A team with no past season reads "First season — no
 * results yet", but only once the read has answered. A failed read says so,
 * with Try again: never the plain cards, whose empty record reads 0-0.
 */
const LastSeasonCards: React.FC<LastSeasonCardsProps> = ({
  seasons,
  isLoading,
  error,
  onRetry,
  fallback,
  correctionOf,
  story,
}) => {
  const deniedSeasons = useDeniedSeasons();
  // A failed read is not a first season, and not a 0-0 record either.
  if (error) return <SectionError title="Last season" error={error} onRetry={onRetry} />;
  if (isLoading) {
    return (
      <div className="space-y-1.5" aria-busy="true">
        <Skeleton className="h-4 w-40" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-[104px] rounded-xl" />
          <Skeleton className="h-[104px] rounded-xl" />
        </div>
      </div>
    );
  }

  // No answer yet (the read is paused offline, or has not started). Without an
  // answer it is not known that the team has no past season: keep the plain cards.
  if (!seasons) return fallback;

  const last = pickLastSeason(seasons);
  if (!last) {
    return <p className={NOTE}>First season — no results yet</p>;
  }

  const correction = correctionOf?.(last.seasonId) ?? null;
  const finish = deniedSeasons.has(last.seasonId) ? PLACE_UNDER_REVIEW : lastSeasonFinish(last);
  return (
    <div className="space-y-1.5">
      <p className={KICKER}>
        <CalendarClock className="size-3.5" aria-hidden="true" />
        <span>
          Last season · {last.seasonName}
          {finish && ` · ${finish}`}
        </span>
      </p>
      {story?.(last.seasonId)}
      {isTiesOnly(last) && !correction ? (
        <p className={NOTE}>Ties only — no wins or losses</p>
      ) : (
        <LastSeasonFigures last={last} correction={correction} />
      )}
    </div>
  );
};

export default LastSeasonCards;
