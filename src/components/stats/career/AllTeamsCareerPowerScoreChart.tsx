import { useTheme } from 'next-themes';
import React, { lazy, Suspense, useMemo, useState } from 'react';
import { Link } from 'react-router';

import { Card, CardContent } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { MultiSelect } from '@/components/ui/multi-select';
import { SectionError } from '@/components/ui/SectionError';
import { Skeleton } from '@/components/ui/skeleton';
import { useCheckedCareerChart } from '@/hooks/career/useCheckedCareerChart';
import type { TeamCareerData } from '@/hooks/useAllTeamsCareerPowerScores';
import { useIsDarkSurface } from '@/hooks/useIsDarkSurface';
import { useIsMobile } from '@/hooks/useMobile';
import { cn } from '@/lib/utils';
import { getTeamColor } from '@/utils/colors/teamColors';
import { toTeamSlug } from '@/utils/teamSlug';

import type { CareerChartPoint } from './AllTeamsCareerPowerScoreLineChart';
import { careerCardClasses } from './careerCardStyles';
import { CareerChartHeader } from './CareerChartHeader';

// Recharts loads only when the reader opens the card. The card starts closed,
// and Radix does not mount closed content, so a closed card fetches no chart code.
const PowerScoreLineChart = lazy(() => import('./AllTeamsCareerPowerScoreLineChart'));

const transformDataForChart = (teamsData?: TeamCareerData[]): CareerChartPoint[] => {
  if (!teamsData) return [];

  const allSeasons = new Set<string>();
  const seasonOrderMap = new Map<string, number>();

  teamsData.forEach((team) => {
    team.seasonData.forEach((s) => {
      allSeasons.add(s.seasonName);
      seasonOrderMap.set(s.seasonName, s.seasonOrder);
    });
  });

  return Array.from(allSeasons)
    .sort((a, b) => (seasonOrderMap.get(a) || 0) - (seasonOrderMap.get(b) || 0))
    .map((seasonName) => {
      const dataPoint: CareerChartPoint = { seasonName };

      teamsData.forEach((team) => {
        const seasonStat = team.seasonData.find((s) => s.seasonName === seasonName);
        dataPoint[`team_${team.teamId}`] =
          seasonStat?.powerScore != null ? seasonStat.powerScore * 100 : null;
      });

      return dataPoint;
    });
};

/** The colour key under the chart, one row per highlighted team. */
const SelectedTeamsLegend: React.FC<{
  teamsData?: TeamCareerData[];
  selectedTeamIds: string[];
  isDark: boolean;
}> = ({ teamsData, selectedTeamIds, isDark }) => (
  <div className="mt-4 flex flex-wrap gap-3">
    {selectedTeamIds.map((teamId) => {
      const team = teamsData?.find((t) => t.teamId === teamId);
      if (!team) return null;
      return (
        <div key={teamId} className="flex items-center gap-2 text-sm">
          <div className="w-6 h-0.5" style={{ backgroundColor: getTeamColor(teamId, isDark) }} />
          <Link
            to={`/teams/${toTeamSlug(team.teamName || teamId)}`}
            className="hover:text-blue-600 dark:hover:text-blue-400 hover:underline transition-colors cursor-pointer"
          >
            {team.teamName}
          </Link>
        </div>
      );
    })}
  </div>
);

/** Why a line has a gap: a result of that season was corrected after its score was made. */
const ReviewNote: React.FC<{ teamsData?: TeamCareerData[] }> = ({ teamsData = [] }) => {
  const held = teamsData.flatMap((team) =>
    team.seasonData
      .filter((season) => season.isInReview)
      .map((season) => `${team.teamName} (${season.seasonName})`)
  );
  if (held.length === 0) return null;
  return (
    <p className="mt-4 text-xs text-muted-foreground">
      Power Score under review: {held.join(', ')}.
    </p>
  );
};

/** The multi-select that picks which teams to draw bold. */
const TeamHighlightPicker: React.FC<{
  options: { value: string; label: string }[];
  selected: string[];
  onChange: (ids: string[]) => void;
}> = ({ options, selected, onChange }) => (
  <div className="mb-4">
    <MultiSelect
      options={options}
      selected={selected}
      onChange={onChange}
      placeholder="Select teams to highlight..."
    />
  </div>
);

/** The open panel once the seasons are in: team picker hint, the chart and the colour key. */
const ChartBody: React.FC<{
  chartData: CareerChartPoint[];
  teamsData?: TeamCareerData[];
  teamOptions: { value: string; label: string }[];
  selectedTeamIds: string[];
  onSelectedChange: (ids: string[]) => void;
  isMobile: boolean;
  isDark: boolean;
}> = ({
  chartData,
  teamsData,
  teamOptions,
  selectedTeamIds,
  onSelectedChange,
  isMobile,
  isDark,
}) => (
  <>
    <TeamHighlightPicker
      options={teamOptions}
      selected={selectedTeamIds}
      onChange={onSelectedChange}
    />

    {selectedTeamIds.length === 0 && (
      <p className="text-sm text-muted-foreground mb-4 text-center">
        Select teams above to highlight their trends
      </p>
    )}

    {/* Same height as the chart, so the panel does not jump when it arrives. */}
    <Suspense
      fallback={<Skeleton className={cn('w-full', isMobile ? 'h-[300px]' : 'h-[400px]')} />}
    >
      <PowerScoreLineChart
        chartData={chartData}
        teamsData={teamsData}
        selectedTeamIds={selectedTeamIds}
        isMobile={isMobile}
        isDark={isDark}
      />
    </Suspense>

    {selectedTeamIds.length > 0 && (
      <SelectedTeamsLegend
        teamsData={teamsData}
        selectedTeamIds={selectedTeamIds}
        isDark={isDark}
      />
    )}
    <ReviewNote teamsData={teamsData} />
  </>
);

const AllTeamsCareerPowerScoreChartComponent: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  // Read only once the card is opened: a closed card asks for nothing.
  // isPending, not isLoading: offline, the read waits paused with no data,
  // and isLoading is false then, which left the opened card blank.
  const { data: teamsData, isPending, isError, refetch } = useCheckedCareerChart(isOpen);
  const { resolvedTheme } = useTheme();
  const isMobile = useIsMobile();
  const isDark = useIsDarkSurface();
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);

  const chartData = useMemo(() => transformDataForChart(teamsData), [teamsData]);
  const isLight = resolvedTheme === 'light';

  const teamOptions = useMemo(
    () =>
      teamsData
        ?.map((t) => ({
          value: t.teamId,
          label: t.teamName,
        }))
        .sort((a, b) => a.label.localeCompare(b.label)) || [],
    [teamsData]
  );

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen} className="mb-4">
      <Card
        className={cn(
          'border-t-2',
          'shadow-lg hover:shadow-xl transition-shadow duration-300',
          careerCardClasses({ isLight })
        )}
      >
        {/* The h2 wraps the button: a heading inside a button is not announced
            as a heading. `block` keeps the button off the h2's text line, so
            the header keeps its height. */}
        <h2>
          {/* hit-area-44: the phone header is about 41px tall; this makes the tap area 44px. */}
          <CollapsibleTrigger className="hit-area-44 block w-full">
            <CareerChartHeader isMobile={isMobile} isOpen={isOpen} />
          </CollapsibleTrigger>
        </h2>

        <CollapsibleContent>
          <CardContent>
            {isPending && (
              <Skeleton
                role="status"
                aria-label="Loading the career chart"
                className={cn('w-full', isMobile ? 'h-[300px]' : 'h-[400px]')}
              />
            )}
            {isError && !teamsData && (
              <SectionError title="The career chart" onRetry={() => refetch()} />
            )}
            {teamsData?.length === 0 && (
              <p className="text-sm text-muted-foreground text-center">
                No season Power Scores yet.
              </p>
            )}
            {teamsData && teamsData.length > 0 && (
              <ChartBody
                chartData={chartData}
                teamsData={teamsData}
                teamOptions={teamOptions}
                selectedTeamIds={selectedTeamIds}
                onSelectedChange={setSelectedTeamIds}
                isMobile={isMobile}
                isDark={isDark}
              />
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
};

export const AllTeamsCareerPowerScoreChart = React.memo(AllTeamsCareerPowerScoreChartComponent);
