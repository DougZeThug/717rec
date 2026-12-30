import { BarChart3, Target, Trophy, Users } from 'lucide-react';
import React from 'react';

import { SummaryCard } from '@/components/ui/summary-card';
import { LeagueOverview } from '@/hooks/useLeagueInsights';

interface LeagueOverviewCardsProps {
  overview: LeagueOverview;
}

const LeagueOverviewCards: React.FC<LeagueOverviewCardsProps> = ({ overview }) => {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      <SummaryCard
        icon={Users}
        iconColor="text-muted-foreground"
        iconBgColor=""
        title="Teams"
        value={overview.totalTeams}
      />
      <SummaryCard
        icon={Trophy}
        iconColor="text-muted-foreground"
        iconBgColor=""
        title="Decided Matches"
        value={overview.decidedMatches ?? '—'}
        description={overview.decidedMatches === null ? 'Some results missing' : undefined}
      />
      <SummaryCard
        icon={BarChart3}
        iconColor="text-muted-foreground"
        iconBgColor=""
        title="Avg Power Score"
        value={overview.avgPowerScore}
        description={`Median: ${overview.medianPowerScore}`}
      />
      <SummaryCard
        icon={Target}
        iconColor="text-muted-foreground"
        iconBgColor=""
        title="Avg Win Rate"
        value={`${overview.avgWinPct}%`}
      />
    </div>
  );
};

export default LeagueOverviewCards;
