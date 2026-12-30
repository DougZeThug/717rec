import { TrendingUp } from 'lucide-react';
import type { TooltipContentProps } from 'recharts';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Props as DotProps } from 'recharts/types/shape/Dot';

import { PaperPlacementSeal, type Placement } from '@/components/badges/PaperBadge';
import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import { Skeleton } from '@/components/ui/skeleton';
import { useTeamSeasonBreakdown } from '@/hooks/teams/seasonBreakdown';
import { useChartColors } from '@/hooks/useChartColors';
import { useIsDarkSurface } from '@/hooks/useIsDarkSurface';
import { useIsMobile } from '@/hooks/useMobile';
import { useTeamCareerPowerScore } from '@/hooks/useTeamCareerPowerScore';
import { SeasonPowerScoreData } from '@/types/teamCareerPowerScore';
import { describeChart } from '@/utils/charts/chartAccessibility';
import { getDivisionHexColor } from '@/utils/colors/divisionHexColors';
import { formatOrdinal } from '@/utils/percentileUtils';

import { useDeniedSeason, withoutDeniedPlace } from './seasonCard/deniedSeason';

interface TeamCareerPowerScoreChartProps {
  teamId: string;
  standalone?: boolean;
}

const CustomDot = (props: DotProps & { payload?: SeasonPowerScoreData }) => {
  const { cx, cy, payload } = props;
  const isDark = useIsDarkSurface();
  const chartColors = useChartColors();

  if (!payload || payload.powerScore === null || cx === undefined || cy === undefined) {
    return null;
  }

  const color = getDivisionHexColor(payload.divisionName, isDark);

  return (
    <g>
      {/* Main dot */}
      <circle cx={cx} cy={cy} r={6} fill={color} stroke="white" strokeWidth={2} />
      {/* Top 3 badge */}
      {payload.isTop3 && (
        // Quiet paper: the top-3 ring is logo orange (the champion seal colour).
        <circle
          cx={cx}
          cy={cy}
          r={10}
          fill="none"
          stroke={chartColors.powerScore.highlight}
          strokeWidth={2}
          opacity={0.9}
        />
      )}
    </g>
  );
};

interface TeamLabelProps {
  x?: number;
  y?: number;
  payload?: SeasonPowerScoreData;
}

/** The top-3 seal for a season: champion, runner-up or third. */
const placementOf = (data: SeasonPowerScoreData): Placement | null => {
  if (data.isChampion) return 'champion';
  if (data.isRunnerUp) return 'runner_up';
  if (data.playoffRank === 3) return 'third_place';
  return null;
};

export const CustomLabel = ({ x, y, payload }: TeamLabelProps) => {
  if (!payload || payload.playoffRank === null) {
    return null;
  }

  const placement = placementOf(payload);
  // Quiet paper: a small seal above the dot instead of a medal emoji.
  if (placement) {
    return (
      // Kept inside the plot: a top score would push the seal off the svg.
      <foreignObject x={(x ?? 0) - 9} y={Math.max(0, (y ?? 0) - 30)} width={18} height={18}>
        <PaperPlacementSeal placement={placement} className="size-[18px]" />
      </foreignObject>
    );
  }

  return (
    <text
      x={x}
      y={(y ?? 0) - 12}
      textAnchor="middle"
      fill="currentColor"
      className="text-xs font-semibold"
    >
      {`${payload.playoffRank}th`}
    </text>
  );
};

const PLACEMENT_TEXT: Record<Placement, string> = {
  champion: 'Champion',
  runner_up: 'Runner-up',
  third_place: '3rd Place',
};

/** "Champion", "Runner-up", "3rd Place", "5th Place", or '' with no place. */
const placementTextOf = (data: SeasonPowerScoreData): string => {
  const placement = placementOf(data);
  if (placement) return PLACEMENT_TEXT[placement];
  return data.playoffRank && data.playoffRank > 3 ? `${formatOrdinal(data.playoffRank)} Place` : '';
};

type TeamTooltipPayload = TooltipContentProps<number, string>['payload'];

export const CustomTooltip = ({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TeamTooltipPayload;
}) => {
  if (!active || !payload || !payload[0]) return null;

  const data = payload[0].payload as SeasonPowerScoreData;
  const placement = placementOf(data);

  const placementText = placementTextOf(data);

  return (
    <div className="bg-card border border-border rounded-lg p-3 shadow-lg">
      <p className="font-semibold text-sm mb-1">{data.seasonName}</p>
      {data.powerScore !== null && (
        <p className="text-sm">
          Power Score: <span className="font-bold">{data.powerScore.toFixed(1)}</span>
        </p>
      )}
      {data.divisionName && (
        <p className="text-xs text-muted-foreground">Division: {data.divisionName}</p>
      )}
      {placementText && (
        <p className="text-xs font-medium mt-1 inline-flex items-center gap-1">
          {placement && <PaperPlacementSeal placement={placement} className="size-4" />}
          {placementText}
        </p>
      )}
    </div>
  );
};

interface CareerChartPlotProps {
  seasonData: SeasonPowerScoreData[];
  chartHeight: number;
  isMobile: boolean;
  /** Grid colour from the chart palette (ink on paper). */
  gridColor: string;
  /** Line colour: logo navy on quiet paper. */
  lineColor: string;
}

// On a phone the season names slant -45 degrees, so the first one reaches left of the
// plot. The left margin holds it: the svg cuts off anything outside its edge.
const CareerChartPlot = ({
  seasonData,
  chartHeight,
  isMobile,
  gridColor,
  lineColor,
}: CareerChartPlotProps) => (
  <ResponsiveContainer width="100%" height={chartHeight}>
    <LineChart
      data={seasonData}
      margin={{ top: 20, right: 30, left: isMobile ? 32 : 6, bottom: isMobile ? 60 : 20 }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} opacity={0.5} />
      <XAxis
        dataKey="seasonName"
        angle={isMobile ? -45 : 0}
        textAnchor={isMobile ? 'end' : 'middle'}
        height={isMobile ? 80 : 30}
        tick={{ fontSize: 11, fill: 'currentColor' }}
        stroke="currentColor"
      />
      <YAxis
        domain={[0, 100]}
        label={{
          value: 'Power Score',
          angle: -90,
          position: 'insideLeft',
          // The title is turned -90 degrees. By default its end sits at the middle of the
          // plot, so it runs off the top of the short phone chart. Middle centres it.
          // Recharts reads this as the svg text-anchor attribute, so keep it here and not
          // in the CSS style.
          textAnchor: 'middle',
          style: { fontSize: 12, fill: 'currentColor' },
        }}
        tick={{ fontSize: 11, fill: 'currentColor' }}
        stroke="currentColor"
      />
      <Tooltip content={<CustomTooltip />} />
      <Line
        type="monotone"
        dataKey="powerScore"
        stroke={lineColor}
        strokeWidth={2}
        connectNulls={false}
        dot={<CustomDot />}
        label={<CustomLabel />}
      />
    </LineChart>
  </ResponsiveContainer>
);

const TeamCareerPowerScoreChart = ({
  teamId,
  standalone = false,
}: TeamCareerPowerScoreChartProps) => {
  const { data: storedSeasons, isLoading: isReading } = useTeamCareerPowerScore(teamId);
  const { advancedStats, isLoading: isChecking } = useTeamSeasonBreakdown(teamId);
  const isLoading = isReading || isChecking;
  const deniedSeason = useDeniedSeason();
  // A score from before a corrected result is an old one: the season keeps its place on the
  // line with no point, and a note says why. Its table above has the same rule.
  const inReview = new Set(
    advancedStats?.seasons.filter((season) => season.correction).map((season) => season.seasonId)
  );
  const seasonData = storedSeasons?.map((season) => ({
    ...withoutDeniedPlace(season, deniedSeason),
    ...(inReview.has(season.seasonId) && { powerScore: null }),
  }));
  const reviewed = seasonData?.filter((season) => inReview.has(season.seasonId)) ?? [];
  const isMobile = useIsMobile();
  const isDark = useIsDarkSurface();
  const chartColors = useChartColors();
  // Quiet paper: the chart palette's navy (periwinkle on the dark ground).
  const lineColor = chartColors.powerScore.bar;

  if (isLoading) {
    return (
      <div className="border rounded-lg bg-card shadow-xs p-4 md:p-6">
        <Skeleton className="h-8 w-64 mb-2" />
        <Skeleton className="h-4 w-full max-w-96 mb-4" />
        <Skeleton className="h-[300px] w-full" />
      </div>
    );
  }

  if (!seasonData || seasonData.length === 0) {
    return null; // Don't show chart if no season data
  }

  const chartHeight = isMobile ? 250 : 300;

  const chartContent = (
    <>
      <div
        role="img"
        aria-label={describeChart(
          "Line chart of this team's power score by season.",
          seasonData.map((s) => {
            const missing = inReview.has(s.seasonId) ? 'under review' : 'no score';
            const score = s.powerScore === null ? missing : s.powerScore.toFixed(1);
            const place = placementOf(s);
            return place
              ? `${s.seasonName} ${score}, ${PLACEMENT_TEXT[place]}`
              : `${s.seasonName} ${score}`;
          })
        )}
      >
        <CareerChartPlot
          seasonData={seasonData}
          chartHeight={chartHeight}
          isMobile={isMobile}
          gridColor={chartColors.gridColor}
          lineColor={lineColor}
        />
      </div>

      {reviewed.length > 0 && (
        <p className="mt-4 text-xs text-muted-foreground">
          Power Score under review: {reviewed.map((season) => season.seasonName).join(', ')}. A
          result changed after the season closed. The career figures still count the old result.
        </p>
      )}

      {/* Division legend */}
      <div className="flex flex-wrap gap-4 mt-4 text-xs text-muted-foreground">
        <div className="flex items-center gap-1">
          <div
            className="size-3 rounded-full"
            style={{ backgroundColor: getDivisionHexColor('Competitive', isDark) }}
          />
          <span>Competitive</span>
        </div>
        <div className="flex items-center gap-1">
          <div
            className="size-3 rounded-full"
            style={{ backgroundColor: getDivisionHexColor('Intermediate', isDark) }}
          />
          <span>Intermediate</span>
        </div>
        <div className="flex items-center gap-1">
          <div
            className="size-3 rounded-full"
            style={{ backgroundColor: getDivisionHexColor('Recreational', isDark) }}
          />
          <span>Recreational</span>
        </div>
      </div>
    </>
  );

  if (standalone) return chartContent;

  return (
    <CollapsibleSection
      title="Career Power Score Trend"
      icon={TrendingUp}
      iconColor="text-amber-500"
      defaultOpen={false}
    >
      {chartContent}
    </CollapsibleSection>
  );
};

export default TeamCareerPowerScoreChart;
