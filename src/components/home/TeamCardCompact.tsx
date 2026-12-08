import React from 'react';
import { Link } from 'react-router';

import { cn } from '@/lib/utils';
import { blueAmberHeading } from '@/styles/design-system/blueAmber';
import { Team } from '@/types';
import { toTeamSlug } from '@/utils/teamSlug';

import { TeamLogo } from './TeamLogo';

interface TeamCardCompactProps {
  team: Team;
  rank: number;
  isWinter?: boolean;
}

const TeamCardCompact: React.FC<TeamCardCompactProps> = ({ team, rank, isWinter = false }) => {
  return (
    <Link
      to={`/teams/${toTeamSlug(team.name)}`}
      className={cn(
        'relative flex flex-col items-center p-3 rounded-lg h-full',
        'border border-border/50',
        'shadow-xs hover:shadow-md transition-shadow',
        'min-w-[100px] flex-1',
        'active:scale-[0.98]',
        isWinter
          ? 'frost-card frost-edge'
          : cn(
              'bg-gradient-to-br from-white via-white to-gray-50',
              'dark:from-[#1E1E1E] dark:via-gray-800/90 dark:to-gray-900'
            )
      )}
    >
      {/* Rank badge.

          12px bold text needs 4.5:1 for WCAG AA. The normal themes use the
          primary fill with its own foreground (about 4.9:1 light, 5.4:1 dark).
          Winter keeps white on cyan-700 (5.36:1); cyan-600 is 3.68 and cyan-500
          2.43, so do not brighten it back without re-checking the ratio;
          e2e/a11y.spec.ts catches it, intermittently. */}
      <div
        className={cn(
          'absolute -top-2 -left-1 text-xs font-bold px-2 py-0.5 rounded-full shadow-xs',
          isWinter ? 'bg-cyan-700 text-white' : 'bg-primary text-primary-foreground'
        )}
      >
        #{rank}
      </div>

      {/* Logo */}
      <div className="size-14 relative flex items-center justify-center mb-2 [&_img]:max-h-12 [&_img]:max-w-12">
        <TeamLogo imageUrl={team.imageUrl} teamName={team.name} />
      </div>

      {/* Team name */}
      <h3
        className={cn(
          'font-bebas text-sm uppercase tracking-wide text-center line-clamp-2 break-words w-full',
          isWinter ? 'text-cyan-100' : blueAmberHeading()
        )}
      >
        {team.name}
      </h3>

      {/* Record */}
      <div
        className={cn(
          'text-xs mt-1 tabular-nums',
          isWinter ? 'text-cyan-300/70' : 'text-muted-foreground'
        )}
      >
        {team.wins}-{team.losses}
      </div>
    </Link>
  );
};

export default TeamCardCompact;
