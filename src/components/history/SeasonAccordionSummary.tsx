import { Crown, TrendingUp } from 'lucide-react';
import React from 'react';

import { PaperPlacementSeal } from '@/components/badges/PaperBadge';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { PaperStamp } from '@/components/ui/PaperStamp';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { getHistoryDivisionDisplayName } from '@/utils/historyDivisionUtils';

import { Highlights } from './seasonAccordionTypes';
import TeamNameLink from './TeamNameLink';
import { SeasonData } from './useSeasonAccordionViewModel';

interface ChampionsSummaryCardProps {
  championTeams: SeasonData[];
  isWinterTheme: boolean;
}

const ChampionsSummaryCard: React.FC<ChampionsSummaryCardProps> = ({
  championTeams,
  isWinterTheme,
}) => (
  <div
    className={cn(
      'paper-panel rounded-lg p-2.5 md:p-3',
      isWinterTheme ? 'bg-white/5 border border-white/10' : 'bg-muted/50 border border-border'
    )}
  >
    <p
      className={cn(
        'text-xs font-semibold uppercase tracking-wider mb-1.5',
        // amber-700, not amber-600: at 12px on `bg-muted/50` over a white card
        // this measured 3.04:1 in the light theme, under the 4.5:1 minimum.
        // amber-700 is 4.8:1. The dark arm is 10:1 and is unchanged.
        isWinterTheme ? 'text-amber-300/80' : 'text-amber-700 dark:text-amber-400'
      )}
    >
      {isWinterTheme ? (
        <Crown className="size-3 inline mr-1 -mt-0.5" />
      ) : (
        // A small trophy stamp marks the champions (paper look).
        <PaperStamp
          icon="trophy"
          rotate={-4}
          size={12}
          className="mr-1.5 -my-0.5 align-middle bg-paper-orange text-paper-ink"
        />
      )}
      Champions
    </p>
    {championTeams.length > 0 ? (
      <div className="space-y-1.5">
        {championTeams.map((champ) => (
          <div key={champ.team_id} className="flex items-center gap-2">
            {/* Paper: the orange champion seal sits on the logo's corner. */}
            <span className="relative shrink-0">
              <TeamLogo
                imageUrl={champ.team_logo_url || champ.team_image_url}
                teamName={champ.team_name}
                size="xs"
                rounded
              />
              {!isWinterTheme && (
                <PaperPlacementSeal
                  placement="champion"
                  className="absolute -right-1.5 -bottom-1.5 size-3.5"
                />
              )}
            </span>
            <div className="min-w-0">
              <p
                className={cn(
                  'text-xs font-semibold leading-tight',
                  isWinterTheme ? 'text-white' : 'text-foreground'
                )}
              >
                {/* Small tap area: these rows are 6px apart, so two 44px areas would overlap. */}
                <TeamNameLink
                  name={champ.team_name}
                  tapArea="small"
                  className="line-clamp-2 break-words"
                />
              </p>
              <p
                className={cn(
                  'text-xs leading-tight line-clamp-3',
                  isWinterTheme ? 'text-white/50' : 'text-muted-foreground'
                )}
              >
                {champ.match_wins}-{champ.match_losses}
                {champ.division_name
                  ? ` · ${getHistoryDivisionDisplayName(champ.division_name)}`
                  : ''}
              </p>
            </div>
          </div>
        ))}
      </div>
    ) : (
      <p
        className={cn('text-xs italic', isWinterTheme ? 'text-white/40' : 'text-muted-foreground')}
      >
        No champion
      </p>
    )}
  </div>
);

interface HighlightsSummaryCardProps {
  highlights: Highlights | null;
  isWinterTheme: boolean;
}

/**
 * One "Most Wins — Bag Bandits (9)" line inside the highlights card. A long team name wraps to
 * two lines and is cut after that; the number after it is never cut.
 */
const HighlightRow: React.FC<{
  label: string;
  name: string;
  score: string;
  isWinterTheme: boolean;
}> = ({ label, name, score, isWinterTheme }) => (
  <div>
    <p
      className={cn(
        'text-xs leading-tight',
        isWinterTheme ? 'text-white/50' : 'text-muted-foreground'
      )}
    >
      {label}
    </p>
    <p
      className={cn(
        'flex items-baseline gap-1 text-xs font-semibold leading-tight',
        isWinterTheme ? 'text-white' : 'text-foreground'
      )}
    >
      <span className="min-w-0 line-clamp-2 break-words">{name}</span>
      <span className="shrink-0">({score})</span>
    </p>
  </div>
);

/** The three highlight lines, or nothing when the season has no results yet. */
const HighlightRows: React.FC<{ highlights: Highlights; isWinterTheme: boolean }> = ({
  highlights,
  isWinterTheme,
}) => {
  const bestPowerScore = highlights.highestPS.power_score
    ? (highlights.highestPS.power_score * 100).toFixed(1)
    : 'N/A';

  const rows = [
    {
      label: 'Most Wins',
      name: highlights.mostWins.team_name,
      score: String(highlights.mostWins.match_wins),
    },
    { label: 'Best Power Score', name: highlights.highestPS.team_name, score: bestPowerScore },
    {
      label: 'Most Game Wins',
      name: highlights.mostGameWins.team_name,
      score: String(highlights.mostGameWins.game_wins),
    },
  ];

  return (
    <div className="space-y-1">
      {rows.map((row) => (
        <HighlightRow key={row.label} {...row} isWinterTheme={isWinterTheme} />
      ))}
    </div>
  );
};

const HighlightsSummaryCard: React.FC<HighlightsSummaryCardProps> = ({
  highlights,
  isWinterTheme,
}) => (
  <div
    className={cn(
      'paper-panel rounded-lg p-2.5 md:p-3',
      isWinterTheme ? 'bg-white/5 border border-white/10' : 'bg-muted/50 border border-border'
    )}
  >
    <p
      className={cn(
        'text-xs font-semibold uppercase tracking-wider mb-1.5',
        isWinterTheme ? 'text-white/60' : 'text-muted-foreground'
      )}
    >
      <TrendingUp className="size-3 inline mr-1 -mt-0.5" />
      Highlights
    </p>
    {highlights ? (
      <HighlightRows highlights={highlights} isWinterTheme={isWinterTheme} />
    ) : (
      <p
        className={cn('text-xs italic', isWinterTheme ? 'text-white/40' : 'text-muted-foreground')}
      >
        No data yet
      </p>
    )}
  </div>
);

interface SeasonAccordionSummaryProps {
  isLoading: boolean;
  seasonData?: SeasonData[];
  championTeams: SeasonData[];
  highlights: Highlights | null;
  isWinterTheme: boolean;
}

const SeasonAccordionSummary: React.FC<SeasonAccordionSummaryProps> = ({
  isLoading,
  seasonData,
  championTeams,
  highlights,
  isWinterTheme,
}) =>
  isLoading ? (
    <div className="px-3 py-4 md:px-6">
      <div className="flex gap-3">
        <Skeleton className="flex-1 h-16 rounded-lg bg-muted/50" />
        <Skeleton className="flex-1 h-16 rounded-lg bg-muted/50" />
      </div>
    </div>
  ) : seasonData && seasonData.length > 0 ? (
    <div className="px-3 py-2.5 md:px-6 md:py-4">
      <div className="grid grid-cols-2 gap-2 md:gap-4">
        <ChampionsSummaryCard championTeams={championTeams} isWinterTheme={isWinterTheme} />
        <HighlightsSummaryCard highlights={highlights} isWinterTheme={isWinterTheme} />
      </div>
    </div>
  ) : null;

export default SeasonAccordionSummary;
