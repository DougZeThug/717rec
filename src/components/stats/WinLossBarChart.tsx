import React from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { useChartColors } from '@/hooks/useChartColors';
import { describeChart } from '@/utils/charts/chartAccessibility';
import { chartLog } from '@/utils/logger';

import ChartEmptyState from './ChartEmptyState';
import WinLossTooltip from './WinLossTooltip';

const truncateLabel = (label: string, max = 10) =>
  label.length > max ? `${label.slice(0, max - 1)}…` : label;

interface WinLossDataItem {
  displayName: string;
  tooltipName?: string;
  wins: number;
  losses: number;
}

interface BarChartProps {
  data: WinLossDataItem[];
  isMobile: boolean;
}

// Module-scope X axis tick. Recharts injects x/y/payload; the rest are passed
// in via the element form 'tick={<CustomXAxisTick ... />}'.
const CustomXAxisTick: React.FC<{
  x?: number;
  y?: number;
  payload?: { value: unknown };
  textColor?: string;
  maxLabelLength?: number;
}> = ({ x, y, payload, textColor, maxLabelLength = 10 }) => {
  if (!payload || typeof payload.value === 'undefined') return null;
  const label = typeof payload.value === 'string' ? payload.value : String(payload.value);
  const truncated = truncateLabel(label, maxLabelLength);

  return (
    <g transform={`translate(${x},${y})`}>
      <title>{label}</title>
      <text
        y={0}
        x={0}
        dy={14}
        textAnchor="end"
        fill={textColor}
        // 12px on every screen: at 10px (phone) and 11px it was under the floor for
        // text a reader needs. The phone shows 5 teams, so the slanted names still clear.
        fontSize={12}
        fontFamily="'Inter', sans-serif"
        transform="rotate(-24)"
        style={{
          cursor: label.length > maxLabelLength ? 'pointer' : undefined,
        }}
      >
        {truncated}
      </text>
    </g>
  );
};

const WinLossBarChart: React.FC<BarChartProps> = ({ data, isMobile }) => {
  // Paper: navy wins, orange losses on cream. Winter keeps the classic colours.
  const colors = useChartColors();
  const chartBgColor = colors.background;
  const chartGridColor = colors.gridColor;
  const barColorWin = colors.winLoss.win;
  const barColorLoss = colors.winLoss.loss;
  const maxLabelLength = isMobile ? 7 : 12;

  chartLog('WinLossBarChart rendering with data length:', data?.length);

  const hasData =
    data &&
    Array.isArray(data) &&
    data.length > 0 &&
    data.some((d) => (d.wins || 0) + (d.losses || 0) > 0);

  if (!hasData) {
    return <ChartEmptyState message="Records available after matches" />;
  }

  chartLog(
    'Rendering chart with data',
    data.map((t, i: number) => ({
      displayName: t.displayName,
      wins: t.wins,
      losses: t.losses,
      idx: i,
    }))
  );

  return (
    <div
      role="img"
      aria-label={describeChart(
        'Bar chart of wins and losses by team.',
        data.map((d) => `${d.tooltipName ?? d.displayName} ${d.wins} wins, ${d.losses} losses`)
      )}
      className="w-full h-[220px] rounded-xl overflow-hidden"
      style={{ backgroundColor: chartBgColor }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{
            top: 12,
            right: 14,
            left: 8,
            bottom: isMobile ? 38 : 32,
          }}
          style={{
            fontFamily: "'Inter', sans-serif",
          }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
          <XAxis
            dataKey="displayName"
            interval={0}
            height={isMobile ? 30 : 34}
            tickLine={false}
            axisLine={{ stroke: chartGridColor }}
            tick={<CustomXAxisTick textColor={colors.textColor} maxLabelLength={maxLabelLength} />}
            padding={{ left: 6, right: 6 }}
          />
          <YAxis
            axisLine={{ stroke: chartGridColor }}
            tickLine={false}
            stroke={colors.mutedTextColor}
            tick={{
              fill: colors.textColor,
              fontSize: 12,
              fontFamily: "'Inter', sans-serif",
            }}
          />
          <Tooltip content={<WinLossTooltip />} />
          <Bar dataKey="wins" fill={barColorWin} name="Wins" radius={[2, 2, 0, 0]} />
          <Bar dataKey="losses" fill={barColorLoss} name="Losses" radius={[2, 2, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default WinLossBarChart;
