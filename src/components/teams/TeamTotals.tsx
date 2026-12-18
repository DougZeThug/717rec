import {
  Award,
  BarChart,
  Scale,
  Shield,
  Star,
  Swords,
  Target,
  TrendingUp,
  Trophy,
  Users,
  Wind,
  Zap,
} from 'lucide-react';
import React from 'react';

import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import { ErrorDisplay } from '@/components/ui/error-display';
import { PercentileFromResult } from '@/components/ui/PercentileBadge';
import { Skeleton } from '@/components/ui/skeleton';
import { useTeamTotalsComputed } from '@/hooks/career/useTeamTotalsComputed';
import { useLeaguePercentiles } from '@/hooks/useLeaguePercentiles';
import { selectRecentPlayoffFinishes } from '@/utils/career/sortRecentPlayoffFinishes';
import { getPowerScoreColor, getSosColor, getSweepRateColor } from '@/utils/colors';

interface TeamTotalsProps {
  teamId: string;
  standalone?: boolean;
}

// Calculate win percentage for division records
const getWinPct = (wins: number, losses: number): string => {
  const total = wins + losses;
  if (total === 0) return '-';
  return `${((wins / total) * 100).toFixed(0)}%`;
};

const getWinPctColor = (wins: number, losses: number): string => {
  const total = wins + losses;
  if (total === 0) return 'text-muted-foreground';
  const pct = (wins / total) * 100;
  if (pct >= 60) return 'text-emerald-700 dark:text-emerald-400';
  if (pct >= 50) return 'text-blue-600 dark:text-blue-400';
  if (pct >= 40) return 'text-yellow-700 dark:text-yellow-400';
  return 'text-red-600 dark:text-red-400';
};

interface CareerStatTileProps {
  label: string;
  valueClassName: string;
  children: React.ReactNode;
  /** Extra line under the value. */
  footer?: React.ReactNode;
}

// One labelled career number
const CareerStatTile: React.FC<CareerStatTileProps> = ({
  label,
  valueClassName,
  children,
  footer,
}) => (
  <div className="flex flex-col">
    <span className="paper-caps font-inter uppercase text-xs tracking-widest text-muted-foreground">
      {label}
    </span>
    <div className={valueClassName}>{children}</div>
    {footer}
  </div>
);

interface DivisionRecordCardProps {
  name: string;
  icon: React.ReactNode;
  record: { wins: number; losses: number };
}

// Win-loss record in one division; hidden until the team has played in it
const DivisionRecordCard: React.FC<DivisionRecordCardProps> = ({ name, icon, record }) => {
  if (record.wins + record.losses <= 0) return null;

  return (
    <div className="paper-panel flex flex-col p-3 rounded-lg bg-muted/50 border border-border">
      <div className="flex items-center gap-2 mb-1">
        {icon}
        <span className="text-xs font-medium text-muted-foreground">{name}</span>
      </div>
      <div className="font-mono text-base md:text-lg font-semibold tabular-nums">
        {record.wins}-{record.losses}
      </div>
      <span className={`text-xs font-medium ${getWinPctColor(record.wins, record.losses)}`}>
        {getWinPct(record.wins, record.losses)}
      </span>
    </div>
  );
};

const TeamTotals: React.FC<TeamTotalsProps> = ({ teamId, standalone = false }) => {
  const { totals, isLoading, error, refetch } = useTeamTotalsComputed(teamId);
  const { getTeamPercentiles } = useLeaguePercentiles();

  const percentiles = getTeamPercentiles(teamId);

  if (isLoading) {
    if (standalone) {
      return (
        <div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {['totals-skel-1', 'totals-skel-2', 'totals-skel-3', 'totals-skel-4'].map((sk) => (
              <div key={sk} className="space-y-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-6 w-16" />
              </div>
            ))}
          </div>
        </div>
      );
    }
    return (
      <CollapsibleSection
        title="Career Statistics"
        icon={BarChart}
        iconColor="text-purple-500"
        defaultOpen={false}
      >
        <div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {['totals-cs-skel-1', 'totals-cs-skel-2', 'totals-cs-skel-3', 'totals-cs-skel-4'].map(
              (sk) => (
                <div key={sk} className="space-y-2">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-6 w-16" />
                </div>
              )
            )}
          </div>
        </div>
      </CollapsibleSection>
    );
  }

  // A failed read is not "no stats yet": say so and offer a retry. If a refresh
  // fails while old totals exist, keep the old numbers on screen.
  if (error && !totals) {
    const errorContent = (
      <ErrorDisplay
        variant="inline"
        error="We couldn't load career statistics. Please try again."
        onRetry={() => refetch()}
      />
    );
    if (standalone) return errorContent;
    return (
      <CollapsibleSection
        title="Career Statistics"
        icon={BarChart}
        iconColor="text-purple-500"
        defaultOpen={false}
      >
        {errorContent}
      </CollapsibleSection>
    );
  }

  if (!totals) {
    const emptyContent = (
      <div className="text-center py-8">
        <BarChart className="size-10 mx-auto text-muted-foreground/40 mb-3" />
        <p className="text-sm font-medium text-muted-foreground">No career statistics available</p>
        <p className="text-xs text-muted-foreground/70 mt-1">
          Stats will appear after playing matches
        </p>
      </div>
    );
    if (standalone) return emptyContent;
    return (
      <CollapsibleSection
        title="Career Statistics"
        icon={BarChart}
        iconColor="text-purple-500"
        defaultOpen={false}
      >
        {emptyContent}
      </CollapsibleSection>
    );
  }

  const hasDivisionRecords =
    totals.division_records &&
    (totals.division_records.competitive.wins + totals.division_records.competitive.losses > 0 ||
      totals.division_records.intermediate.wins + totals.division_records.intermediate.losses > 0 ||
      totals.division_records.recreational.wins + totals.division_records.recreational.losses > 0);

  const mainContent = (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4 md:gap-6">
        <CareerStatTile
          label="Career Record"
          valueClassName="font-mono text-base md:text-lg font-medium tabular-nums text-foreground flex items-center gap-2"
        >
          <Trophy size={16} className="shrink-0" />
          {totals.career_match_wins}-{totals.career_match_losses}
          {percentiles && (
            <PercentileFromResult result={percentiles.winPercentage} statName="Win %" />
          )}
        </CareerStatTile>

        <CareerStatTile
          label="Career Games"
          valueClassName="font-mono text-base md:text-lg font-medium tabular-nums text-foreground flex items-center"
        >
          <Target size={16} className="mr-2" />
          {totals.career_game_wins}-{totals.career_game_losses}
        </CareerStatTile>

        <CareerStatTile
          label="Playoff Record"
          valueClassName="font-mono text-base md:text-lg font-medium tabular-nums text-foreground flex items-center"
        >
          <Trophy size={16} className="mr-2" />
          {totals.career_playoff_wins}-{totals.career_playoff_losses}
        </CareerStatTile>

        <CareerStatTile
          label="Championships"
          valueClassName="font-mono text-base md:text-lg font-medium tabular-nums text-foreground flex items-center"
        >
          <Award size={16} className="mr-2" />
          {totals.championships || 0}
        </CareerStatTile>

        <CareerStatTile
          label="Runner-ups"
          valueClassName="font-mono text-base md:text-lg font-medium tabular-nums text-foreground flex items-center"
        >
          <TrendingUp size={16} className="mr-2" />
          {totals.runner_ups || 0}
        </CareerStatTile>

        <CareerStatTile
          label="Career Power Score"
          valueClassName={`font-mono text-base md:text-lg font-medium tabular-nums flex items-center gap-2 ${getPowerScoreColor(totals.career_power_score)}`}
        >
          <Zap size={16} className="shrink-0" />
          {totals.career_power_score.toFixed(1)}
          {percentiles && (
            <PercentileFromResult result={percentiles.powerScore} statName="Power Score" />
          )}
        </CareerStatTile>

        <CareerStatTile
          label="Career Sweep Rate"
          valueClassName={`font-mono text-base md:text-lg font-medium tabular-nums flex items-center gap-2 ${getSweepRateColor(totals.career_sweep_rate)}`}
          footer={
            <span className="text-xs tabular-nums text-muted-foreground mt-1">
              {totals.career_sweeps} sweeps /{' '}
              {totals.career_match_wins + totals.career_match_losses} matches
            </span>
          }
        >
          <Wind size={16} className="shrink-0" />
          {totals.career_sweep_rate.toFixed(1)}%
        </CareerStatTile>

        {totals.career_clutch_game3s > 0 && (
          <CareerStatTile
            label="Career Clutch Win %"
            valueClassName="font-mono text-base md:text-lg font-medium tabular-nums flex items-center gap-2 text-foreground"
            footer={
              <span className="text-xs tabular-nums text-muted-foreground mt-1">
                {totals.career_clutch_wins} wins / {totals.career_clutch_game3s} game-3s
              </span>
            }
          >
            <Swords size={16} className="shrink-0" />
            {totals.career_clutch_win_pct.toFixed(1)}%
          </CareerStatTile>
        )}

        <CareerStatTile
          label="Career SOS"
          valueClassName={`font-mono text-base md:text-lg font-medium tabular-nums flex items-center gap-2 ${totals.career_sos > 0 ? getSosColor(totals.career_sos) : 'text-muted-foreground'}`}
        >
          <Scale size={16} className="shrink-0" />
          {totals.career_match_wins + totals.career_match_losses > 0
            ? totals.career_sos.toFixed(3)
            : 'N/A'}
          {percentiles && totals.career_match_wins + totals.career_match_losses > 0 && (
            <PercentileFromResult result={percentiles.sos} statName="Strength of Schedule" />
          )}
        </CareerStatTile>
      </div>

      {hasDivisionRecords && (
        <div className="mt-4 md:mt-6 pt-4 border-t border-border">
          <span className="paper-caps font-inter uppercase text-xs tracking-widest text-muted-foreground mb-3 block">
            Records by Division
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
            <DivisionRecordCard
              name="Competitive"
              icon={<Shield size={14} className="text-red-500" />}
              record={totals.division_records.competitive}
            />
            <DivisionRecordCard
              name="Intermediate"
              icon={<Users size={14} className="text-blue-500" />}
              record={totals.division_records.intermediate}
            />
            <DivisionRecordCard
              name="Recreational"
              icon={<Star size={14} className="text-green-500" />}
              record={totals.division_records.recreational}
            />
          </div>
        </div>
      )}

      {totals.playoff_finishes && totals.playoff_finishes.length > 0 && (
        <div className="mt-4 md:mt-6 pt-4 border-t border-border">
          <span className="paper-caps font-inter uppercase text-xs tracking-widest text-muted-foreground mb-3 block">
            Recent Playoff Finishes
          </span>
          <div className="flex flex-wrap gap-2">
            {/* Newest season first; the stored list is in rank order for the Power Score. */}
            {selectRecentPlayoffFinishes(totals.playoff_finishes).map((finish) => (
              <div
                key={`${finish.season_name}-${finish.division_name}-${finish.rank}`}
                className="paper-tag px-2 py-1 text-xs border"
              >
                #{finish.rank} · {finish.season_name}{' '}
                <span className="opacity-70">({finish.division_name})</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );

  if (standalone) return mainContent;

  return (
    <CollapsibleSection
      title="Career Statistics"
      icon={BarChart}
      iconColor="text-purple-500"
      defaultOpen={false}
      headingId="career-heading"
    >
      {mainContent}
    </CollapsibleSection>
  );
};

export default React.memo(TeamTotals);
