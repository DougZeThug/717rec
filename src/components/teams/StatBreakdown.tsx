import {
  BarChart3,
  GitBranch,
  Medal,
  Scale,
  Swords,
  Target,
  Trophy,
  Users,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import React, { useState } from 'react';

import RankTrendIndicator from '@/components/stats/RankTrendIndicator';
import { StatBlock } from '@/components/teams/shared/StatBlock';
import { SubsectionHeading } from '@/components/teams/shared/SubsectionHeading';
import { PowerScoreDisplay } from '@/components/ui/PowerScoreDisplay';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { getSosColor, getSweepRateColor } from '@/utils/colors';

interface StatBreakdownProps {
  wins: number;
  losses: number;
  winPercentage: string;
  gamesWon: number;
  gamesLost: number;
  gameWinPercentage: string;
  strengthOfSchedule: string;
  closeMatchLosses: number;
  powerScore: number;
  rank?: number;
  totalTeams?: number;
  rankChange?: number;
  sweeps?: number;
  sweepRate?: number;
  clutchWins?: number;
  clutchWinPct?: number;
  clutchGame3s?: number;
}

interface WinLossValueProps {
  won: number;
  lost: number;
}

// Trophy and X icons beside a won count and a lost count
const WinLossValue: React.FC<WinLossValueProps> = ({ won, lost }) => (
  <div className="flex items-center justify-center gap-4">
    <div className="flex items-center text-success">
      <Trophy size={16} className="mr-1" />
      <span>{won}</span>
    </div>
    <div className="flex items-center text-destructive-text">
      <X size={16} className="mr-1" />
      <span>{lost}</span>
    </div>
  </div>
);

interface DetailedStatsGridProps {
  wins: number;
  losses: number;
  gamesWon: number;
  gamesLost: number;
}

const DetailedStatsGrid: React.FC<DetailedStatsGridProps> = ({
  wins,
  losses,
  gamesWon,
  gamesLost,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
    <StatBlock
      label="Win-Loss Ratio"
      value={(wins / (losses || 1)).toFixed(2)}
      orientation="horizontal"
      gradient="bg-gradient-to-r from-muted to-card"
    />
    <StatBlock
      label="Game Win-Loss Ratio"
      value={(gamesWon / (gamesLost || 1)).toFixed(2)}
      orientation="horizontal"
      gradient="bg-gradient-to-r from-muted to-card"
    />
    <StatBlock
      label="Total Matches"
      value={wins + losses}
      orientation="horizontal"
      gradient="bg-gradient-to-r from-muted to-card"
    />
    <StatBlock
      label="Total Games"
      value={gamesWon + gamesLost}
      orientation="horizontal"
      gradient="bg-gradient-to-r from-muted to-card"
    />
  </div>
);

type StatBreakdownStats = Required<
  Pick<
    StatBreakdownProps,
    | 'wins'
    | 'losses'
    | 'winPercentage'
    | 'gamesWon'
    | 'gamesLost'
    | 'gameWinPercentage'
    | 'strengthOfSchedule'
    | 'closeMatchLosses'
    | 'powerScore'
    | 'sweeps'
    | 'sweepRate'
    | 'clutchWins'
    | 'clutchWinPct'
    | 'clutchGame3s'
  >
> &
  Pick<StatBreakdownProps, 'rank' | 'totalTeams' | 'rankChange'>;

// Core Stats Tab
const CoreStatsTab: React.FC<{ stats: StatBreakdownStats }> = ({ stats }) => {
  const { powerScore, rank, totalTeams, rankChange, wins, losses, winPercentage } = stats;

  return (
    <TabsContent value="core" className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {/* Power Score with Gauge */}
        <StatBlock
          label="Power Score"
          value={
            <PowerScoreDisplay
              score={powerScore}
              source="v_team_details"
              display="gauge"
              size="lg"
              showLabel={false}
            />
          }
          gradient="bg-gradient-to-br from-white to-orange-50/50 dark:from-gray-800/90 dark:to-gray-900/70"
          icon={<Zap size={18} />}
        />

        {/* Ranking */}
        {rank && (
          <StatBlock
            label="Ranking"
            value={
              <div className="flex items-center justify-center gap-2">
                <span>
                  {rank}
                  {totalTeams ? `/${totalTeams}` : ''}
                </span>
                {rankChange !== undefined && <RankTrendIndicator rankChange={rankChange} />}
              </div>
            }
            gradient="bg-gradient-to-br from-white to-blue-50/50 dark:from-gray-800/90 dark:to-gray-900/70"
            icon={<Medal size={18} />}
          />
        )}

        {/* Match Record */}
        <StatBlock
          label="Match Record"
          value={<WinLossValue won={wins} lost={losses} />}
          gradient="bg-gradient-to-br from-white to-green-50/50 dark:from-gray-800/90 dark:to-gray-900/70"
          icon={<Trophy size={18} />}
        />

        {/* Win Percentage */}
        <StatBlock
          label="Win %"
          value={`${winPercentage}%`}
          gradient="bg-gradient-to-br from-white via-blue-50/20 to-orange-50/30 dark:from-gray-800/90 dark:to-gray-900/70 dark:via-none"
          icon={<Target size={18} />}
        />
      </div>
    </TabsContent>
  );
};

// Game Stats Tab
const GameStatsTab: React.FC<{ stats: StatBreakdownStats }> = ({ stats }) => {
  const {
    wins,
    gamesWon,
    gamesLost,
    gameWinPercentage,
    closeMatchLosses,
    sweeps,
    sweepRate,
    clutchWins,
    clutchWinPct,
    clutchGame3s,
  } = stats;

  return (
    <TabsContent value="games" className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {/* Game Record */}
        <StatBlock
          label="Game Record"
          value={<WinLossValue won={gamesWon} lost={gamesLost} />}
          gradient="bg-gradient-to-br from-white to-indigo-50/40 dark:from-gray-800/90 dark:to-gray-900/70"
          icon={<Users size={18} />}
        />

        {/* Game Win Percentage */}
        <StatBlock
          label="Game Win %"
          value={`${gameWinPercentage}%`}
          gradient="bg-gradient-to-br from-white to-teal-50/30 dark:from-gray-800/90 dark:to-gray-900/70"
          icon={<Target size={18} />}
        />

        {/* Close Match Losses */}
        <StatBlock
          label="Close Match Losses"
          value={closeMatchLosses}
          gradient="bg-gradient-to-br from-white to-orange-50/30 dark:from-gray-800/90 dark:to-gray-900/70"
          icon={<GitBranch size={18} />}
        />

        {/* Sweep Rate */}
        {wins > 0 && (
          <StatBlock
            label="Sweep Rate"
            value={
              <div className="flex flex-col items-center gap-1">
                <span className={getSweepRateColor(sweepRate)}>{sweepRate.toFixed(1)}%</span>
                <span className="text-xs text-muted-foreground">
                  {sweeps} of {wins} wins
                </span>
              </div>
            }
            gradient="bg-gradient-to-br from-white to-yellow-50/50 dark:from-gray-800/90 dark:to-gray-900/70"
            icon={<Wind size={18} className={getSweepRateColor(sweepRate)} />}
          />
        )}

        {/* Clutch Win % (Game 3s) */}
        {clutchGame3s > 0 && (
          <StatBlock
            label="Clutch Win %"
            value={
              <div className="flex flex-col items-center gap-1">
                <span className="font-semibold">{clutchWinPct.toFixed(1)}%</span>
                <span className="text-xs text-muted-foreground">
                  {clutchWins} wins in {clutchGame3s} game-3s
                </span>
              </div>
            }
            gradient="bg-gradient-to-br from-white to-purple-50/40 dark:from-gray-800/90 dark:to-gray-900/70"
            icon={<Swords size={18} />}
          />
        )}
      </div>
    </TabsContent>
  );
};

interface AdvancedStatsTabProps {
  stats: StatBreakdownStats;
  isLight: boolean;
  sos: number;
  sosColorClass: string;
}

// Advanced Stats Tab
const AdvancedStatsTab: React.FC<AdvancedStatsTabProps> = ({
  stats,
  isLight,
  sos,
  sosColorClass,
}) => {
  const { wins, losses, gamesWon, gamesLost, strengthOfSchedule } = stats;

  return (
    <TabsContent value="advanced" className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {/* Strength of Schedule */}
        <StatBlock
          label="Strength of Schedule"
          value={
            <span
              className={!isLight ? sosColorClass : ''}
              style={{
                color: isLight
                  ? sos >= 0.875
                    ? '#b91c1c' // red-700
                    : sos >= 0.75
                      ? '#ef4444' // red-500
                      : sos >= 0.55
                        ? '#f97316' // orange-500
                        : '#16a34a' // green-600
                  : undefined,
              }}
            >
              {strengthOfSchedule}
            </span>
          }
          gradient="bg-gradient-to-br from-white to-blue-50/30 dark:from-gray-800/90 dark:to-gray-900/70"
          icon={<Scale size={18} />}
        />
      </div>

      <DetailedStatsGrid wins={wins} losses={losses} gamesWon={gamesWon} gamesLost={gamesLost} />
    </TabsContent>
  );
};

interface StatTabsPanelProps {
  stats: StatBreakdownStats;
  isLight: boolean;
  sos: number;
  sosColorClass: string;
  getTabGradient: (tabName: string) => string;
  onTabChange: (tab: string) => void;
}

// Core / Game / Advanced tabs
const StatTabsPanel: React.FC<StatTabsPanelProps> = ({
  stats,
  isLight,
  sos,
  sosColorClass,
  getTabGradient,
  onTabChange,
}) => (
  <Tabs
    defaultValue="core"
    className="paper-tabs w-full"
    onValueChange={(value) => onTabChange(value)}
  >
    <TabsList className="grid grid-cols-3 mb-4">
      <TabsTrigger
        value="core"
        className={cn(
          'text-sm whitespace-nowrap transition-all duration-300',
          getTabGradient('core')
        )}
      >
        Core
      </TabsTrigger>
      <TabsTrigger
        value="games"
        className={cn(
          'text-sm whitespace-nowrap transition-all duration-300',
          getTabGradient('games')
        )}
      >
        Game
      </TabsTrigger>
      <TabsTrigger
        value="advanced"
        className={cn(
          'text-sm whitespace-nowrap transition-all duration-300',
          getTabGradient('advanced')
        )}
      >
        Advanced
      </TabsTrigger>
    </TabsList>

    <CoreStatsTab stats={stats} />
    <GameStatsTab stats={stats} />
    <AdvancedStatsTab stats={stats} isLight={isLight} sos={sos} sosColorClass={sosColorClass} />
  </Tabs>
);

const StatBreakdown: React.FC<StatBreakdownProps> = ({
  wins,
  losses,
  winPercentage,
  gamesWon,
  gamesLost,
  gameWinPercentage,
  strengthOfSchedule,
  closeMatchLosses,
  powerScore,
  rank,
  totalTeams,
  rankChange,
  sweeps = 0,
  sweepRate = 0,
  clutchWins = 0,
  clutchWinPct = 0,
  clutchGame3s = 0,
}) => {
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const sos = parseFloat(strengthOfSchedule);
  const [activeTab, setActiveTab] = useState('core');

  // Get appropriate color classes
  const sosColorClass = getSosColor(sos);

  // Card gradient based on active tab with orange accent
  const getTabGradient = (tabName: string) => {
    return tabName === activeTab
      ? isLight
        ? 'bg-white border-b-2 border-orange-400/80'
        : 'bg-black/30 border-b-2 border-orange-400/50'
      : isLight
        ? 'bg-gray-50/80'
        : 'bg-black/10';
  };

  return (
    <div>
      <SubsectionHeading icon={BarChart3}>Team Stats</SubsectionHeading>
      <StatTabsPanel
        stats={{
          wins,
          losses,
          gamesWon,
          gamesLost,
          winPercentage,
          gameWinPercentage,
          strengthOfSchedule,
          closeMatchLosses,
          powerScore,
          rank,
          totalTeams,
          rankChange,
          sweeps,
          sweepRate,
          clutchWins,
          clutchWinPct,
          clutchGame3s,
        }}
        isLight={isLight}
        sos={sos}
        sosColorClass={sosColorClass}
        getTabGradient={getTabGradient}
        onTabChange={setActiveTab}
      />
    </div>
  );
};

export default React.memo(StatBreakdown);
