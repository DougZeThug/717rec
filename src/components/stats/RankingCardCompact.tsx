import { Scale } from 'lucide-react';
import React, { useId } from 'react';
import { Link } from 'react-router';

import TeamBadgeCollection from '@/components/badges/TeamBadgeCollection';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { Button } from '@/components/ui/button';
import { EntityCard } from '@/components/ui/entity-card';
import { cn } from '@/lib/utils';
import { Ranking } from '@/types';
import type { TeamBadgeEvent } from '@/types/badges';
import {
  formatPowerScore,
  getPowerScoreColor,
  getPowerScoreDescription,
  getSosColor,
} from '@/utils/colors';
import { getStandingsPercentageColor } from '@/utils/colors/standingsColors';
import type { RankingSortField } from '@/utils/rankingUtils';
import { toTeamSlug } from '@/utils/teamSlug';

import { YourTeamTag } from './FindMyTeamButton';
import RankTrendIndicator from './RankTrendIndicator';

interface RankingCardCompactProps {
  ranking: Ranking;
  globalRank: number;
  /** The column the list is ranked by: its number is the one on the right. */
  sortField?: RankingSortField;
  showRankChange: boolean;
  showDivision: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  prefetchedBadges?: TeamBadgeEvent[];
  /** The signed-in member's own team: a "Your team" tag and an orange edge. */
  isMyTeam?: boolean;
}

const stopCardToggle = (event: React.MouseEvent) => event.stopPropagation();

interface Figure {
  label: string;
  value: string;
  className: string;
  /** The band the colour stands for, in words. Only Power Score has one. */
  band?: string;
}

/** The three numbers a compact card is about: the one on its right is left out of its panel. */
const getFigures = (ranking: Ranking) => {
  const hasGames = ranking.wins + ranking.losses > 0;
  const winPercentage = ranking.winPercentage * 100;
  const sos = ranking.sos ?? 0;

  return {
    powerScore: {
      label: 'Power',
      value: formatPowerScore(ranking.powerScore),
      className: getPowerScoreColor(ranking.powerScore),
      band: getPowerScoreDescription(ranking.powerScore),
    },
    winPercentage: {
      label: 'Win %',
      value: hasGames ? `${winPercentage.toFixed(1)}%` : '—',
      className: hasGames ? getStandingsPercentageColor(winPercentage) : 'text-muted-foreground',
    },
    sos: {
      label: 'SOS',
      value: sos.toFixed(3),
      className: hasGames ? getSosColor(sos) : 'text-muted-foreground',
    },
  } satisfies Partial<Record<RankingSortField, Figure>>;
};

/**
 * The number that orders the rows is the number on show. A shared address can
 * carry a sort only the desktop table offers (streak, games). Wins and the team
 * name are under the logo already, so those two, like the default, show Power.
 */
const getShownFigure = (
  ranking: Ranking,
  sortField: RankingSortField,
  figures: ReturnType<typeof getFigures>
): Figure => {
  const className = 'text-foreground';
  switch (sortField) {
    case 'winPercentage':
    case 'sos':
      return figures[sortField];
    case 'streak':
      return { label: 'Streak', value: ranking.streak || 'N/A', className };
    case 'gamesWon':
      return { label: 'Games', value: `${ranking.gamesWon}-${ranking.gamesLost}`, className };
    case 'gameWinPercentage':
      return {
        label: 'Game %',
        value: `${((ranking.gameWinPercentage ?? 0) * 100).toFixed(1)}%`,
        className,
      };
    case 'powerScore':
    case 'wins':
    case 'teamName':
    default:
      return figures.powerScore;
  }
};

/** The panel that opens under a compact card: the numbers its right side does not show. */
const ExpandedPanel: React.FC<{ ranking: Ranking; figures: Figure[]; id: string }> = ({
  ranking,
  figures,
  id,
}) => {
  return (
    <div id={id} className="mt-2.5 pt-2.5 border-t border-border">
      <div className="grid grid-cols-2 gap-2 text-xs mb-3">
        {figures.map((figure) => (
          <div key={figure.label}>
            <p className="text-muted-foreground">{figure.label}</p>
            <p className={cn('font-bold tabular-nums', figure.className)} title={figure.band}>
              {figure.value}
              {figure.band && <span className="sr-only"> {figure.band}</span>}
            </p>
          </div>
        ))}
      </div>
      {/* One link styled as a button: a button inside a link is two tab stops
          and an invalid nesting. */}
      <Button asChild variant="outline" size="sm" className="w-full text-xs">
        <Link to={`/compare?team1=${ranking.teamId}`} onClick={stopCardToggle}>
          <Scale className="size-3 mr-1" aria-hidden="true" />
          Compare Team
        </Link>
      </Button>
    </div>
  );
};

/** The rank column: the number, and the arrow saying which way it moved. */
const RankColumn: React.FC<{
  rank: number;
  rankChange: Ranking['rankChange'];
  showRankChange: boolean;
}> = ({ rank, rankChange, showRankChange }) => (
  <div className="flex flex-col items-center w-7 shrink-0">
    <span className="paper-rank text-sm font-bold tabular-nums text-foreground">{rank}</span>
    {showRankChange && (
      <div className="scale-90">
        <RankTrendIndicator rankChange={rankChange} />
      </div>
    )}
  </div>
);

/** Logo, team name, and the record with the division behind it. */
const TeamColumn: React.FC<{ ranking: Ranking; showDivision: boolean; isMyTeam: boolean }> = ({
  ranking,
  showDivision,
  isMyTeam,
}) => (
  <Link
    to={`/teams/${toTeamSlug(ranking.teamName)}`}
    state={{ from: '/stats' }}
    className="flex items-center gap-2 flex-1 min-w-0 min-h-11 group"
    onClick={stopCardToggle}
  >
    <TeamLogo
      imageUrl={ranking.imageUrl || ranking.logoUrl}
      teamName={ranking.teamName}
      size="sm"
      className="shrink-0"
      decorative
    />
    <div className="min-w-0 flex-1">
      <h3 className="text-sm font-semibold leading-tight text-foreground group-hover:text-primary transition-colors">
        {ranking.teamName}
      </h3>
      <p className="text-xs text-muted-foreground tabular-nums">
        {ranking.wins}-{ranking.losses}
        {showDivision && ranking.divisionName && (
          <span className="ml-1.5">· {ranking.divisionName}</span>
        )}
        {isMyTeam && <YourTeamTag className="ml-1.5" />}
      </p>
    </div>
  </Link>
);

/** The one-line standings card a phone shows in Compact view. */
export const RankingCardCompact: React.FC<RankingCardCompactProps> = ({
  ranking,
  globalRank,
  sortField = 'powerScore',
  showRankChange,
  showDivision,
  isExpanded,
  onToggleExpand,
  prefetchedBadges,
  isMyTeam = false,
}) => {
  const figures = getFigures(ranking);
  const shown = getShownFigure(ranking, sortField, figures);
  const hidden = Object.values(figures).filter((figure: Figure) => figure !== shown);
  const panelId = useId();

  return (
    <EntityCard
      className={cn(
        'paper-panel ranking-card p-2.5 cursor-pointer',
        isMyTeam && 'border-l-4 border-l-paper-orange paper-edge-mine'
      )}
      onClick={onToggleExpand}
      withGradient={false}
    >
      <div className="flex items-center gap-2">
        <RankColumn
          rank={showDivision ? globalRank : (ranking.divisionRank ?? globalRank)}
          rankChange={ranking.rankChange}
          showRankChange={showRankChange}
        />

        <TeamColumn ranking={ranking} showDivision={showDivision} isMyTeam={isMyTeam} />

        {/* Badges. A badge opens its own dialog, so a tap here, and any tap
            inside that dialog, must not also expand the card (React passes
            clicks from the portalled dialog up to this card). */}
        <div className="shrink-0" onClick={stopCardToggle}>
          <TeamBadgeCollection
            teamId={ranking.teamId}
            size="sm"
            maxDisplay={1}
            prefetchedBadges={prefetchedBadges}
          />
        </div>

        {/* The ranked number, Power Score unless another sort is on. Also the card's keyboard
            control: a tap anywhere on the card opens the details, but only a
            real button can be reached with Tab and tells a screen reader
            whether the details are open. */}
        <button
          type="button"
          className="flex flex-col items-end justify-center shrink-0 w-16 min-h-11 rounded-md focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          aria-expanded={isExpanded}
          aria-controls={isExpanded ? panelId : undefined}
          onClick={(event) => {
            stopCardToggle(event);
            onToggleExpand();
          }}
        >
          {/* The spaces keep the spoken name apart ("Power 71.3"); a flex
              column does not draw them. */}
          <span className="text-xs text-muted-foreground leading-tight">{shown.label}</span>{' '}
          {/* The colour is the only cue for how good the number is, so the
              band it falls in is spelled out for screen readers. */}
          <span
            className={cn('text-lg font-bold tabular-nums leading-tight', shown.className)}
            title={shown.band}
          >
            {shown.value}
          </span>{' '}
          <span className="sr-only">
            {shown.band && `${shown.band}, `}
            {ranking.teamName} details
          </span>
        </button>
      </div>

      {isExpanded && <ExpandedPanel ranking={ranking} figures={hidden} id={panelId} />}
    </EntityCard>
  );
};
