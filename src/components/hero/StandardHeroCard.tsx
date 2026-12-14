import { m } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { HERO_ICON_MAP } from '@/constants/heroCardPresets';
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

// The hover layer over the card. It draws nothing on quiet paper.
const HOVER_OVERLAY =
  'absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200';

const StandardHeroCard: React.FC<StandardHeroCardProps> = ({ card }) => {
  const Icon = card.icon_name ? HERO_ICON_MAP[card.icon_name] : null;

  const content = (
    <div className="relative flex items-center justify-center gap-3 px-6 py-4">
      {Icon && <Icon className="size-5 transition-transform duration-200 group-hover:scale-110" />}
      <span
        className={cn(
          'uppercase text-lg',
          // Quiet paper: poster type instead of Bebas.
          // Condensed black type closes up word gaps; word-spacing reopens them.
          'font-archivo font-black [word-spacing:0.08em]'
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
    // Quiet paper: a flat logo-navy block. The saved preset colours
    // (card.background_color / text_color) stay in the database; no theme draws them.
    'overflow-hidden rounded-none shadow-none hover:shadow-none border-paper-ink dark:border-paper-cream bg-paper-navy text-paper-cream'
  );

  if (card.cta_url) {
    if (card.cta_url.startsWith('http')) {
      return cardWrapper(
        <a href={card.cta_url} target="_blank" rel="noopener noreferrer" className={baseClasses}>
          <div className={HOVER_OVERLAY} />
          {content}
        </a>
      );
    }

    return cardWrapper(
      <Link to={card.cta_url} className={baseClasses}>
        <div className={HOVER_OVERLAY} />
        {content}
      </Link>
    );
  }

  return cardWrapper(
    <div className={baseClasses}>
      <div className={HOVER_OVERLAY} />
      {content}
    </div>
  );
};

export default StandardHeroCard;
