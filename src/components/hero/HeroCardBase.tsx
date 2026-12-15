import { m } from 'framer-motion';
import React from 'react';

import { cn } from '@/lib/utils';

interface HeroCardBaseProps {
  children: React.ReactNode;
  /** Extra classes always applied (use for shadow/rounded overrides). */
  className?: string;
  /** Card-specific colour classes. */
  defaultClassName?: string;
  /** Lift the card a little on hover and press. */
  withHover?: boolean;
  /** Render as a <section> instead of <div>. */
  as?: 'div' | 'section';
  /** Wrap children in a p-4 md:p-6 padding div. */
  padded?: boolean;
}

/**
 * Shared outer shell for hero cards.
 *
 * Handles:
 *  - Optional hover-lift motion wrapper
 *  - Base sizing + shadow + border
 *  - Optional content padding
 */
const HeroCardBase: React.FC<HeroCardBaseProps> = ({
  children,
  className,
  defaultClassName,
  withHover = false,
  as = 'div',
  padded = false,
}) => {
  const shellClasses = cn(
    'relative w-full rounded-xl shadow-md border border-border/30 overflow-hidden',
    defaultClassName,
    className
  );

  const content = padded ? <div className="p-4 md:p-6">{children}</div> : children;

  if (!withHover) {
    const Tag = as;
    return <Tag className={shellClasses}>{content}</Tag>;
  }

  const MotionTag = as === 'section' ? m.section : m.div;

  return (
    <MotionTag
      // tabIndex -1: whileTap makes framer-motion add tabindex=0, which is a Tab
      // stop with nothing to do.
      tabIndex={-1}
      whileHover={{ scale: 1.01, y: -2 }}
      whileTap={{ scale: 0.99 }}
      transition={{ duration: 0.2 }}
      className={shellClasses}
    >
      {content}
    </MotionTag>
  );
};

export default HeroCardBase;
