import { ChevronDown } from 'lucide-react';
import { useTheme } from 'next-themes';
import React, { lazy, Suspense, useMemo, useState } from 'react';
import { Link } from 'react-router';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { MultiSelect } from '@/components/ui/multi-select';
import { Skeleton } from '@/components/ui/skeleton';
import { TeamCareerData, useAllTeamsCareerPowerScores } from '@/hooks/useAllTeamsCareerPowerScores';
import { useIsDarkSurface } from '@/hooks/useIsDarkSurface';
import { useIsMobile } from '@/hooks/useMobile';
import { cn } from '@/lib/utils';
import { getTeamColor } from '@/utils/colors/teamColors';
import { toTeamSlug } from '@/utils/teamSlug';

import type { CareerChartPoint } from './AllTeamsCareerPowerScoreLineChart';
import {
  CAREER_HEADER_CLASSES,
  careerCardClasses,
  careerHeaderPadding,
  careerTitleClasses,
} from './careerCardStyles';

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

/** The card shown while the seasons are still loading. */
const ChartSkeleton: React.FC = () => (
  <Card className="mb-4">
    <CardHeader>
      <Skeleton className="h-6 w-64" />
    </CardHeader>
    <CardContent>
      <Skeleton className="h-[400px] w-full" />
    </CardContent>
  </Card>
);

/** The colour key under the chart, one row per highlighted team. */
const SelectedTeamsLegend: React.FC<{
  teamsData: ReturnType<typeof useAllTeamsCareerPowerScores>['data'];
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

/** The clickable card header: title, short description and the open/close arrow. */
const ChartHeader: React.FC<{
  isMobile: boolean;
  isOpen: boolean;
}> = ({ isMobile, isOpen }) => (
  <CardHeader
    className={cn(
      careerHeaderPadding(isMobile),
      CAREER_HEADER_CLASSES,
      'rounded-t-lg cursor-pointer hover:bg-muted/50 transition-colors'
    )}
  >
    <div className="flex items-center justify-between">
      <div className="text-left">
        <CardTitle
          as="div"
          className={cn(careerTitleClasses(isMobile))}
          style={{ letterSpacing: '0.5px' }}
        >
          Career Power Score Trends
        </CardTitle>
      </div>
      <ChevronDown className={cn('size-5 transition-transform', isOpen && 'rotate-180')} />
    </div>
  </CardHeader>
);

/** The collapsible panel: team picker hint, the chart and the colour key. */
const ChartBody: React.FC<{
  chartData: CareerChartPoint[];
  teamsData: ReturnType<typeof useAllTeamsCareerPowerScores>['data'];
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
  <CollapsibleContent>
    <CardContent>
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
    </CardContent>
  </CollapsibleContent>
);

const AllTeamsCareerPowerScoreChartComponent: React.FC = () => {
  const { data: teamsData, isLoading } = useAllTeamsCareerPowerScores();
  const { resolvedTheme } = useTheme();
  const isMobile = useIsMobile();
  const isDark = useIsDarkSurface();
  const [isOpen, setIsOpen] = useState(false);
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

  if (isLoading) {
    return <ChartSkeleton />;
  }

  if (!teamsData || teamsData.length === 0) {
    return null;
  }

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
            <ChartHeader isMobile={isMobile} isOpen={isOpen} />
          </CollapsibleTrigger>
        </h2>

        <ChartBody
          chartData={chartData}
          teamsData={teamsData}
          teamOptions={teamOptions}
          selectedTeamIds={selectedTeamIds}
          onSelectedChange={setSelectedTeamIds}
          isMobile={isMobile}
          isDark={isDark}
        />
      </Card>
    </Collapsible>
  );
};

export const AllTeamsCareerPowerScoreChart = React.memo(AllTeamsCareerPowerScoreChartComponent);
