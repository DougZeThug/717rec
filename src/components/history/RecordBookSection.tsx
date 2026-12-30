import { ChevronDown } from 'lucide-react';
import React, { lazy, Suspense, useId } from 'react';
import { useLocation } from 'react-router';

import { cn } from '@/lib/utils';
import { RECORD_BOOK_ID } from '@/utils/historyLinks';

import { useLinkedOpen } from './useLinkedOpen';

// Lazy: the History page does not carry the record book's code (or the career
// totals it reuses) until a reader opens it.
const RecordBookBody = lazy(() => import('./RecordBookBody'));

/** The panel's name and one-line description, inside its toggle button. */
const RecordBookTitle: React.FC = () => (
  <span className="flex flex-col gap-0.5 min-w-0">
    <span className="paper-title text-lg md:text-xl font-bebas uppercase tracking-wide leading-tight text-foreground">
      League Record Book
    </span>
    <span className="text-xs font-inter text-muted-foreground">
      All-time records from the league&apos;s results
    </span>
  </span>
);

/**
 * The League Record Book: a closed panel above the seasons. Closed, it reads
 * nothing itself and adds one row to the page, so the season list never waits
 * for it. (The seasons read the same results after they load, to check their figures.)
 * It remembers being open the same way the seasons do (Back from a holder's team
 * page returns to it open), and a link to `/history#record-book` opens it.
 */
const RecordBookSection: React.FC = () => {
  const { hash } = useLocation();
  const [isOpen, setIsOpen] = useLinkedOpen(RECORD_BOOK_ID, hash === `#${RECORD_BOOK_ID}`);
  const panelId = useId();

  return (
    <section className="paper-panel rounded-xl shadow-md overflow-hidden border bg-card border-border">
      <h2 className="m-0">
        <button
          id={RECORD_BOOK_ID}
          type="button"
          aria-expanded={isOpen}
          aria-controls={isOpen ? panelId : undefined}
          onClick={() => setIsOpen(!isOpen)}
          className={cn(
            'w-full min-h-11 scroll-mt-24 px-3 py-3 md:px-6 md:py-4 flex items-center justify-between gap-3 text-left',
            'transition-colors hover:bg-muted/50',
            // --ring is the paper orange on the paper page. Inset: the panel clips overflow.
            'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
          )}
        >
          <RecordBookTitle />
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform duration-200',
              isOpen && 'rotate-180'
            )}
          />
        </button>
      </h2>
      {isOpen && (
        <div id={panelId} className="border-t border-border">
          <Suspense
            fallback={
              <p role="status" className="px-3 py-4 md:px-6 text-sm text-muted-foreground">
                Loading records...
              </p>
            }
          >
            <RecordBookBody />
          </Suspense>
        </div>
      )}
    </section>
  );
};

export default RecordBookSection;
