import { m } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { HERO_ICON_MAP } from '@/constants/heroCardPresets';
import { useSeasonalTheme } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';
import { HeroCard } from '@/types/heroCard';

interface StandardHeroCardProps {
  card: HeroCard;
}

const cardWrapper = (children: React.ReactNode) => (
  // tabIndex -1: whileTap makes framer-motion add tabindex=0, which is a Tab stop
  // with nothing to do. The real link inside keeps its own stop.
  <m.div
    tabIndex={-1}
    whileHover={{ scale: 1.02, y: -1 }}
    whileTap={{ scale: 0.98 }}
    transition={{ duration: 0.15 }}
  >
    {children}
  </m.div>
);

const StandardHeroCard: React.FC<StandardHeroCardProps> = ({ card }) => {
  const Icon = card.icon_name ? HERO_ICON_MAP[card.icon_name] : null;
  const { shouldApplyWinter } = useSeasonalTheme();

  const content = (
    <div className="relative flex items-center justify-center gap-3 px-6 py-4">
      {Icon && <Icon className="size-5 transition-transform duration-200 group-hover:scale-110" />}
      <span
        className={cn(
          'uppercase text-lg',
          // Quiet paper: poster type instead of Bebas.
          // Condensed black type closes up word gaps; word-spacing reopens them.
          shouldApplyWinter
            ? 'font-bebas tracking-wide'
            : 'font-archivo font-black [word-spacing:0.08em]'
        )}
      >
        {card.title}
      </span>
      {card.cta_url && (
        <ChevronRight className="size-5 transition-transform duration-200 group-hover:translate-x-1" />
      )}
    </div>
  );

  const baseClasses = cn(
    'group relative block w-full',
    'transition-all duration-200',
    'rounded-xl shadow-md hover:shadow-lg',
    'border border-border/30',
    shouldApplyWinter
      ? cn('winter-card-full overflow-visible', 'text-cyan-50')
      : // Quiet paper: a flat logo-navy block. The saved preset colours
        // (card.background_color / text_color) stay in the database; no theme draws them.
        'overflow-hidden rounded-none shadow-none hover:shadow-none border-paper-ink dark:border-paper-cream bg-paper-navy text-paper-cream'
  );

  if (card.cta_url) {
    if (card.cta_url.startsWith('http')) {
      return cardWrapper(
        <a href={card.cta_url} target="_blank" rel="noopener noreferrer" className={baseClasses}>
          <div
            className={cn(
              'absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200',
              shouldApplyWinter
                ? 'bg-gradient-to-r from-cyan-500/10 to-transparent'
                : 'bg-gradient-to-r from-white/10 to-transparent'
            )}
          />
          {content}
        </a>
      );
    }

    return cardWrapper(
      <Link to={card.cta_url} className={baseClasses}>
        <div
          className={cn(
            'absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200',
            shouldApplyWinter
              ? 'bg-gradient-to-r from-cyan-500/10 to-transparent'
              : 'bg-gradient-to-r from-white/10 to-transparent'
          )}
        />
        {content}
      </Link>
    );
  }

  return cardWrapper(
    <div className={baseClasses}>
      <div
        className={cn(
          'absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200',
          shouldApplyWinter
            ? 'bg-gradient-to-r from-cyan-500/10 to-transparent'
            : 'bg-gradient-to-r from-white/10 to-transparent'
        )}
      />
      {content}
    </div>
  );
};

export default StandardHeroCard;
