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
  /** For a link that lands on this section's heading. */
  headingId?: string;
  className?: string;
  /** Bleed to the screen edges on phones, like the Blind Draw card. */
  bleed?: boolean;
  children: React.ReactNode;
}

/**
 * The quiet paper frame for a lower homepage section: a heavy ink rule on
 * top, then a mono label row ("Top teams · After week 8 · View all") over the
 * section's content. No box around it: a rule on top, like a poster, keeps the
 * page from reading as stacked boxes.
 */
const PaperSection: React.FC<PaperSectionProps> = ({
  title,
  meta,
  action,
  id,
  headingId,
  className,
  bleed = true,
  children,
}) => (
  <section
    id={id}
    className={cn(
      'paper-section border-t-2 text-foreground',
      bleed && '-mx-3 sm:-mx-7 md:mx-0',
      RULE,
      className
    )}
  >
    {/* The link takes a line of its own where the longest words do not fit beside it. */}
    <div className="paper-mono flex flex-wrap items-center text-xs text-paper-ink dark:text-paper-cream">
      <h2
        id={headingId}
        tabIndex={headingId ? -1 : undefined}
        className="max-w-max grow-99 basis-[min-content] scroll-mt-24 px-3 py-2 text-xs font-semibold"
      >
        {title}
      </h2>
      {/* Full ink (it holds "Tonight · Thu 12.17"); a lighter weight than the title. */}
      {meta !== undefined && <div className="flex-1 px-3 py-2 font-normal">{meta}</div>}
      {action && (
        <Link
          to={action.to}
          className={cn(
            'ml-auto flex min-h-11 items-center gap-2 px-3 py-2 no-underline',
            'hover:bg-paper-ink/5 dark:hover:bg-paper-cream/10',
            'focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream'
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
