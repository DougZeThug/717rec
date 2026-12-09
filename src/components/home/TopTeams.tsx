import { Trophy } from 'lucide-react';
import React, { useMemo } from 'react';
import { Link } from 'react-router';

import TeamBadgeCollection from '@/components/badges/TeamBadgeCollection';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { Button } from '@/components/ui/button';
import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import { SectionHeader } from '@/components/ui/CollapsibleSection';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorDisplay } from '@/components/ui/error-display';
import { useSeasonalTheme } from '@/hooks/useSeasonalTheme';
import { useAllTeamBadges } from '@/hooks/useTeamBadges';
import { cn } from '@/lib/utils';
import { Team } from '@/types';
import { TeamBadgeEvent } from '@/types/badges';
import { formatPowerScore } from '@/utils/colors';
import { toTeamCanonicalPath } from '@/utils/teamDetailsUtils/teamSeoUtils';

import PaperSection from './PaperSection';
import TeamCard from './TeamCard';
import TeamCardCompact from './TeamCardCompact';

interface TopTeamsProps {
  teams: Team[];
  /** Fetch error to surface as a retryable error state. */
  error?: Error | null;
  /** Retry handler shown alongside the error state. */
  onRetry?: () => void;
}

// Reserve minimum height to prevent layout shift during loading
const sectionStyle = { minHeight: '280px' };

const RULE = 'border-paper-ink dark:border-paper-cream';

// The logo square, with the team's badges in the corner on desktop.
const PaperTeamLogo: React.FC<{ team: Team; badges?: TeamBadgeEvent[] }> = ({ team, badges }) => (
  <div className={cn('relative aspect-square border-b bg-paper-cream', RULE)}>
    <TeamLogo
      imageUrl={team.imageUrl}
      teamName={team.name}
      size="fill"
      decorative
      className="bg-transparent"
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
 * the rank in poster type, the name, and record and Power Score in mono.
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
      <span
        className={cn(
          'paper-display',
          compact ? 'text-[32px]' : 'text-[52px]',
          rank === 1 && 'text-orange-700 dark:text-paper-orange'
        )}
      >
        {rank}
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
        {!compact && team.power_score != null && <> · PWR {formatPowerScore(team.power_score)}</>}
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
    title="Top Teams"
    action={{ to: '/teams', label: 'View all' }}
  >
    <PaperTeamCarousel teams={teams} allTeams={allTeams} />
    <PaperTeamGrid teams={teams} allTeams={allTeams} badgesByTeam={badgesByTeam} />
  </PaperSection>
);

const TopTeams: React.FC<TopTeamsProps> = ({ teams, error, onRetry }) => {
  const { shouldApplyWinter } = useSeasonalTheme();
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

  const sectionClasses = cn(
    'py-6 md:py-8 px-4 md:px-6 rounded-xl shadow-xs mb-4 mt-4',
    shouldApplyWinter ? 'winter-card-full winter-card-surface' : 'paper-panel',
    '' // Animation handled by parent PageTransition to avoid double animation CLS
  );

  if (error) {
    return (
      <section id="top-teams-section" className={sectionClasses} style={sectionStyle}>
        <ErrorDisplay
          variant="card"
          error="We couldn't load the top teams. Please try again."
          onRetry={onRetry}
        />
      </section>
    );
  }

  if (topTenTeams.length === 0) {
    return (
      <section id="top-teams-section" className={sectionClasses} style={sectionStyle}>
        <EmptyState
          icon={Trophy}
          title="No Teams Ranked Yet"
          description="Teams will appear here once the season starts and matches are played."
          actions={[
            {
              label: 'View All Teams',
              onClick: () => (window.location.href = '/teams'),
              variant: 'default',
            },
          ]}
        />
      </section>
    );
  }

  if (!shouldApplyWinter) {
    return <PaperTopTeams teams={topTenTeams} allTeams={teams} badgesByTeam={badgesByTeam} />;
  }

  return (
    <section id="top-teams-section" className={sectionClasses} style={sectionStyle}>
      <SectionHeader
        title="Top Teams"
        icon={Trophy}
        iconColor={shouldApplyWinter ? 'text-cyan-400' : 'text-amber-500'}
        className="gap-y-3"
        action={
          <Button
            asChild
            variant="blueOrange"
            className={cn(
              'shadow-md hover:shadow-lg transition-all duration-200 font-semibold',
              shouldApplyWinter && 'btn-winter-primary'
            )}
          >
            <Link to="/teams">View All</Link>
          </Button>
        }
      />

      {/* Mobile: Horizontal Carousel */}
      <div className="block md:hidden">
        <Carousel
          opts={{
            align: 'start',
            loop: false,
            dragFree: true,
            skipSnaps: true,
            duration: 20,
          }}
          className="w-full"
        >
          <CarouselContent className="-ml-2">
            {topTenTeams.map((team, index) => (
              <CarouselItem key={team.id} className="pl-2 basis-[140px]">
                <div className="pt-5 pb-1 h-full">
                  <TeamCardCompact team={team} rank={index + 1} isWinter={shouldApplyWinter} />
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>
        </Carousel>
        <p
          className={cn(
            'text-xs text-center mt-3',
            shouldApplyWinter ? 'text-cyan-300/60' : 'text-muted-foreground'
          )}
        >
          Swipe to see more →
        </p>
      </div>

      {/* Desktop: Grid Layout (show top 4) */}
      <div className="hidden md:grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {topTenTeams.slice(0, 4).map((team, index) => (
          <TeamCard
            key={team.id}
            team={team}
            delay={index * 0.1}
            isWinter={shouldApplyWinter}
            prefetchedBadges={badgesByTeam.get(team.id) || []}
          />
        ))}
      </div>
    </section>
  );
};

export default TopTeams;
