import React from 'react';

import { skeletonClasses } from '@/components/ui/skeleton-base';
import { cn } from '@/lib/utils';
import { Ranking } from '@/types';
import {
  formatPowerScore,
  getPowerScoreColor,
  getPowerScoreDescription,
  getSosColor,
} from '@/utils/colors';
import { getStandingsPercentageColor } from '@/utils/colors/standingsColors';

import RankTrendIndicator from './RankTrendIndicator';
import { useStreakPending } from './streakPending';

interface RankingStatCellsProps {
  ranking: Ranking;
  textColor: string;
  showDivision: boolean;
  showRankChange: boolean;
}

const CELL = 'py-3 px-3 text-center';
const NUMERIC = 'font-medium tabular-nums';

const PLACEHOLDER_SIZE = 'inline-block h-[1em] w-[3ch] align-middle';

/**
 * Stands in for the streak until the matches arrive: as wide as "N/A" and one
 * text line high, inside the same cell, so nothing moves when it is replaced.
 * It pulses while they load. Once their read failed it stands still: a pulse
 * that never ends looks like loading forever.
 */
const StreakPlaceholder: React.FC<{ failed: boolean }> = ({ failed }) => (
  <>
    <span
      aria-hidden="true"
      className={
        failed ? cn(PLACEHOLDER_SIZE, 'bg-muted') : skeletonClasses({ className: PLACEHOLDER_SIZE })
      }
    />
    <span className="sr-only">Streak not loaded</span>
  </>
);

/** Every numeric column of a standings row, in table order. */
export const RankingStatCells: React.FC<RankingStatCellsProps> = ({
  ranking,
  textColor,
  showDivision,
  showRankChange,
}) => {
  const winPercentage = ranking.winPercentage * 100;
  const gameWinPercentage = (ranking.gameWinPercentage ?? 0) * 100;
  const sos = ranking.sos ?? 0;
  // A team with no matches yet (off-season, week 1) has no rate worth
  // colouring, so its Win %, Game % and SOS use the plain row colour.
  const hasGames = ranking.wins + ranking.losses > 0;
  const powerScoreBand = getPowerScoreDescription(ranking.powerScore);
  const streakPending = useStreakPending();

  return (
    <>
      {showDivision && <td className={cn(CELL, textColor)}>{ranking.divisionName || 'N/A'}</td>}
      <td className={CELL}>
        {/* The colour is the only cue for how good the number is, so the band
            it falls in is spelled out for screen readers and on hover. */}
        <span
          className={cn('text-base font-bold tabular-nums', getPowerScoreColor(ranking.powerScore))}
          title={powerScoreBand}
        >
          {formatPowerScore(ranking.powerScore)}
        </span>
        <span className="sr-only"> — {powerScoreBand}</span>
      </td>
      <td className={cn(CELL, NUMERIC, textColor)}>
        {ranking.wins}-{ranking.losses}
      </td>
      <td className={CELL}>
        <span
          className={cn(NUMERIC, hasGames ? getStandingsPercentageColor(winPercentage) : textColor)}
        >
          {winPercentage.toFixed(1)}%
        </span>
      </td>
      <td className={cn(CELL, NUMERIC, 'hidden md:table-cell', textColor)}>
        {ranking.gamesWon ?? 0}-{ranking.gamesLost ?? 0}
      </td>
      <td className={cn(CELL, 'hidden lg:table-cell')}>
        <span
          className={cn(
            NUMERIC,
            hasGames ? getStandingsPercentageColor(gameWinPercentage) : textColor
          )}
        >
          {gameWinPercentage.toFixed(1)}%
        </span>
      </td>
      <td className={CELL}>
        <span className={cn(NUMERIC, hasGames ? getSosColor(sos) : textColor)}>
          {sos.toFixed(3)}
        </span>
      </td>
      <td className={cn(CELL, NUMERIC, textColor)}>
        {streakPending ? (
          <StreakPlaceholder failed={streakPending === 'failed'} />
        ) : (
          ranking.streak || 'N/A'
        )}
      </td>
      <td className={CELL}>
        {showRankChange && Boolean(ranking.rankChange) && (
          <RankTrendIndicator rankChange={ranking.rankChange} />
        )}
      </td>
    </>
  );
};
