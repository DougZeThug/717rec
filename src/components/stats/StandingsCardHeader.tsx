import { ChevronDown } from 'lucide-react';
import React from 'react';

import { CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

import { STANDINGS_HEADER_CLASSES, STANDINGS_TITLE_CLASSES } from './fullRankingsStyles';
import { PowerScoreInfoPopover } from './PowerScoreInfoPopover';
import ViewToggle from './ViewToggle';

interface StandingsCardHeaderProps {
  isMobile: boolean;
  isOpen: boolean;
  view: 'division' | 'all';
  onViewChange: (view: 'division' | 'all') => void;
  /** False before any division has games: the toggle would change nothing. */
  showViewToggle?: boolean;
}

/** Stop a click on the view toggle from reaching the card behind it. */
const stopCardClick = (event: React.MouseEvent) => event.stopPropagation();

/** The heading or the description line, with the Power Score explainer beside it. */
const HeaderTitle: React.FC<{ isMobile: boolean }> = ({ isMobile }) => (
  <div className="flex items-center gap-1">
    {/* Phone: the title. On a desktop the page's "Standings" heading sits just
        above, so this title said the same thing twice; on a phone that
        heading is visually hidden (StatsPageHeader). Desktop: the one-line
        description, so the explainer button sits beside it, not alone. */}
    {isMobile ? (
      <CardTitle
        as="h2"
        className={cn('font-bebas uppercase tracking-wide text-lg', STANDINGS_TITLE_CLASSES)}
        style={{ letterSpacing: '0.5px' }}
      >
        Current Standings
      </CardTitle>
    ) : (
      <>
        {/* Hidden on a desktop (the page title says it), but screen readers
            still need an h2 here: the division names below it are h3. */}
        <h2 className="sr-only">Current Standings</h2>
        <CardDescription className="line-clamp-2 font-inter">
          Based on opponent-weighted win percentage, strength of schedule (SOS), and game-level
          performance
        </CardDescription>
      </>
    )}
    {/* On both layouts: the description is desktop-only, so a phone would
        otherwise have no explanation at all. */}
    <PowerScoreInfoPopover />
  </div>
);

/** The controls on the right of the header: the view toggle and the chevron. */
const HeaderActions: React.FC<{
  isMobile: boolean;
  isOpen: boolean;
  view: 'division' | 'all';
  onViewChange: (view: 'division' | 'all') => void;
  showViewToggle: boolean;
}> = ({ isMobile, isOpen, view, onViewChange, showViewToggle }) => (
  <div className="flex items-center gap-2 ml-auto">
    {isOpen && !isMobile && showViewToggle && (
      <div onClick={stopCardClick}>
        <ViewToggle view={view} onViewChange={onViewChange} />
      </div>
    )}
    <CollapsibleTrigger
      aria-label={isOpen ? 'Collapse current standings' : 'Expand current standings'}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md p-1 hover:bg-muted/50 transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronDown
        className={cn('size-5 transition-transform', isOpen && 'rotate-180')}
        aria-hidden="true"
      />
    </CollapsibleTrigger>
  </div>
);

/**
 * The standings card's title row. Split into title and actions to keep each
 * JSX tree shallow; the header is a plain container rather than the collapse
 * trigger because it holds a focusable control (ViewToggle), and nesting
 * focusable content inside a button-role element violates axe
 * no-focusable-content.
 */
export const StandingsCardHeader: React.FC<StandingsCardHeaderProps> = ({
  isMobile,
  isOpen,
  view,
  onViewChange,
  showViewToggle = true,
}) => (
  <CardHeader
    className={cn(
      isMobile ? 'py-2.5 px-3' : 'py-4',
      'rounded-t-lg transition-colors',
      STANDINGS_HEADER_CLASSES
    )}
  >
    <div className="flex items-center justify-between gap-2">
      <HeaderTitle isMobile={isMobile} />
      <HeaderActions
        isMobile={isMobile}
        isOpen={isOpen}
        view={view}
        onViewChange={onViewChange}
        showViewToggle={showViewToggle}
      />
    </div>
  </CardHeader>
);
