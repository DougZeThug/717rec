import { ChevronRight } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { cn } from '@/lib/utils';
import { ICON_SIZES, ICON_STROKE } from '@/styles/icon-system';
import { Match } from '@/types';
import { formatTeamMatchResult, readTeamMatchResult } from '@/utils/matchResult';
import { toTeamSlug } from '@/utils/teamSlug';

interface LastMatchHighlightProps {
  teamId: string;
  pastMatches: Match[];
  className?: string;
}

/**
 * Compact display of the team's most recent match result
 * Example: "Last match: W 2–1 vs Off Dogs", or "W · FINAL" when the game
 * counts are missing. A completed match with no winner is a tie: "T".
 */
const LastMatchHighlight: React.FC<LastMatchHighlightProps> = ({
  teamId,
  pastMatches,
  className,
}) => {
  // Get the most recent completed match
  const lastMatch = pastMatches.length > 0 ? pastMatches[pastMatches.length - 1] : null;

  if (!lastMatch) {
    return null;
  }

  // The result from this team's side (src/utils/matchResult.ts). Null when
  // the match is not marked final: nothing to show.
  const result = readTeamMatchResult(lastMatch, teamId);
  if (!result) {
    return null;
  }
  const { score, spoken } = formatTeamMatchResult(result);
  const isWin = result.outcome === 'W';
  const isTeam1 = lastMatch.team1Id === teamId;

  // Get opponent info
  const opponentDetails = isTeam1 ? lastMatch.team2Details : lastMatch.team1Details;
  const opponentName = opponentDetails?.name || 'Unknown';

  return (
    <div
      className={cn('inline-flex items-center gap-1.5 text-xs text-muted-foreground', className)}
    >
      <span className="whitespace-nowrap opacity-70">Last match:</span>
      <span
        className={cn(
          // On paper pages: a W is a solid ink square, an L is an outlined one.
          'paper-wl font-semibold',
          isWin && 'paper-wl-win text-green-700 dark:text-green-400',
          result.outcome === 'L' && 'text-red-600 dark:text-red-400'
        )}
        aria-hidden="true"
      >
        {result.outcome}
      </span>
      <span className="font-medium" aria-hidden="true">
        {score}
      </span>
      <span className="sr-only">{spoken}</span>
      <span className="opacity-70">vs</span>
      <Link
        to={`/teams/${toTeamSlug(opponentName)}`}
        className="font-medium text-foreground hover:text-primary transition-colors inline-flex min-h-11 items-center gap-0.5"
      >
        {opponentName}
        <ChevronRight
          size={ICON_SIZES.xs}
          strokeWidth={ICON_STROKE.normal}
          className="opacity-50"
        />
      </Link>
    </div>
  );
};

export default LastMatchHighlight;
