import { TrendingUp } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { PaperPlacementSeal } from '@/components/badges/PaperBadge';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { PaperStamp } from '@/components/ui/PaperStamp';
import { Skeleton } from '@/components/ui/skeleton';
import type { TitleUnderReview } from '@/utils/history/champions';
import { getHistoryDivisionDisplayName } from '@/utils/historyDivisionUtils';
import { confirmLeavingClick } from '@/utils/unsavedChanges';

import { Highlights } from './seasonAccordionTypes';
import TeamNameLink from './TeamNameLink';
import { SeasonData } from './useSeasonAccordionViewModel';

interface ChampionsSummaryCardProps {
  seasonId: string;
  seasonName: string;
  championTeams: SeasonData[];
  /** "Competitive result under review", for a title that the results deny. */
  titlesUnderReview: TitleUnderReview[];
}

/**
 * The season's brackets on the Playoffs page (its list for that season; a
 * Legacy bracket is listed there with its note). Only when the season has a
 * champion, so a season with no playoffs gets no dead link. The 14px gap above
 * keeps its 44px tap area clear of the last name's.
 */
const SeasonBracketsLink: React.FC<{ seasonId: string; seasonName: string }> = ({
  seasonId,
  seasonName,
}) => (
  <p className="mt-3.5 text-xs leading-tight">
    <Link
      to={`/playoffs?season=${seasonId}`}
      onClick={confirmLeavingClick}
      aria-label={`${seasonName} playoff brackets`}
      className="hit-area-44 rounded-sm font-semibold text-foreground underline underline-offset-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
    >
      Playoff brackets
    </Link>
  </p>
);

const ChampionsSummaryCard: React.FC<ChampionsSummaryCardProps> = ({
  seasonId,
  seasonName,
  championTeams,
  titlesUnderReview,
}) => (
  <div className="paper-panel rounded-lg p-2.5 md:p-3 bg-muted/50 border border-border">
    {/* Plain ink. A small trophy stamp marks the champions (paper look). */}
    <p className="text-xs font-semibold uppercase tracking-wider mb-1.5 text-foreground">
      <PaperStamp
        icon="trophy"
        rotate={-4}
        size={12}
        className="mr-1.5 -my-0.5 align-middle bg-paper-orange text-paper-ink"
      />
      Champions
    </p>
    {championTeams.length > 0 ? (
      // space-y-3.5: two lines of text plus 14px puts the names 44px apart, so
      // each name's 44px tap area meets the next without overlapping it.
      <div className="space-y-3.5">
        {championTeams.map((champ) => (
          <div key={champ.team_id} className="flex items-center gap-2">
            {/* Paper: the orange champion seal sits on the logo's corner. */}
            <div className="relative shrink-0">
              <TeamLogo
                imageUrl={champ.team_logo_url || champ.team_image_url}
                teamName={champ.team_name}
                size="xs"
              />
              <PaperPlacementSeal
                placement="champion"
                className="absolute -right-1.5 -bottom-1.5 size-3.5"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold leading-tight text-foreground">
                <TeamNameLink name={champ.team_name} className="line-clamp-2 break-words" />
              </p>
              <p className="text-xs leading-tight line-clamp-3 text-muted-foreground">
                {champ.old_figures?.isCounted === false
                  ? 'Record under review'
                  : `${champ.match_wins}-${champ.match_losses}`}
                {champ.division_name
                  ? ` · ${getHistoryDivisionDisplayName(champ.division_name)}`
                  : ''}
              </p>
            </div>
          </div>
        ))}
      </div>
    ) : (
      titlesUnderReview.length === 0 && (
        <p className="text-xs italic text-muted-foreground">No champion</p>
      )
    )}
    {titlesUnderReview.map(({ teamId, label }) => (
      <p key={teamId} className="mt-2 text-xs text-muted-foreground">
        {label}
      </p>
    ))}
    {championTeams.length + titlesUnderReview.length > 0 && (
      <SeasonBracketsLink seasonId={seasonId} seasonName={seasonName} />
    )}
  </div>
);

interface HighlightsSummaryCardProps {
  highlights: Highlights | null;
  seasonName: string;
}

/**
 * One "Most Wins — Bag Bandits (9)" line inside the highlights card. A long team name wraps to
 * two lines and is cut after that; the number after it is never cut. No name: a result changed
 * after the season closed, and the team it is about could hold this.
 */
const HighlightRow: React.FC<{
  label: string;
  name: string | undefined;
  score: string;
}> = ({ label, name, score }) => (
  <div>
    <p className="text-xs leading-tight text-muted-foreground">{label}</p>
    {name === undefined ? (
      <p className="text-xs leading-tight text-foreground">Under review</p>
    ) : (
      <p className="flex items-baseline gap-1 text-xs font-semibold leading-tight text-foreground">
        <span className="min-w-0 line-clamp-2 break-words">{name}</span>
        <span className="shrink-0">({score})</span>
      </p>
    )}
  </div>
);

/**
 * One sentence when one team led all three figures of a finished season, else
 * the three highlight lines.
 */
const HighlightRows: React.FC<{ highlights: Highlights; seasonName: string }> = ({
  highlights,
  seasonName,
}) => {
  const { mostWins, highestScore, mostGameWins, leader } = highlights;
  const bestPowerScore = highestScore?.power_score
    ? (highestScore.power_score * 100).toFixed(1)
    : 'N/A';

  if (leader) {
    return (
      <p className="text-xs leading-snug break-words text-foreground">
        <TeamNameLink
          name={leader.team_name}
          tapArea="inline"
          className="font-semibold underline underline-offset-2"
        />{' '}
        led {seasonName} with {leader.match_wins} match wins, {leader.game_wins} game wins and a
        Power Score of {bestPowerScore}.
      </p>
    );
  }

  const rows = [
    {
      label: 'Most Wins',
      name: mostWins?.team_name,
      score: String(mostWins?.match_wins),
    },
    { label: 'Best Power Score', name: highestScore?.team_name, score: bestPowerScore },
    {
      label: 'Most Game Wins',
      name: mostGameWins?.team_name,
      score: String(mostGameWins?.game_wins),
    },
  ];

  return (
    <div className="space-y-1">
      {rows.map((row) => (
        <HighlightRow key={row.label} {...row} />
      ))}
    </div>
  );
};

const HighlightsSummaryCard: React.FC<HighlightsSummaryCardProps> = ({
  highlights,
  seasonName,
}) => (
  <div className="paper-panel rounded-lg p-2.5 md:p-3 bg-muted/50 border border-border">
    <p className="text-xs font-semibold uppercase tracking-wider mb-1.5 text-muted-foreground">
      <TrendingUp className="size-3 inline mr-1 -mt-0.5" />
      Highlights
    </p>
    {highlights ? (
      <HighlightRows highlights={highlights} seasonName={seasonName} />
    ) : (
      <p className="text-xs italic text-muted-foreground">No data yet</p>
    )}
  </div>
);

interface SeasonAccordionSummaryProps {
  seasonId: string;
  seasonName: string;
  isLoading: boolean;
  seasonData?: SeasonData[];
  championTeams: SeasonData[];
  titlesUnderReview?: TitleUnderReview[];
  highlights: Highlights | null;
}

const SeasonAccordionSummary: React.FC<SeasonAccordionSummaryProps> = ({
  seasonId,
  seasonName,
  isLoading,
  seasonData,
  championTeams,
  titlesUnderReview = [],
  highlights,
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
        <ChampionsSummaryCard
          seasonId={seasonId}
          seasonName={seasonName}
          championTeams={championTeams}
          titlesUnderReview={titlesUnderReview}
        />
        <HighlightsSummaryCard highlights={highlights} seasonName={seasonName} />
      </div>
    </div>
  ) : null;

export default SeasonAccordionSummary;
