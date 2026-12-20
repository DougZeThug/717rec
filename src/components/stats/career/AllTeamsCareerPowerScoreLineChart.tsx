import React from 'react';
import { Link } from 'react-router';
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

import { TeamCareerData } from '@/hooks/useAllTeamsCareerPowerScores';
import { describeChart } from '@/utils/charts/chartAccessibility';
import { getTeamColor } from '@/utils/colors/teamColors';
import { toTeamSlug } from '@/utils/teamSlug';

/**
 * The recharts part of the Career Power Score Trends card. It is its own file
 * so the card can load it only when the reader opens the card: recharts is
 * about 100 KB gzipped, and the card starts closed.
 */

/** One season on the x axis: its name, then `team_<id>` = score out of 100. */
export type CareerChartPoint = Record<string, number | null | string>;

/** Text for screen readers: the counts, plus every team's score in the latest season. */
const describeCareerChart = (
  chartData: CareerChartPoint[],
  teamsData?: TeamCareerData[]
): string => {
  const teams = teamsData ?? [];
  const intro = `Line chart of career power scores across ${chartData.length} seasons for ${teams.length} teams.`;
  const latest = chartData[chartData.length - 1];
  if (!latest) return intro;

  const scores = teams
    .map((team) => ({ name: team.teamName, value: latest[`team_${team.teamId}`] }))
    .filter((entry): entry is { name: string; value: number } => typeof entry.value === 'number')
    .sort((a, b) => b.value - a.value);

  return describeChart(
    `${intro} Scores in the latest season, ${latest.seasonName}, highest first:`,
    scores.map((entry) => `${entry.name} ${entry.value.toFixed(1)}`)
  );
};

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipContentProps<number, string>['payload'];
  teamsData?: TeamCareerData[];
  selectedTeamIds: string[];
}

const CustomTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  teamsData,
  selectedTeamIds,
}) => {
  if (!active || !payload || payload.length === 0) return null;

  const seasonName = payload[0]?.payload?.seasonName;

  // Show only selected teams in tooltip if any are selected, otherwise show all
  const visibleTeams = (payload ?? [])
    .filter((p) => p.value !== null)
    .filter((p) => {
      if (selectedTeamIds.length === 0) return true;
      const teamId = String(p.dataKey ?? '').replace('team_', '');
      return selectedTeamIds.includes(teamId);
    })
    .sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));

  return (
    <div className="bg-card border border-border rounded-lg p-3 shadow-lg max-h-64 overflow-y-auto">
      <p className="font-semibold text-sm mb-2">{seasonName}</p>
      {visibleTeams.map((entry) => {
        const teamId = String(entry.dataKey ?? '').replace('team_', '');
        const team = teamsData?.find((t: TeamCareerData) => t.teamId === teamId);
        return (
          <p key={String(entry.dataKey ?? teamId)} className="text-xs">
            <Link
              to={`/teams/${toTeamSlug(team?.teamName || teamId)}`}
              className="hover:underline transition-colors"
              style={{ color: entry.stroke }}
              onClick={(e) => e.stopPropagation()}
            >
              {team?.teamName}
            </Link>
            : <span className="font-bold">{Number(entry.value ?? 0).toFixed(1)}</span>
          </p>
        );
      })}
    </div>
  );
};

interface PowerScoreLineChartProps {
  chartData: CareerChartPoint[];
  teamsData?: TeamCareerData[];
  selectedTeamIds: string[];
  isMobile: boolean;
  isDark: boolean;
}

/** The line chart itself, one line per team; selected teams are drawn bold. */
const PowerScoreLineChart: React.FC<PowerScoreLineChartProps> = ({
  chartData,
  teamsData,
  selectedTeamIds,
  isMobile,
  isDark,
}) => (
  <div
    // A group, not an img: an img hides the team links in the tooltip.
    role="group"
    aria-label={describeCareerChart(chartData, teamsData)}
  >
    <ResponsiveContainer width="100%" height={isMobile ? 300 : 400}>
      <LineChart data={chartData} margin={{ top: 20, right: 30, left: 0, bottom: 60 }}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
        <XAxis
          dataKey="seasonName"
          angle={-45}
          textAnchor="end"
          height={80}
          tick={{ fontSize: 11 }}
        />
        <YAxis
          domain={[0, 100]}
          label={{
            value: 'Power Score',
            angle: -90,
            position: 'insideLeft',
            // As on the team page chart: centred, or the turned title runs off
            // the top of the phone chart ("Power Sco"). Recharts reads this as
            // the svg text-anchor attribute, so keep it here and not in CSS.
            textAnchor: 'middle',
            // Ink, not Recharts' grey (#808080 measured 3.2:1 on the paper).
            style: { fontSize: 12, fill: 'currentColor' },
          }}
        />
        <Tooltip
          content={<CustomTooltip teamsData={teamsData} selectedTeamIds={selectedTeamIds} />}
          wrapperStyle={{ pointerEvents: 'auto' }}
        />

        {teamsData?.map((team) => {
          const isSelected = selectedTeamIds.includes(team.teamId);
          const color = isSelected ? getTeamColor(team.teamId, isDark) : '#9ca3af';

          return (
            <Line
              key={team.teamId}
              type="monotone"
              dataKey={`team_${team.teamId}`}
              stroke={color}
              strokeWidth={isSelected ? 3 : 1}
              opacity={isSelected ? 1 : 0.2}
              dot={false}
              connectNulls={false}
              name={team.teamName}
              isAnimationActive={false}
            />
          );
        })}
      </LineChart>
    </ResponsiveContainer>
  </div>
);

export default PowerScoreLineChart;
