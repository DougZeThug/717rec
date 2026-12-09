import React from 'react';
import { Link } from 'react-router';

import { cn } from '@/lib/utils';

const RULE = 'border-paper-ink dark:border-paper-cream';

interface PaperSectionProps {
  /** The section's name. Rendered as its heading, in small mono caps. */
  title: string;
  /** A second label cell, such as "Week 7". */
  meta?: React.ReactNode;
  /** A link cell at the end of the label row, such as "View all". */
  action?: { to: string; label: string };
  id?: string;
  className?: string;
  /** Bleed to the screen edges on phones, like the Blind Draw card. */
  bleed?: boolean;
  children: React.ReactNode;
}

/**
 * The quiet paper frame for a lower homepage section: a ruled label row
 * ("Top teams | After week 8 | View all") over the section's content, in a
 * square 1px box. Winter does not use it.
 */
const PaperSection: React.FC<PaperSectionProps> = ({
  title,
  meta,
  action,
  id,
  className,
  bleed = true,
  children,
}) => (
  <section
    id={id}
    className={cn(
      'paper-section border-y text-foreground',
      bleed ? '-mx-5 sm:-mx-7 md:mx-0 md:border' : 'border',
      RULE,
      className
    )}
  >
    <div
      className={cn('paper-mono flex border-b text-xs text-paper-ink dark:text-paper-cream', RULE)}
    >
      <h2 className="flex-1 px-3 py-2 text-xs">{title}</h2>
      {meta !== undefined && <div className={cn('flex-1 border-l px-3 py-2', RULE)}>{meta}</div>}
      {action && (
        <Link
          to={action.to}
          className={cn(
            'flex flex-1 items-center justify-between gap-2 border-l px-3 py-2 no-underline',
            'hover:bg-paper-ink/5 dark:hover:bg-paper-cream/10',
            'focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream',
            RULE
          )}
        >
          {action.label}
          <span aria-hidden="true">→</span>
        </Link>
      )}
    </div>
    {children}
  </section>
);

export default PaperSection;
