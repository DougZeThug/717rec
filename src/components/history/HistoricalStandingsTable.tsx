import { Crown, Medal, Trophy } from 'lucide-react';
import React, { CSSProperties, useCallback } from 'react';

import { PaperPlacementSeal } from '@/components/badges/PaperBadge';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { EntityCard } from '@/components/ui/entity-card';
import { InlineEmptyState } from '@/components/ui/inline-empty-state';
import { PowerScoreDisplay } from '@/components/ui/PowerScoreDisplay';
import { VirtualizedList } from '@/components/ui/VirtualizedList';
import { useIsMobile } from '@/hooks/useMobile';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { useVirtualization } from '@/hooks/useVirtualization';
import { cn } from '@/lib/utils';
import { getPowerScoreColor, getSosColor } from '@/utils/colors';

import TeamNameLink from './TeamNameLink';

interface SeasonData {
  team_id: string;
  season_id: string;
  match_wins: number;
  match_losses: number;
  game_wins: number;
  game_losses: number;
  sos: number | null;
  power_score: number | null;
  champion: boolean;
  runner_up: boolean;
  division_name: string | null;
  team_name: string;
  team_logo_url: string | null;
  team_image_url: string | null;
  playoff_rank: number | null;
}

interface HistoricalStandingsTableProps {
  teams: SeasonData[];
}

const getWinPercentageColor = (percentage: number): string => {
  if (percentage >= 75) return 'text-green-700 dark:text-green-500';
  if (percentage >= 60) return 'text-blue-600 dark:text-blue-400';
  if (percentage >= 40) return 'text-orange-700 dark:text-orange-400';
  return 'text-red-600 dark:text-red-400';
};

// Small stat cell for mobile grid — matches RankingCard style
const StatCell: React.FC<{
  label: string;
  value: string;
  colorClass?: string;
  isWinterTheme: boolean;
}> = ({ label, value, colorClass, isWinterTheme }) => (
  <div className="rounded-md bg-muted/50 px-2 py-1.5 flex flex-col items-center">
    <span
      className={cn(
        'text-xs leading-tight uppercase tracking-wider',
        isWinterTheme ? 'text-white/50' : 'text-muted-foreground'
      )}
    >
      {label}
    </span>
    <span className={cn('text-sm font-bold tabular-nums', colorClass)}>{value}</span>
  </div>
);

// Mobile stats area: PowerScoreGauge + 2x2 grid
const MobileStatsArea: React.FC<{
  team: SeasonData;
  winPercentage: number;
  isWinterTheme: boolean;
}> = ({ team, winPercentage, isWinterTheme }) => (
  <div className="flex items-center gap-3 mt-2">
    <PowerScoreDisplay
      score={team.power_score}
      source="team_season_stats"
      display="gauge"
      size="sm"
      showLabel
    />
    <div className="grid grid-cols-2 gap-1 flex-1">
      <StatCell
        label="Win%"
        value={`${winPercentage.toFixed(1)}%`}
        colorClass={getWinPercentageColor(winPercentage)}
        isWinterTheme={isWinterTheme}
      />
      <StatCell
        label="SOS"
        value={team.sos?.toFixed(3) ?? '-'}
        colorClass={getSosColor(team.sos)}
        isWinterTheme={isWinterTheme}
      />
      <StatCell
        label="Games"
        value={`${team.game_wins}-${team.game_losses}`}
        isWinterTheme={isWinterTheme}
      />
      <StatCell
        label="Game%"
        value={
          team.game_wins + team.game_losses > 0
            ? `${((team.game_wins / (team.game_wins + team.game_losses)) * 100).toFixed(1)}%`
            : '0.0%'
        }
        colorClass={getWinPercentageColor(
          team.game_wins + team.game_losses > 0
            ? (team.game_wins / (team.game_wins + team.game_losses)) * 100
            : 0
        )}
        isWinterTheme={isWinterTheme}
      />
    </div>
  </div>
);

/**
 * Champion and runner-up marks before the team name. Paper prints the round
 * seals (orange champion, navy runner-up); winter keeps the crown and medal.
 */
const PlacementMark: React.FC<{ team: SeasonData; isWinterTheme: boolean }> = ({
  team,
  isWinterTheme,
}) => {
  const marks: { key: 'champion' | 'runner_up'; label: string }[] = [];
  // An admin edit can leave both flags on one row: show both, not just one.
  if (team.champion) marks.push({ key: 'champion', label: 'Champion' });
  if (team.runner_up) marks.push({ key: 'runner_up', label: 'Runner-up' });
  if (marks.length === 0) return null;
  return (
    <>
      {marks.map(({ key, label }) => (
        <React.Fragment key={key}>
          {!isWinterTheme ? (
            <PaperPlacementSeal placement={key} className="size-5" />
          ) : key === 'champion' ? (
            <Crown className="size-4 text-amber-700 dark:text-yellow-500 shrink-0" />
          ) : (
            <Medal className="size-4 text-muted-foreground shrink-0" />
          )}
          <span className="sr-only">{label}</span>
        </React.Fragment>
      ))}
    </>
  );
};

/**
 * The playoff finish to write as "#N" on a phone card, or null when the crown or the medal
 * already says it (or when the team has no finish). It is the same number as the Rank column
 * on a wide screen. An admin edit can leave a champion with another rank, or rank 1 with no
 * champion flag, so the rule follows the number: only a crown with rank 1, or a medal with
 * rank 2, hides it.
 */
const getPhoneRankLabel = (team: SeasonData): number | null => {
  const rank = team.playoff_rank;
  // No finish, or a finish of 0: the wide screen's Rank column shows a dash for both.
  if (!rank) return null;
  if (team.champion && rank === 1) return null;
  if (team.runner_up && rank === 2) return null;
  return rank;
};

// Mobile row component — EntityCard + PowerScoreGauge layout (matching RankingCard)
const MobileTeamRow: React.FC<{
  team: SeasonData;
  style: CSSProperties;
  isWinterTheme: boolean;
}> = ({ team, style, isWinterTheme }) => {
  const winPercentage =
    team.match_wins + team.match_losses > 0
      ? (team.match_wins / (team.match_wins + team.match_losses)) * 100
      : 0;
  const phoneRank = getPhoneRankLabel(team);

  return (
    <div style={style} className="pb-2">
      <EntityCard
        isInteractive={false}
        withGradient={!isWinterTheme}
        className={cn(
          // paper-box: a thin ink frame on the paper page, no white card.
          'paper-panel paper-box p-3',
          // Paper: the seal colours (orange champion, navy runner-up).
          team.champion &&
            (isWinterTheme
              ? 'border-l-[3px] border-l-yellow-400'
              : 'paper-edge-champion border-l-[3px] border-l-paper-orange'),
          team.runner_up &&
            (isWinterTheme
              ? 'border-l-[3px] border-l-gray-400'
              : 'paper-edge-runner-up border-l-[3px] border-l-paper-navy dark:border-l-[#b4b8ff]')
        )}
      >
        {/* Header row: badge + logo + name + record */}
        <div className="flex items-center gap-2">
          <PlacementMark team={team} isWinterTheme={isWinterTheme} />
          {phoneRank !== null && (
            <span
              className={cn(
                'text-xs font-semibold tabular-nums shrink-0',
                isWinterTheme ? 'text-white/60' : 'text-muted-foreground'
              )}
            >
              <span className="sr-only">Playoff rank </span>#{phoneRank}
            </span>
          )}
          <TeamLogo
            imageUrl={team.team_image_url || team.team_logo_url}
            teamName={team.team_name}
            size="sm"
            className="shrink-0"
          />
          <TeamNameLink
            name={team.team_name}
            tapArea="large"
            className={cn(
              'font-semibold text-sm line-clamp-2 break-words',
              isWinterTheme ? 'text-white' : 'text-foreground'
            )}
          />
          <span
            className={cn(
              'ml-auto font-bold text-sm tabular-nums shrink-0',
              isWinterTheme ? 'text-white' : 'text-foreground'
            )}
          >
            {team.match_wins}-{team.match_losses}
          </span>
        </div>

        {/* Stats area: PowerScoreGauge + 2x2 grid */}
        <MobileStatsArea team={team} winPercentage={winPercentage} isWinterTheme={isWinterTheme} />
      </EntityCard>
    </div>
  );
};

// Desktop table row component
const DesktopTeamRow: React.FC<{
  team: SeasonData;
  style: CSSProperties;
  isWinterTheme: boolean;
}> = ({ team, style, isWinterTheme }) => {
  const winPercentage =
    team.match_wins + team.match_losses > 0
      ? (team.match_wins / (team.match_wins + team.match_losses)) * 100
      : 0;
  const gameWinPercentage =
    team.game_wins + team.game_losses > 0
      ? (team.game_wins / (team.game_wins + team.game_losses)) * 100
      : 0;

  return (
    <div
      style={style}
      className={cn(
        'flex items-center text-sm transition-colors duration-150 rounded-md mx-1 my-0.5',
        isWinterTheme
          ? cn(
              'hover:bg-white/5',
              team.champion &&
                'bg-yellow-500/10 hover:bg-yellow-500/15 border-l-[3px] border-l-yellow-400',
              team.runner_up && 'bg-white/5 hover:bg-white/10 border-l-[3px] border-l-gray-400',
              !team.champion && !team.runner_up && 'border-l-[3px] border-l-transparent'
            )
          : cn(
              'hover:bg-accent/50',
              // Paper: the seal colours (orange champion, navy runner-up).
              team.champion &&
                'bg-paper-orange/10 hover:bg-paper-orange/15 border-l-[3px] border-l-paper-orange',
              team.runner_up &&
                'bg-muted/50 hover:bg-muted border-l-[3px] border-l-paper-navy dark:border-l-[#b4b8ff]',
              !team.champion && !team.runner_up && 'border-l-[3px] border-l-transparent'
            )
      )}
    >
      <div
        className={cn(
          'py-2 px-2 w-14 text-center shrink-0 tabular-nums',
          isWinterTheme ? 'text-white/60' : 'text-muted-foreground'
        )}
      >
        {team.playoff_rank || '-'}
      </div>
      <div className="py-2 px-2 flex-1 min-w-[120px]">
        <div className="flex items-center gap-2">
          <PlacementMark team={team} isWinterTheme={isWinterTheme} />
          <TeamLogo
            imageUrl={team.team_image_url || team.team_logo_url}
            teamName={team.team_name}
            size="sm"
            className="shrink-0"
          />
          <TeamNameLink
            name={team.team_name}
            tapArea="large"
            className={cn(
              'block font-medium truncate',
              isWinterTheme ? 'text-white' : 'text-foreground'
            )}
          />
        </div>
      </div>
      <div
        className={cn(
          'py-2 px-2 text-center font-semibold tabular-nums w-16 shrink-0',
          isWinterTheme ? 'text-white' : 'text-foreground'
        )}
      >
        {team.match_wins}-{team.match_losses}
      </div>
      <div
        className={cn(
          'py-2 px-2 text-center font-medium tabular-nums w-16 shrink-0',
          getWinPercentageColor(winPercentage)
        )}
      >
        {winPercentage.toFixed(1)}%
      </div>
      <div
        className={cn(
          'py-2 px-2 text-center tabular-nums w-16 shrink-0',
          isWinterTheme ? 'text-white/80' : 'text-muted-foreground'
        )}
      >
        {team.game_wins}-{team.game_losses}
      </div>
      <div
        className={cn(
          'py-2 px-2 text-center font-medium tabular-nums w-16 shrink-0',
          getWinPercentageColor(gameWinPercentage)
        )}
      >
        {gameWinPercentage.toFixed(1)}%
      </div>
      <div
        className={cn(
          'py-2 px-2 text-center font-medium tabular-nums w-14 shrink-0',
          getPowerScoreColor(team.power_score ? team.power_score * 100 : null)
        )}
      >
        {team.power_score ? (team.power_score * 100).toFixed(1) : '-'}
      </div>
      <div
        className={cn(
          'py-2 px-2 text-center font-medium tabular-nums w-16 shrink-0',
          getSosColor(team.sos)
        )}
      >
        {team.sos?.toFixed(3) || '-'}
      </div>
    </div>
  );
};

const HistoricalStandingsTable: React.FC<HistoricalStandingsTableProps> = ({ teams }) => {
  const isMobile = useIsMobile();
  const { isWinterTheme } = useSeasonalThemeBase();
  const { shouldVirtualize } = useVirtualization({ itemCount: teams.length, threshold: 30 });

  const renderMobileRow = useCallback(
    (team: SeasonData, _index: number, style: CSSProperties) => (
      <MobileTeamRow key={team.team_id} team={team} style={style} isWinterTheme={isWinterTheme} />
    ),
    [isWinterTheme]
  );

  const renderDesktopRow = useCallback(
    (team: SeasonData, _index: number, style: CSSProperties) => (
      <DesktopTeamRow key={team.team_id} team={team} style={style} isWinterTheme={isWinterTheme} />
    ),
    [isWinterTheme]
  );

  // Empty-state early return moved AFTER all hook calls (Rules of Hooks).
  if (teams.length === 0) {
    return (
      <InlineEmptyState
        icon={Trophy}
        message="No Standings Available"
        description="Team standings will appear once match data is recorded for this season."
      />
    );
  }

  if (isMobile) {
    if (shouldVirtualize) {
      return (
        <VirtualizedList
          items={teams}
          rowHeight={140}
          height={Math.min(teams.length * 140, 600)}
          renderRow={renderMobileRow}
          overscanCount={3}
        />
      );
    }

    return (
      <div className="space-y-2">
        {teams.map((team) => (
          <MobileTeamRow key={team.team_id} team={team} style={{}} isWinterTheme={isWinterTheme} />
        ))}
      </div>
    );
  }

  // Desktop view
  const tableHeader = (
    <div
      className={cn(
        'flex items-center text-xs font-semibold uppercase tracking-wider rounded-t-lg px-1',
        isWinterTheme
          ? 'border-b border-white/10 text-white/50 bg-white/5'
          : 'border-b border-border text-muted-foreground bg-muted/30'
      )}
    >
      <div className="py-2.5 px-2 w-14 text-center shrink-0">Rank</div>
      <div className="py-2.5 px-2 flex-1 min-w-[120px]">Team</div>
      <div className="py-2.5 px-2 text-center w-16 shrink-0">W-L</div>
      <div className="py-2.5 px-2 text-center w-16 shrink-0">Win%</div>
      <div className="py-2.5 px-2 text-center w-16 shrink-0">Games</div>
      <div className="py-2.5 px-2 text-center w-16 shrink-0">Game%</div>
      <div className="py-2.5 px-2 text-center w-14 shrink-0">Power</div>
      <div className="py-2.5 px-2 text-center w-16 shrink-0">SOS</div>
    </div>
  );

  if (shouldVirtualize) {
    return (
      <div
        className={cn(
          'overflow-x-auto rounded-lg border',
          isWinterTheme ? 'border-white/10' : 'border-border'
        )}
      >
        {tableHeader}
        <VirtualizedList
          items={teams}
          rowHeight={44}
          height={Math.min(teams.length * 44, 500)}
          renderRow={renderDesktopRow}
          overscanCount={5}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'overflow-x-auto rounded-lg border',
        isWinterTheme ? 'border-white/10' : 'border-border'
      )}
    >
      {tableHeader}
      <div>
        {teams.map((team) => (
          <DesktopTeamRow key={team.team_id} team={team} style={{}} isWinterTheme={isWinterTheme} />
        ))}
      </div>
    </div>
  );
};

export default React.memo(HistoricalStandingsTable);
