import { Users } from 'lucide-react';
import React, { useMemo } from 'react';

import TeamCard from '@/components/teams/TeamCard';
import { TeamListSkeleton } from '@/components/teams/TeamListSkeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorDisplay } from '@/components/ui/error-display';
import { Team } from '@/types';

interface TeamListProps {
  teams: Team[];
  isLoading: boolean;
  onEdit: (team: Team) => void;
  onDelete: (teamId: string) => void;
  viewMode: 'grid' | 'list';
  /** Fetch error to surface as a retryable error state. */
  error?: Error | null;
  /** Retry handler shown alongside the error state. */
  onRetry?: () => void;
}

export const TeamList: React.FC<TeamListProps> = ({
  teams,
  isLoading,
  onEdit,
  onDelete,
  viewMode,
  error,
  onRetry,
}) => {
  // Create a deduplicated array of teams by team ID
  const uniqueTeams = useMemo(() => {
    const uniqueTeamMap = new Map<string, Team>();

    teams.forEach((team) => {
      if (!uniqueTeamMap.has(team.id)) {
        uniqueTeamMap.set(team.id, team);
      }
    });

    return Array.from(uniqueTeamMap.values());
  }, [teams]);

  if (isLoading) {
    return <TeamListSkeleton viewMode={viewMode} />;
  }

  if (error && uniqueTeams.length === 0) {
    return (
      <ErrorDisplay
        variant="card"
        error="We couldn't load the teams. Please try again."
        onRetry={onRetry}
      />
    );
  }

  // A "View All Teams" button used to sit on this empty state and call
  // window.location.reload(), which threw away the cache and landed on the same
  // empty page. This page has no search and no filters either, so the wording
  // no longer offers any.
  if (uniqueTeams.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No teams found"
        description="There are no teams to show yet. An admin adds teams from the admin dashboard."
      />
    );
  }

  // Enhanced grid classes with tighter mobile layout
  const gridClasses =
    viewMode === 'grid'
      ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-1.5 sm:gap-3'
      : 'grid grid-cols-1 xl:grid-cols-2 gap-3 sm:gap-4';

  return (
    <div className={gridClasses}>
      {uniqueTeams.map((team) => (
        <TeamCard
          key={team.id}
          team={team}
          onDelete={onDelete}
          onEdit={onEdit}
          viewMode={viewMode}
        />
      ))}
    </div>
  );
};
