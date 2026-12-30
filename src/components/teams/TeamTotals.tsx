import { BarChart } from 'lucide-react';
import React from 'react';

import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import { ErrorDisplay } from '@/components/ui/error-display';
import { PercentileFromResult } from '@/components/ui/PercentileBadge';
import { Skeleton } from '@/components/ui/skeleton';
import { useTeamTotalsComputed } from '@/hooks/career/useTeamTotalsComputed';
import { useLeaguePercentiles } from '@/hooks/useLeaguePercentiles';
import type { CareerFigure } from '@/types/career';
import { countText, isInReview, UNDER_REVIEW } from '@/utils/career/careerReview';
import { getPowerScoreColor, getSosColor, getSweepRateColor } from '@/utils/colors';
import { formatOrdinal } from '@/utils/percentileUtils';

import PlayoffHistoryList from './PlayoffHistoryList';
import { useDeniedSeasons, withoutDeniedFinish } from './seasonCard/deniedSeason';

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
  label: React.ReactNode;
  /** Colour and layout extras for the value line. */
  valueClassName?: string;
  /** Headline numbers (record, titles, Power Score) print large. */
  primary?: boolean;
  children: React.ReactNode;
  /** Extra line under the value. */
  footer?: React.ReactNode;
  /** A corrected result leaves the figure open: the tile says so and shows no number. */
  inReview?: boolean;
}

const IN_REVIEW_VALUE = 'mt-1.5 text-sm text-muted-foreground';

// Value type: big poster numbers for the headline stats, mono for the rest.
const PRIMARY_VALUE =
  'paper-num font-mono font-semibold text-xl sm:text-2xl md:text-3xl leading-none tabular-nums mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1';
const SECONDARY_VALUE =
  'font-mono text-base font-medium tabular-nums mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1';

// One labelled career number
const CareerStatTile: React.FC<CareerStatTileProps> = ({
  label,
  valueClassName = 'text-foreground',
  primary = false,
  children,
  footer,
  inReview = false,
}) => (
  <div className="flex flex-col min-w-0">
    {/* A headline label keeps two lines of room on a phone, so the big
        numbers in the row line up when one label wraps. Under 360px "Career
        Power Score" takes three lines, so the room is three there. */}
    <span
      className={`font-inter text-xs text-muted-foreground ${primary ? 'min-h-12 min-[360px]:min-h-8 sm:min-h-0' : ''}`}
    >
      {label}
    </span>
    {inReview ? (
      <div className={IN_REVIEW_VALUE}>{UNDER_REVIEW}</div>
    ) : (
      <>
        <div className={`${primary ? PRIMARY_VALUE : SECONDARY_VALUE} ${valueClassName}`}>
          {children}
        </div>
        {footer}
      </>
    )}
  </div>
);

interface DivisionRecordCardProps {
  name: string;
  record: { wins: number; losses: number };
}

// Win-loss record in one division; hidden until the team has played in it
const DivisionRecordCard: React.FC<DivisionRecordCardProps> = ({ name, record }) => {
  if (record.wins + record.losses <= 0) return null;

  return (
    <div className="paper-panel flex flex-col p-3 rounded-lg bg-muted/50 border border-border">
      {/* The name says which division; no coloured icon beside it. */}
      <span className="text-xs font-medium text-muted-foreground mb-1">{name}</span>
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
  const deniedSeasons = useDeniedSeasons();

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
      <CollapsibleSection title="Career Statistics" icon={BarChart} defaultOpen={false}>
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
      <CollapsibleSection title="Career Statistics" icon={BarChart} defaultOpen={false}>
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
      <CollapsibleSection title="Career Statistics" icon={BarChart} defaultOpen={false}>
        {emptyContent}
      </CollapsibleSection>
    );
  }

  const { championships, runnerUps, finishes } = withoutDeniedFinish(totals, deniedSeasons);
  const reviewed = { inReview: totals.in_review };
  const titles = countText(reviewed, 'championships', championships);
  const seconds = countText(reviewed, 'runnerUps', runnerUps);
  const isHeld = (figure: CareerFigure) => isInReview(reviewed, figure);
  const hasDivisionRecords =
    totals.division_records &&
    (totals.division_records.competitive.wins + totals.division_records.competitive.losses > 0 ||
      totals.division_records.intermediate.wins + totals.division_records.intermediate.losses > 0 ||
      totals.division_records.recreational.wins + totals.division_records.recreational.losses > 0);

  const mainContent = (
    <>
      {/* Headline numbers first, large; the supporting numbers below, smaller. */}
      <div className="grid grid-cols-3 gap-4 md:gap-6 pb-4 border-b border-border">
        <CareerStatTile label="Career Record" primary inReview={isHeld('careerMatchWins')}>
          {totals.career_match_wins}-{totals.career_match_losses}
          {percentiles && (
            <PercentileFromResult result={percentiles.winPercentage} statName="Win %" />
          )}
        </CareerStatTile>

        {/* "Championships" is wider than a third of a 320-390px phone and ran
            into the next label; the phone prints "Titles", as the Standings
            table does. Screen readers hear the full word. */}
        <CareerStatTile
          label={
            <>
              <span aria-hidden="true" className="sm:hidden">
                Titles
              </span>
              <span className="sr-only sm:not-sr-only">Championships</span>
            </>
          }
          primary
          inReview={titles === UNDER_REVIEW}
        >
          {titles}
        </CareerStatTile>

        <CareerStatTile
          label="Career Power Score"
          primary
          inReview={isHeld('careerPowerScore')}
          valueClassName={getPowerScoreColor(totals.career_power_score)}
          footer={
            percentiles &&
            percentiles.powerScore.total > 0 && (
              // Hidden from screen readers: the pill already says it.
              <span aria-hidden="true" className="text-xs text-muted-foreground mt-1">
                {formatOrdinal(percentiles.powerScore.rank)} of {percentiles.powerScore.total}{' '}
                current teams
              </span>
            )
          }
        >
          {totals.career_power_score.toFixed(1)}
          {percentiles && (
            <PercentileFromResult result={percentiles.powerScore} statName="Power Score" />
          )}
        </CareerStatTile>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 md:gap-6 mt-4">
        <CareerStatTile label="Career Games" inReview={isHeld('careerGameWins')}>
          {totals.career_game_wins}-{totals.career_game_losses}
        </CareerStatTile>

        <CareerStatTile label="Playoff Record">
          {totals.career_playoff_wins}-{totals.career_playoff_losses}
        </CareerStatTile>

        <CareerStatTile label="Runner-ups" inReview={seconds === UNDER_REVIEW}>
          {seconds}
        </CareerStatTile>

        <CareerStatTile
          label="Career Sweep Rate"
          inReview={isHeld('careerSweepRate')}
          valueClassName={getSweepRateColor(totals.career_sweep_rate)}
          footer={
            <span className="text-xs tabular-nums text-muted-foreground mt-1">
              {totals.career_sweeps} {totals.career_sweeps === 1 ? 'sweep' : 'sweeps'} /{' '}
              {totals.career_match_wins + totals.career_match_losses} matches
            </span>
          }
        >
          {totals.career_sweep_rate.toFixed(1)}%
        </CareerStatTile>

        {totals.career_clutch_game3s > 0 && (
          <CareerStatTile
            label="Career Clutch Win %"
            footer={
              <span className="text-xs tabular-nums text-muted-foreground mt-1">
                {totals.career_clutch_wins} wins / {totals.career_clutch_game3s} game-3s
              </span>
            }
          >
            {totals.career_clutch_win_pct.toFixed(1)}%
          </CareerStatTile>
        )}

        <CareerStatTile
          label="Career SOS"
          inReview={isHeld('careerSos')}
          valueClassName={
            totals.career_sos > 0 ? getSosColor(totals.career_sos) : 'text-muted-foreground'
          }
        >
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
          <span className="paper-caps font-inter uppercase text-xs tracking-widest text-muted-foreground mb-1 block">
            Records by Division
          </span>
          <p className="text-xs text-muted-foreground mb-3">
            Regular season by the opponent&apos;s division, playoffs by the bracket. Byes don&apos;t
            count.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
            <DivisionRecordCard name="Competitive" record={totals.division_records.competitive} />
            <DivisionRecordCard name="Intermediate" record={totals.division_records.intermediate} />
            <DivisionRecordCard name="Recreational" record={totals.division_records.recreational} />
          </div>
        </div>
      )}

      <div className="mt-4 md:mt-6 pt-4 border-t border-border">
        <span className="paper-caps font-inter uppercase text-xs tracking-widest text-muted-foreground mb-3 block">
          Playoff History
        </span>
        {/* Every finish, newest season first; the stored list stays in rank
            order for the Power Score. No finishes: one plain line. */}
        <PlayoffHistoryList teamId={teamId} finishes={finishes} />
      </div>
    </>
  );

  if (standalone) return mainContent;

  return (
    <CollapsibleSection
      title="Career Statistics"
      icon={BarChart}
      defaultOpen={false}
      headingId="career-heading"
    >
      {mainContent}
    </CollapsibleSection>
  );
};

export default React.memo(TeamTotals);
