import React from 'react';

import { NoPairYet } from '@/components/compare/NoPairYet';
import { TeamComparisonView } from '@/components/compare/TeamComparisonView';
import { LoadingState } from '@/components/ui/loading-state';
import type { TeamComparisonData } from '@/hooks/useTeamComparison';
import { Team } from '@/types';

interface CompareOutcomeProps {
  /** Every team the dropdowns offer (Hidden left out). */
  teams: Team[];
  team1: Team | null;
  team2: Team | null;
  comparison: TeamComparisonData;
}

/**
 * Whichever of the four states the comparison is in: nothing picked, one team
 * picked, loading, or a finished comparison. They were four independent `&&`
 * chains in the page, each repeating the conditions of the ones before it.
 */
export const CompareOutcome: React.FC<CompareOutcomeProps> = ({
  teams,
  team1,
  team2,
  comparison,
}) => {
  if (!team1 && !team2) {
    return <NoPairYet teams={teams} />;
  }

  if (!team1 || !team2) {
    return (
      <div className="text-center py-16">
        <p className="text-muted-foreground">
          Select {team1 ? 'the second' : 'the first'} team to start comparing
        </p>
      </div>
    );
  }

  if (comparison.isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <LoadingState message="Loading comparison..." />
      </div>
    );
  }

  if (!comparison.team1 || !comparison.team2) return null;

  return (
    <TeamComparisonView
      team1={comparison.team1}
      team2={comparison.team2}
      headToHead={comparison.headToHead}
      headToHeadError={comparison.headToHeadError}
      totalsError={comparison.totalsError}
      onRetryTotals={comparison.retryTotals}
    />
  );
};
