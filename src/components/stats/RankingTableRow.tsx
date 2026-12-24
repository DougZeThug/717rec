import React from 'react';

import { cn } from '@/lib/utils';
import { Ranking } from '@/types';
import { formatRankDisplay, getRankAriaLabel } from '@/utils/standings/rankLabels';

import { RankingStatCells } from './RankingStatCells';
import { RankingTeamCell } from './RankingTeamCell';
import RankTrendIndicator from './RankTrendIndicator';

interface RankingTableRowProps {
  ranking: Ranking;
  index: number;
  /** The rank is the overall Power rank, so its movement belongs beside it. */
  showRankChange?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  showDivision?: boolean;
  rowIndex?: number;
  prefetchedBadges?: import('@/types/badges').TeamBadgeEvent[];
  /** The signed-in member's own team: "Your team" tag and an orange edge. */
  isMyTeam?: boolean;
}

const RankingTableRow: React.FC<RankingTableRowProps> = ({
  ranking,
  index,
  showRankChange = true,
  isExpanded = false,
  onToggleExpand,
  showDivision = false,
  rowIndex: _rowIndex,
  prefetchedBadges,
  isMyTeam = false,
}) => {
  const globalRank = index + 1;
  const divisionRank = ranking.divisionRank;
  const textColor = 'text-foreground';

  // NOTE: the row is intentionally NOT a focusable `role="button"`. It contains
  // interactive links (team details, compare), and nesting focusable controls
  // inside a focusable button violates WCAG 4.1.2 (axe `no-focusable-content`).
  // Row-level expand toggles only a background highlight, so we keep it as a
  // mouse-only affordance while leaving the inner links keyboard-accessible.
  return (
    <tr
      className={cn(
        'border-b transition-colors group',
        'border-border even:bg-muted/50 hover:bg-accent',
        isExpanded && 'bg-muted'
      )}
      onClick={onToggleExpand}
      style={{ cursor: onToggleExpand ? 'pointer' : 'default' }}
      data-my-team={isMyTeam ? 'true' : undefined}
    >
      <td className={cn('py-3 px-3', isMyTeam && 'border-l-4 border-l-paper-orange')}>
        <div className="flex items-center gap-2">
          <span
            className={cn('paper-rank font-medium min-w-12 whitespace-nowrap', textColor)}
            aria-label={getRankAriaLabel(
              globalRank,
              divisionRank,
              showDivision,
              showRankChange ? ranking.rankChange : undefined
            )}
          >
            {formatRankDisplay(globalRank, divisionRank, showDivision)}
          </span>
          {showRankChange && <RankTrendIndicator rankChange={ranking.rankChange} />}
        </div>
      </td>
      <td className="py-3 px-3">
        <RankingTeamCell
          teamId={ranking.teamId}
          teamName={ranking.teamName}
          imageUrl={ranking.imageUrl}
          logoUrl={ranking.logoUrl}
          textColor={textColor}
          prefetchedBadges={prefetchedBadges}
          isMyTeam={isMyTeam}
        />
      </td>
      <RankingStatCells ranking={ranking} textColor={textColor} showDivision={showDivision} />
    </tr>
  );
};

export default RankingTableRow;
