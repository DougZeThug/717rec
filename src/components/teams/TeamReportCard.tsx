import { GraduationCap } from 'lucide-react';
import React, { useState } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from 'recharts';

import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import { ErrorDisplay } from '@/components/ui/error-display';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useChartColors } from '@/hooks/useChartColors';
import { ReportCardMode, useTeamReportCard } from '@/hooks/useTeamReportCard';
import { cn } from '@/lib/utils';
import { UNDER_REVIEW } from '@/utils/career/careerReview';
import { formatOrdinal } from '@/utils/percentileUtils';
import {
  getGradeBgColor,
  getGradeChartColor,
  getGradeColor,
  GradeCategory,
} from '@/utils/reportCardUtils';

import ReportCardLeaderboard from './ReportCardLeaderboard';

interface TeamReportCardProps {
  teamId: string;
  standalone?: boolean;
  /** Career for a team with no result this season: it has no season grades. */
  initialMode?: ReportCardMode;
  /** False only for a team that is known to have never played: it gets the first-match line. */
  hasPastSeasons?: boolean;
}

const GradeCard: React.FC<{ category: GradeCategory }> = ({ category }) => {
  // A category with nothing to measure shows a dash, not a letter. A neutral
  // grade beside five real ones reads as a result the team earned.
  if (category.grade === null) {
    return (
      <div className="paper-grade-row flex items-center justify-between p-3 rounded-lg border bg-muted/30">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-muted-foreground">{category.label}</p>
          <p className="text-xs text-muted-foreground truncate">
            {category.isInReview ? UNDER_REVIEW : 'Not enough data yet'}
          </p>
        </div>
        <div className="flex items-center gap-2 ml-3">
          <span aria-hidden="true" className="text-2xl font-bold font-mono text-muted-foreground">
            –
          </span>
          <span className="sr-only">Not available</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'paper-grade-row flex items-center justify-between p-3 rounded-lg border',
        getGradeBgColor(category.grade)
      )}
    >
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground">{category.label}</p>
        <p className="text-xs text-muted-foreground truncate">{category.description}</p>
      </div>
      <div className="flex items-center gap-2 ml-3">
        {category.percentile !== null && (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {formatOrdinal(category.percentile)} percentile
          </span>
        )}
        <span className={cn('text-2xl font-bold font-mono', getGradeColor(category.grade))}>
          {category.grade}
        </span>
      </div>
    </div>
  );
};

const GPA_ROW =
  'paper-grade-row flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-muted/50 border';

const GPADisplay: React.FC<{ gpa: number | null }> = ({ gpa }) => {
  if (gpa === null) {
    return (
      <div className={GPA_ROW}>
        <span className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
          GPA
        </span>
        <span className="text-sm text-muted-foreground">{UNDER_REVIEW}</span>
      </div>
    );
  }

  const getGpaColor = () => {
    if (gpa >= 3.5) return 'text-emerald-600 dark:text-emerald-400';
    if (gpa >= 3.0) return 'text-blue-600 dark:text-blue-400';
    if (gpa >= 2.0) return 'text-amber-600 dark:text-amber-400';
    if (gpa >= 1.0) return 'text-orange-600 dark:text-orange-400';
    return 'text-red-600 dark:text-red-400';
  };

  return (
    <div className={GPA_ROW}>
      <span className="text-sm font-medium text-muted-foreground uppercase tracking-wide">GPA</span>
      <span className={cn('text-3xl font-bold font-mono', getGpaColor())}>{gpa.toFixed(2)}</span>
      <span className="text-sm text-muted-foreground">/ 4.00</span>
    </div>
  );
};

const ReportCardRadar: React.FC<{
  grades: {
    overall: GradeCategory;
    offense: GradeCategory;
    clutch: GradeCategory;
    schedule: GradeCategory;
    consistency: GradeCategory;
    games: GradeCategory;
  };
}> = ({ grades }) => {
  const colors = useChartColors();
  const overallColor = getGradeChartColor(grades.overall.grade ?? 'C');

  // A category with no measurement is left off the chart rather than plotted at
  // zero, which would read as the worst possible score.
  const data = [
    { category: 'Overall', value: grades.overall.percentile },
    { category: 'Offense', value: grades.offense.percentile },
    { category: 'Clutch', value: grades.clutch.percentile },
    { category: 'Schedule', value: grades.schedule.percentile },
    { category: 'Consistency', value: grades.consistency.percentile },
    { category: 'Games', value: grades.games.percentile },
  ].filter((point) => point.value !== null);

  // The six grade cards below list every grade as text, so the radar only
  // repeats them for the eye and is hidden from screen readers.
  return (
    <div aria-hidden="true">
      <ResponsiveContainer width="100%" height={260}>
        {/* accessibilityLayer off: it makes the hidden chart a Tab stop. */}
        <RadarChart data={data} cx="50%" cy="50%" outerRadius="75%" accessibilityLayer={false}>
          <PolarGrid stroke={colors.gridColor} />
          <PolarAngleAxis
            dataKey="category"
            tick={{ fill: colors.textColor, fontSize: 11, fontWeight: 500 }}
          />
          <PolarRadiusAxis angle={90} domain={[0, 100]} tick={false} axisLine={false} />
          <Radar
            dataKey="value"
            stroke={overallColor}
            fill={overallColor}
            fillOpacity={0.2}
            strokeWidth={2}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
};

const ModeToggle: React.FC<{
  mode: ReportCardMode;
  onModeChange: (mode: ReportCardMode) => void;
}> = ({ mode, onModeChange }) => {
  return (
    <ToggleGroup
      type="single"
      value={mode}
      onValueChange={(value) => {
        if (value) onModeChange(value as ReportCardMode);
      }}
      className="justify-start"
      size="sm"
    >
      <ToggleGroupItem value="season" className="text-xs px-3 min-h-11">
        Season
      </ToggleGroupItem>
      <ToggleGroupItem value="career" className="text-xs px-3 min-h-11">
        Career
      </ToggleGroupItem>
    </ToggleGroup>
  );
};

const TeamReportCardGrades: React.FC<{
  teamId: string;
  mode: ReportCardMode;
  hasPastSeasons: boolean;
}> = ({ teamId, mode, hasPastSeasons }) => {
  const { grades, isLoading, error, retry } = useTeamReportCard(teamId, mode);

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-[260px] w-full rounded-lg" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            // skipcq: JS-0437
            <Skeleton key={i} className="h-16 rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  // A failed fetch is not the same as a team with nothing to show. Saying
  // "play some matches first" when the request failed tells the user something
  // untrue about their own team.
  if (error) {
    return (
      <ErrorDisplay
        variant="inline"
        error="We couldn't load the report card. Please try again."
        onRetry={retry}
      />
    );
  }

  if (!grades) {
    return (
      <p className="text-sm text-muted-foreground text-center py-4">
        {mode === 'season' && hasPastSeasons
          ? 'No season grades for this team. Career has the grades of every season.'
          : 'Not enough data to generate a report card yet. Play some matches first!'}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <GPADisplay gpa={grades.gpa} />
        </div>
        <ReportCardLeaderboard teamId={teamId} initialMode={mode} />
      </div>
      <ReportCardRadar grades={grades} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <GradeCard category={grades.overall} />
        <GradeCard category={grades.offense} />
        <GradeCard category={grades.clutch} />
        <GradeCard category={grades.schedule} />
        <GradeCard category={grades.consistency} />
        <GradeCard category={grades.games} />
      </div>
      {/* Who is in the comparison: reportCardPopulations.ts. */}
      <p className="text-xs text-muted-foreground">
        A percentile is the share of the other teams that this team is ahead of. A team ahead of all
        the others is at the 100th percentile. It compares every team with a{' '}
        {mode === 'career' ? 'match in any season' : 'Power Score this season'}. Clutch compares
        only teams that played a third game.
      </p>
    </div>
  );
};

const TeamReportCardContent: React.FC<{
  teamId: string;
  initialMode: ReportCardMode;
  hasPastSeasons: boolean;
}> = ({ teamId, initialMode, hasPastSeasons }) => {
  const [mode, setMode] = useState<ReportCardMode>(initialMode);

  // The toggle stays when a mode has no grades, so the other one is in reach.
  return (
    <div className="space-y-4">
      <ModeToggle mode={mode} onModeChange={setMode} />
      <TeamReportCardGrades teamId={teamId} mode={mode} hasPastSeasons={hasPastSeasons} />
    </div>
  );
};

const TeamReportCard: React.FC<TeamReportCardProps> = ({
  teamId,
  standalone = false,
  initialMode = 'season',
  hasPastSeasons = false,
}) => {
  const { grades } = useTeamReportCard(teamId, initialMode);

  if (standalone) {
    return (
      <TeamReportCardContent
        teamId={teamId}
        initialMode={initialMode}
        hasPastSeasons={hasPastSeasons}
      />
    );
  }

  return (
    <CollapsibleSection
      title="Report Card"
      icon={GraduationCap}
      iconColor="text-violet-500"
      defaultOpen={false}
      headingId="report-card-heading"
      summaryValue={grades?.overall.grade}
    >
      <TeamReportCardContent
        teamId={teamId}
        initialMode={initialMode}
        hasPastSeasons={hasPastSeasons}
      />
    </CollapsibleSection>
  );
};

export default TeamReportCard;
