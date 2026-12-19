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
import { toTeamSlug } from '@/utils/teamSlug';

import { YourTeamTag } from './FindMyTeamButton';
import RankTrendIndicator from './RankTrendIndicator';

interface RankingCardCompactProps {
  ranking: Ranking;
  globalRank: number;
  showRankChange: boolean;
  showDivision: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  prefetchedBadges?: TeamBadgeEvent[];
  /** The signed-in member's own team: a "Your team" tag and an orange edge. */
  isMyTeam?: boolean;
}

const stopCardToggle = (event: React.MouseEvent) => event.stopPropagation();

/** The panel that opens under a compact card when it is tapped. */
const ExpandedPanel: React.FC<{ ranking: Ranking; id: string }> = ({ ranking, id }) => {
  const hasGames = ranking.wins + ranking.losses > 0;
  const winPercentage = ranking.winPercentage * 100;
  const sos = ranking.sos ?? 0;

  return (
    <div id={id} className="mt-2.5 pt-2.5 border-t border-border">
      <div className="grid grid-cols-2 gap-2 text-xs mb-3">
        <div>
          <p className="text-muted-foreground">Win %</p>
          <p
            className={cn(
              'font-bold tabular-nums',
              hasGames ? getStandingsPercentageColor(winPercentage) : 'text-muted-foreground'
            )}
          >
            {hasGames ? `${winPercentage.toFixed(1)}%` : '—'}
          </p>
        </div>
        <div>
          <p className="text-muted-foreground">SOS</p>
          <p
            className={cn(
              'font-bold tabular-nums',
              hasGames ? getSosColor(sos) : 'text-muted-foreground'
            )}
          >
            {sos.toFixed(3)}
          </p>
        </div>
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
  showRankChange,
  showDivision,
  isExpanded,
  onToggleExpand,
  prefetchedBadges,
  isMyTeam = false,
}) => {
  const powerScoreBand = getPowerScoreDescription(ranking.powerScore);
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

        {/* Power score - always right-aligned. Also the card's keyboard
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
          <span className="text-xs text-muted-foreground leading-tight">Power</span>{' '}
          {/* The colour is the only cue for how good the number is, so the
              band it falls in is spelled out for screen readers. */}
          <span
            className={cn(
              'text-base font-bold tabular-nums leading-tight',
              getPowerScoreColor(ranking.powerScore)
            )}
            title={powerScoreBand}
          >
            {formatPowerScore(ranking.powerScore)}
          </span>{' '}
          <span className="sr-only">
            {powerScoreBand}, {ranking.teamName} details
          </span>
        </button>
      </div>

      {isExpanded && <ExpandedPanel ranking={ranking} id={panelId} />}
    </EntityCard>
  );
};
