import { Medal, Trophy } from 'lucide-react';
import React from 'react';

import { ErrorDisplay } from '@/components/ui/error-display';
import { PercentileFromResult } from '@/components/ui/PercentileBadge';
import type { TeamComparisonData, TeamComparisonSide } from '@/hooks/useTeamComparison';
import type { CareerFigure } from '@/types/career';
import { countText, isInReview, UNDER_REVIEW } from '@/utils/career/careerReview';
import type { PercentileResult } from '@/utils/percentileUtils';

import { ComparisonStatRow } from './ComparisonStatRow';
import { SeriesTicket } from './SeriesTicket';

interface TeamComparisonViewProps {
  team1: TeamComparisonSide;
  team2: TeamComparisonSide;
  headToHead: TeamComparisonData['headToHead'];
  headToHeadError?: boolean;
  /** A career totals read failed: show a message and Retry in place of the stat cards. */
  totalsError?: boolean;
  onRetryTotals?: () => void;
}

const formatPct = (value: number) => `${value.toFixed(1)}%`;

/**
 * A record read as a rate, so a row showing "3-9" is judged as 3-9 rather than
 * as 3. Ranking on the wins alone marked a 3-9 team ahead of a 2-0 one.
 *
 * A team with no games in the tier rates 0: it loses to any team with a win and
 * ties another team with none. Not reusing a shared win-percentage helper:
 * this stays a small local ratio.
 */
const winRate = (wins: number, losses: number) => (wins + losses > 0 ? wins / (wins + losses) : 0);

interface WinsAndLosses {
  wins?: number;
  losses?: number;
}

/** A row of two W-L records, marked by win rate. A side with nothing to show reads 0-0. */
const RecordRow: React.FC<{
  label: string;
  record1: WinsAndLosses | undefined;
  record2: WinsAndLosses | undefined;
  percentile1?: PercentileResult;
  percentile2?: PercentileResult;
  isInReview1?: boolean;
  isInReview2?: boolean;
}> = ({ label, record1, record2, ...rest }) => {
  const { wins: wins1 = 0, losses: losses1 = 0 } = record1 ?? {};
  const { wins: wins2 = 0, losses: losses2 = 0 } = record2 ?? {};

  return (
    <ComparisonStatRow
      label={label}
      value1={`${wins1}-${losses1}`}
      value2={`${wins2}-${losses2}`}
      numericValue1={winRate(wins1, losses1)}
      numericValue2={winRate(wins2, losses2)}
      {...rest}
    />
  );
};

/**
 * The three cards are separate components so each one's branching stays its
 * own. Together in TeamComparisonView they gave that single function a
 * cyclomatic complexity in the fifties -- every `t1?.x || 0` is a branch and
 * there are dozens -- which React Doctor flags. Nothing here is shared with
 * anything outside this file, so they stay local to it.
 */
interface CardProps {
  team1: TeamComparisonSide;
  team2: TeamComparisonSide;
}

/**
 * A card's title and both names, each over its own column. The ticket at the
 * top of the page has scrolled away by the second card.
 */
const CardHeader: React.FC<CardProps & { title: string }> = ({ title, team1, team2 }) => (
  <div className="border-b border-border pb-2">
    <h2 className="text-sm font-semibold text-muted-foreground mb-2 text-center uppercase tracking-wide">
      {title}
    </h2>
    <div className="flex items-end justify-between gap-6 text-sm font-semibold leading-tight [overflow-wrap:anywhere]">
      <span className="min-w-0 flex-1">{team1.name}</span>
      <span className="min-w-0 flex-1 text-right">{team2.name}</span>
    </div>
  </div>
);

/** Which side's career figure a corrected result leaves open, for one row. */
const reviewOf = ({ team1, team2 }: CardProps, figure: CareerFigure) => ({
  isInReview1: isInReview({ inReview: team1.totals?.in_review }, figure),
  isInReview2: isInReview({ inReview: team2.totals?.in_review }, figure),
});

const CareerStatsCard: React.FC<CardProps> = (teams) => {
  const { team1, team2 } = teams;
  const t1 = team1.totals;
  const t2 = team2.totals;
  const p1 = team1.percentiles;
  const p2 = team2.percentiles;

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <CardHeader title="Career Statistics" team1={team1} team2={team2} />

      <RecordRow
        label="Match Record"
        record1={{ wins: t1?.career_match_wins, losses: t1?.career_match_losses }}
        record2={{ wins: t2?.career_match_wins, losses: t2?.career_match_losses }}
        {...reviewOf(teams, 'careerMatchWins')}
      />

      <ComparisonStatRow
        label="Win %"
        value1={formatPct(team1.winPct)}
        value2={formatPct(team2.winPct)}
        numericValue1={team1.winPct}
        numericValue2={team2.winPct}
        percentile1={p1?.winPercentage}
        percentile2={p2?.winPercentage}
        {...reviewOf(teams, 'careerWinPercentage')}
      />

      <ComparisonStatRow
        label="Game Win %"
        value1={formatPct(team1.gameWinPct)}
        value2={formatPct(team2.gameWinPct)}
        numericValue1={team1.gameWinPct}
        numericValue2={team2.gameWinPct}
        percentile1={p1?.gameWinPercentage}
        percentile2={p2?.gameWinPercentage}
        {...reviewOf(teams, 'careerGameWinPercentage')}
      />

      <ComparisonStatRow
        label="Power Score"
        value1={(t1?.career_power_score || 0).toFixed(1)}
        value2={(t2?.career_power_score || 0).toFixed(1)}
        numericValue1={t1?.career_power_score || 0}
        numericValue2={t2?.career_power_score || 0}
        percentile1={p1?.powerScore}
        percentile2={p2?.powerScore}
        {...reviewOf(teams, 'careerPowerScore')}
      />

      <ComparisonStatRow
        label="SOS"
        value1={(t1?.career_sos || 0).toFixed(3)}
        value2={(t2?.career_sos || 0).toFixed(3)}
        numericValue1={t1?.career_sos || 0}
        numericValue2={t2?.career_sos || 0}
        percentile1={p1?.sos}
        percentile2={p2?.sos}
        {...reviewOf(teams, 'careerSos')}
      />

      <ComparisonStatRow
        label="Sweep Rate"
        value1={formatPct(t1?.career_sweep_rate || 0)}
        value2={formatPct(t2?.career_sweep_rate || 0)}
        numericValue1={t1?.career_sweep_rate || 0}
        numericValue2={t2?.career_sweep_rate || 0}
        percentile1={p1?.sweepRate}
        percentile2={p2?.sweepRate}
        {...reviewOf(teams, 'careerSweepRate')}
      />
    </div>
  );
};

/** Titles or second places of one side: the number, or what it can be. */
const PlaceCount: React.FC<{
  totals: TeamComparisonSide['totals'];
  figure: 'championships' | 'runnerUps';
}> = ({ totals, figure }) => {
  const count = (figure === 'championships' ? totals?.championships : totals?.runner_ups) ?? 0;
  const text = countText({ inReview: totals?.in_review }, figure, count);
  return text === UNDER_REVIEW ? (
    <span className="text-sm text-muted-foreground">{text}</span>
  ) : (
    <span className="font-semibold">{text}</span>
  );
};

const PlayoffStatsCard: React.FC<CardProps> = ({ team1, team2 }) => {
  const t1 = team1.totals;
  const t2 = team2.totals;
  const p1 = team1.percentiles;
  const p2 = team2.percentiles;

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <CardHeader title="Playoff Performance" team1={team1} team2={team2} />

      <RecordRow
        label="Playoff Record"
        record1={{ wins: t1?.career_playoff_wins, losses: t1?.career_playoff_losses }}
        record2={{ wins: t2?.career_playoff_wins, losses: t2?.career_playoff_losses }}
        percentile1={p1?.playoffWinPercentage}
        percentile2={p2?.playoffWinPercentage}
      />

      <div className="grid grid-cols-3 gap-2 py-3 border-b border-border/50">
        <div className="flex items-center gap-1">
          <Trophy className="size-4 text-yellow-500" />
          <PlaceCount totals={t1} figure="championships" />
          {p1 && <PercentileFromResult result={p1.championships} statName="Championships" />}
        </div>
        <div className="text-center text-sm text-muted-foreground">Championships</div>
        <div className="flex items-center justify-end gap-1">
          {p2 && <PercentileFromResult result={p2.championships} statName="Championships" />}
          <PlaceCount totals={t2} figure="championships" />
          <Trophy className="size-4 text-yellow-500" />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 py-3">
        <div className="flex items-center gap-1">
          <Medal className="size-4 text-muted-foreground" />
          <PlaceCount totals={t1} figure="runnerUps" />
        </div>
        <div className="text-center text-sm text-muted-foreground">Runner-ups</div>
        <div className="flex items-center justify-end gap-1">
          <PlaceCount totals={t2} figure="runnerUps" />
          <Medal className="size-4 text-muted-foreground" />
        </div>
      </div>
    </div>
  );
};

/** The three tiers are the same row three times, so they are written once. */
const DIVISION_TIERS = [
  { key: 'competitive', label: 'vs Competitive' },
  { key: 'intermediate', label: 'vs Intermediate' },
  { key: 'recreational', label: 'vs Recreational' },
] as const;

const DivisionRecordsCard: React.FC<CardProps> = ({ team1, team2 }) => (
  <div className="rounded-lg border border-border bg-card p-4">
    <CardHeader title="vs Division Tiers" team1={team1} team2={team2} />

    {DIVISION_TIERS.map(({ key, label }) => (
      <RecordRow
        key={key}
        label={label}
        record1={team1.totals?.division_records[key]}
        record2={team2.totals?.division_records[key]}
      />
    ))}
  </div>
);

export const TeamComparisonView: React.FC<TeamComparisonViewProps> = ({
  team1,
  team2,
  headToHead,
  headToHeadError = false,
  totalsError = false,
  onRetryTotals,
}) => (
  <div className="space-y-6">
    <SeriesTicket team1={team1} team2={team2} series={headToHeadError ? null : headToHead} />

    {totalsError ? (
      <ErrorDisplay
        variant="inline"
        error="We couldn't load career statistics. Please try again."
        onRetry={onRetryTotals}
      />
    ) : (
      <>
        {(team1.totals?.in_review || team2.totals?.in_review) && (
          <p className="text-xs text-muted-foreground">
            A result changed after its season closed. A figure that it leaves open is under review,
            and gets no place in the league.
          </p>
        )}
        <CareerStatsCard team1={team1} team2={team2} />
        <PlayoffStatsCard team1={team1} team2={team2} />
        <DivisionRecordsCard team1={team1} team2={team2} />
      </>
    )}
  </div>
);
