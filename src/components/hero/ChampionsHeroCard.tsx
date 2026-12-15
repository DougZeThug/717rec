import { m } from 'framer-motion';
import { Crown, Trophy } from 'lucide-react';
import React from 'react';

import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import { useChampionTeams } from '@/hooks/hero-cards/useChampionTeams';
import { cn } from '@/lib/utils';
import { HeroCard } from '@/types/heroCard';

import HeroCardBase from './HeroCardBase';

const getDivisionPriority = (name: string): number => {
  const lower = name.toLowerCase();
  if (lower.includes('competitive')) return 1;
  if (lower.includes('intermediate')) return 2;
  if (lower.includes('recreational')) return 3;
  return 99;
};

interface ChampionsHeroCardProps {
  card: HeroCard;
}

interface TeamData {
  id: string;
  name: string;
  image_url: string | null;
}

const ChampionCardCompact = React.forwardRef<
  HTMLDivElement,
  {
    team: TeamData;
    division: string;
  }
>(({ team, division }, ref) => {
  return (
    // tabIndex -1: whileTap makes framer-motion add tabindex=0, which is a Tab stop
    // with nothing to do.
    <m.div
      ref={ref}
      tabIndex={-1}
      whileTap={{ scale: 0.97 }}
      className={cn(
        'flex flex-col items-center p-3 w-[130px]',
        // Quiet paper: a square tile, no glass blur.
        'bg-white/10'
      )}
    >
      <p className="text-xs font-bebas uppercase tracking-wide mb-2 text-center paper-caps text-white/80">
        {division}
      </p>
      <div className="relative mb-2">
        <div className="ring-2 rounded-lg p-0.5 ring-white/40 bg-white/20">
          {team.image_url ? (
            <img
              src={team.image_url}
              alt={`${division} champion`}
              width={56}
              height={56}
              loading="lazy"
              className="size-14 rounded-lg object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <div className="size-14 rounded-lg flex items-center justify-center bg-white/20">
              <Trophy className="size-6 text-white/70" />
            </div>
          )}
        </div>
        <div className="absolute -top-1 -right-1 rounded-full p-0.5 backdrop-blur-xs bg-white/30">
          <Crown className="size-2.5 text-white" />
        </div>
      </div>
      <p className="font-inter font-semibold text-xs text-center line-clamp-2 text-white">
        {team.name}
      </p>
    </m.div>
  );
});
ChampionCardCompact.displayName = 'ChampionCardCompact';

const ChampionDisplay = React.forwardRef<
  HTMLDivElement,
  {
    team: TeamData;
    division: string;
  }
>(({ team, division }, ref) => {
  return (
    <div
      ref={ref}
      className="flex items-center gap-3 group p-2 rounded-lg transition-colors duration-200 hover:bg-white/10"
    >
      <div className="relative">
        <div className="ring-4 rounded-lg p-1 backdrop-blur-xs transition-transform duration-200 group-hover:scale-105 ring-white/40 bg-white/20">
          {team.image_url ? (
            <img
              src={team.image_url}
              alt={`${division} champion logo for ${team.name}`}
              width={80}
              height={80}
              loading="lazy"
              className="size-20 rounded-lg object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <div className="size-20 rounded-lg flex items-center justify-center bg-white/20">
              <Trophy className="size-10 text-white/70" />
            </div>
          )}
        </div>
        <div className="absolute -top-1 -right-1 rounded-full p-1 backdrop-blur-xs bg-white/30">
          <Crown className="size-3 text-white" />
        </div>
      </div>

      <div className="flex-1">
        <p className="text-xs font-bebas uppercase tracking-wide mb-1 paper-caps text-white/80">
          Champion
        </p>
        <p className="font-inter font-semibold text-sm text-white">{team.name}</p>
      </div>
    </div>
  );
});
ChampionDisplay.displayName = 'ChampionDisplay';

const ChampionsHeroCard: React.FC<ChampionsHeroCardProps> = ({ card }) => {
  const championsMap = (card.metadata?.champions as Record<string, string>) || {};

  const { data, isLoading, error } = useChampionTeams(championsMap);

  const baseShellClasses = cn(
    'p-4 md:p-6 transition-shadow duration-200',
    // Quiet paper: a flat, square logo-navy panel (no amber gradient or glow).
    'rounded-none shadow-none border-paper-ink dark:border-paper-cream'
  );
  const defaultShellClass = 'bg-paper-navy';

  // Plain section used for loading/error states (no motion wrapper needed)
  const plainSectionClasses = cn(
    'relative w-full',
    baseShellClasses,
    'overflow-hidden',
    defaultShellClass
  );

  if (isLoading) {
    return (
      <section className={cn(plainSectionClasses, 'animate-pulse')}>
        <div className="h-6 bg-white/20 rounded mb-4 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
          {['champ-1', 'champ-2', 'champ-3', 'champ-4'].map((k) => (
            <div key={k} className="bg-white/10 backdrop-blur-xs rounded-xl p-3 md:p-4">
              <div className="h-3 bg-white/20 rounded w-24 mb-2" />
              <div className="flex items-center gap-3">
                <div className="size-20 bg-white/20 rounded-lg" />
                <div className="space-y-1">
                  <div className="h-3 bg-white/20 rounded w-16" />
                  <div className="h-4 bg-white/20 rounded w-24" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (error || !data) {
    return (
      <section className={plainSectionClasses}>
        <h2 className="text-xl md:text-2xl font-bold mb-4 flex items-center gap-2 text-white">
          <Trophy className="size-6" />
          Champions - Error Loading
        </h2>
        <p className="text-white/80">Unable to load champions. Please try again later.</p>
      </section>
    );
  }

  const divisionOrder = Object.keys(championsMap).sort((a, b) => {
    return getDivisionPriority(a) - getDivisionPriority(b);
  });

  return (
    <HeroCardBase
      as="section"
      withHover
      defaultClassName={defaultShellClass}
      className={baseShellClasses}
    >
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <Trophy className="size-6 text-white" />
        <h2
          className={cn(
            'text-xl md:text-2xl uppercase',
            // Condensed black type closes up word gaps; word-spacing reopens them.
            'font-archivo font-black text-paper-cream [word-spacing:0.08em]'
          )}
        >
          {card.title.replace(/🏆\s*/gu, '')}
        </h2>
      </div>

      {/* Mobile Carousel */}
      <div className="block md:hidden">
        <Carousel
          opts={{ align: 'start', loop: false, dragFree: true, skipSnaps: true, duration: 20 }}
        >
          <CarouselContent className="-ml-2">
            {divisionOrder.map((divisionName) => {
              const teamId = championsMap[divisionName];
              const team = data.teams.find((t) => t.id === teamId);
              if (!team) return null;

              return (
                <CarouselItem key={divisionName} className="pl-2 basis-[140px]">
                  <ChampionCardCompact team={team} division={divisionName} />
                </CarouselItem>
              );
            })}
          </CarouselContent>
        </Carousel>
        <p className="text-xs text-center mt-3 text-white/60">Swipe to see all champions →</p>
      </div>

      {/* Desktop Grid */}
      <div className="hidden md:grid grid-cols-2 gap-4 md:gap-6">
        {divisionOrder.map((divisionName) => {
          const teamId = championsMap[divisionName];
          const team = data.teams.find((t) => t.id === teamId);

          if (!team) return null;

          return (
            <div key={divisionName} className="p-3 md:p-4 bg-white/10">
              <h3 className="text-xs uppercase tracking-wide text-center mb-2 font-bebas paper-caps text-white/80">
                {divisionName}
              </h3>
              <ChampionDisplay team={team} division={divisionName} />
            </div>
          );
        })}
      </div>
    </HeroCardBase>
  );
};

export default React.memo(ChampionsHeroCard);
