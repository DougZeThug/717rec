import { m } from 'framer-motion';
import { ChevronRight, Sparkles, Star, Trophy } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { useSeasonalTheme } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';
import { HeroCard } from '@/types/heroCard';

interface AnnouncementHeroCardProps {
  card: HeroCard;
}

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Trophy,
  Star,
  Sparkles,
  ChevronRight,
};

// Title and optional subtitle block
const AnnouncementText: React.FC<{ card: HeroCard; shouldApplyWinter: boolean }> = ({
  card,
  shouldApplyWinter,
}) => (
  <div className="text-center">
    <h3
      className={cn(
        'text-xl md:text-2xl uppercase',
        // Quiet paper: poster type instead of Bebas.
        // Condensed black type closes up word gaps; word-spacing reopens them.
        shouldApplyWinter
          ? 'font-bebas tracking-wide'
          : 'font-archivo font-black [word-spacing:0.08em]'
      )}
    >
      {card.title}
    </h3>
    {card.subtitle && (
      <p
        className={cn(
          'text-sm font-inter mt-1',
          shouldApplyWinter ? 'text-violet-200/90' : 'opacity-90'
        )}
      >
        {card.subtitle}
      </p>
    )}
  </div>
);

const AnnouncementHeroCard: React.FC<AnnouncementHeroCardProps> = ({ card }) => {
  const Icon = card.icon_name ? iconMap[card.icon_name] : Trophy;
  const { shouldApplyWinter } = useSeasonalTheme();

  const content = (
    // tabIndex -1: whileTap makes framer-motion add tabindex=0, which is a Tab stop
    // with nothing to do. The real link around it keeps its own stop.
    <m.div
      tabIndex={-1}
      whileHover={{ scale: 1.02, y: -2 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.2 }}
    >
      <div
        className={cn(
          'relative rounded-xl shadow-lg hover:shadow-xl transition-shadow duration-200',
          'border-t-4',
          shouldApplyWinter
            ? cn(
                'winter-card-full overflow-visible',
                'border-t-violet-400',
                'border border-violet-500/20'
              )
            : // Quiet paper: a cream notice with an ink frame and an orange
              // top rule. The saved preset colours stay in the database.
              cn(
                'overflow-hidden rounded-none shadow-none hover:shadow-none',
                'border border-paper-ink border-t-4 border-t-paper-orange',
                'bg-paper-cream dark:bg-card dark:border-paper-cream/60 dark:border-t-paper-orange'
              )
        )}
      >
        {/* Static inner glow (not on quiet paper: no glows) */}
        {shouldApplyWinter && (
          <div className="absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-white/5 pointer-events-none" />
        )}

        {/* Decorative elements - static */}
        <div className="absolute top-2 left-4 opacity-30">
          {Icon && <Icon className="size-8" />}
        </div>
        <div className="absolute bottom-2 right-4 opacity-30">
          {Icon && <Icon className="size-8" />}
        </div>

        <div
          className={cn(
            'relative z-10 flex items-center justify-center gap-3 px-6 py-5',
            shouldApplyWinter ? 'text-violet-50' : 'text-paper-ink dark:text-paper-cream'
          )}
        >
          {Icon && (
            <m.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.3 }}
            >
              <Icon className="size-6" />
            </m.div>
          )}

          <AnnouncementText card={card} shouldApplyWinter={shouldApplyWinter} />

          {card.cta_url && (
            <ChevronRight className="size-6 transition-transform group-hover:translate-x-1" />
          )}
        </div>
      </div>
    </m.div>
  );

  if (card.cta_url) {
    if (card.cta_url.startsWith('http')) {
      return (
        <a href={card.cta_url} target="_blank" rel="noopener noreferrer" className="group block">
          {content}
        </a>
      );
    }

    return (
      <Link to={card.cta_url} className="group block">
        {content}
      </Link>
    );
  }

  return content;
};

export default AnnouncementHeroCard;
