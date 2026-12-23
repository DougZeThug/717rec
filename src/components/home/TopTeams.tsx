import React, { useMemo } from 'react';
import { Link } from 'react-router';

import TeamBadgeCollection from '@/components/badges/TeamBadgeCollection';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import { SectionError } from '@/components/ui/SectionError';
import { useAllTeamBadges } from '@/hooks/useTeamBadges';
import { cn } from '@/lib/utils';
import { Team } from '@/types';
import { TeamBadgeEvent } from '@/types/badges';
import { formatPowerScore } from '@/utils/colors';
import { toTeamCanonicalPath } from '@/utils/teamDetailsUtils/teamSeoUtils';

import PaperSection from './PaperSection';

interface TopTeamsProps {
  teams: Team[];
  /** Fetch error to surface as a retryable error state. */
  error?: Error | null;
  /** Retry handler shown alongside the error state. */
  onRetry?: () => void;
}

const RULE = 'border-paper-ink dark:border-paper-cream';

// The logo square, with the team's badges in the corner on desktop.
const PaperTeamLogo: React.FC<{ team: Team; badges?: TeamBadgeEvent[] }> = ({ team, badges }) => (
  <div className={cn('relative aspect-square border-b bg-paper-cream', RULE)}>
    <TeamLogo
      imageUrl={team.imageUrl}
      teamName={team.name}
      size="fill"
      decorative
      // The square is cream in both themes: ink initials read on it.
      className="bg-transparent text-paper-ink"
    />
    {badges && (
      <TeamBadgeCollection
        teamId={team.id}
        size="sm"
        maxDisplay={3}
        orientation="vertical"
        prefetchedBadges={badges}
        // The whole cell is a link: a button inside it would be nested.
        interactive={false}
        className="absolute top-2 right-2"
      />
    )}
  </div>
);

/**
 * One team in the quiet paper Top Teams grid: the logo big in a square, then
 * the rank in poster type with the Power Score beside it, the name and the record.
 */
const PaperTeamCell: React.FC<{
  team: Team;
  rank: number;
  /** From toTeamCanonicalPath: the slug, or the id when two teams share it. */
  href: string;
  badges?: TeamBadgeEvent[];
  compact?: boolean;
}> = ({ team, rank, href, badges, compact = false }) => (
  <Link
    to={href}
    className={cn(
      'group flex h-full flex-col text-paper-ink no-underline dark:text-paper-cream',
      'hover:bg-paper-ink/5 dark:hover:bg-paper-cream/10',
      'focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream'
    )}
  >
    <PaperTeamLogo team={team} badges={compact ? undefined : badges} />
    <div className={cn('flex flex-col', compact ? 'gap-1 p-2' : 'gap-1.5 px-3 pt-2.5 pb-3')}>
      {/* The score that sets the order sits beside the rank it gives. */}
      <span className="flex items-baseline justify-between gap-2">
        <span
          className={cn(
            'paper-display',
            compact ? 'text-[32px]' : 'text-[52px]',
            rank === 1 && 'text-orange-700 dark:text-paper-orange'
          )}
        >
          {rank}
        </span>
        {team.power_score != null && (
          <span
            className={cn('paper-mono font-semibold tabular-nums', compact ? 'text-sm' : 'text-lg')}
          >
            <span className="text-xs font-normal text-muted-foreground">PWR </span>
            {formatPowerScore(team.power_score)}
          </span>
        )}
      </span>
      <h3
        className={cn(
          'paper-display line-clamp-2 break-words group-hover:underline',
          compact ? 'text-base' : 'text-xl'
        )}
      >
        {team.name}
      </h3>
      <span className="paper-mono text-xs tabular-nums text-muted-foreground">
        {team.wins ?? 0}–{team.losses ?? 0}
      </span>
    </div>
  </Link>
);

// Phone: a swipeable row of ruled cells.
const PaperTeamCarousel: React.FC<{ teams: Team[]; allTeams: Team[] }> = ({ teams, allTeams }) => (
  <div className="md:hidden">
    <Carousel
      opts={{ align: 'start', loop: false, dragFree: true, skipSnaps: true, duration: 20 }}
      className="w-full"
    >
      <CarouselContent className="ml-0">
        {teams.map((team, index) => (
          <CarouselItem
            key={team.id}
            className={cn('basis-[148px] pl-0', index > 0 && 'border-l', RULE)}
          >
            <PaperTeamCell
              team={team}
              rank={index + 1}
              href={toTeamCanonicalPath(team, allTeams)}
              compact
            />
          </CarouselItem>
        ))}
      </CarouselContent>
    </Carousel>
    <p className={cn('paper-mono border-t px-3 py-2 text-xs text-muted-foreground', RULE)}>
      Swipe to see more →
    </p>
  </div>
);

// Desktop: the top four in a ruled grid.
const PaperTeamGrid: React.FC<{
  teams: Team[];
  allTeams: Team[];
  badgesByTeam: Map<string, TeamBadgeEvent[]>;
}> = ({ teams, allTeams, badgesByTeam }) => (
  <div className="hidden md:grid md:grid-cols-4">
    {teams.slice(0, 4).map((team, index) => (
      <div key={team.id} className={cn(index > 0 && 'border-l', RULE)}>
        <PaperTeamCell
          team={team}
          rank={index + 1}
          href={toTeamCanonicalPath(team, allTeams)}
          badges={badgesByTeam.get(team.id) || []}
        />
      </div>
    ))}
  </div>
);

const PaperTopTeams: React.FC<{
  teams: Team[];
  allTeams: Team[];
  badgesByTeam: Map<string, TeamBadgeEvent[]>;
}> = ({ teams, allTeams, badgesByTeam }) => (
  <PaperSection
    id="top-teams-section"
    title="Top Teams by Power Score"
    action={{ to: '/stats?view=all', label: 'Standings' }}
  >
    <PaperTeamCarousel teams={teams} allTeams={allTeams} />
    <PaperTeamGrid teams={teams} allTeams={allTeams} badgesByTeam={badgesByTeam} />
  </PaperSection>
);

const TopTeams: React.FC<TopTeamsProps> = ({ teams, error, onRetry }) => {
  const { data: allBadges } = useAllTeamBadges();
  // Memoize to prevent creating new array reference on every render
  const topTenTeams = useMemo(() => teams.slice(0, 10), [teams]);

  const badgesByTeam = useMemo(() => {
    if (!allBadges) return new Map<string, TeamBadgeEvent[]>();
    const map = new Map<string, TeamBadgeEvent[]>();
    for (const badge of allBadges) {
      const existing = map.get(badge.team_id) || [];
      existing.push(badge);
      map.set(badge.team_id, existing);
    }
    return map;
  }, [allBadges]);

  // One quiet line, like every other Home section. It was a big red card in a
  // 280px panel. Hidden while Home's one outage notice shows.
  if (error) {
    return <SectionError compact title="Top teams" onRetry={() => onRetry?.()} />;
  }

  // The home page leaves the block out when no team is ranked yet.
  if (topTenTeams.length === 0) return null;

  return <PaperTopTeams teams={topTenTeams} allTeams={teams} badgesByTeam={badgesByTeam} />;
};

export default TopTeams;
