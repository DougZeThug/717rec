import { AnimatePresence, m } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import React, { useEffect, useRef } from 'react';

import { TeamList } from '@/components/teams/TeamList';
import { useScrollBehavior } from '@/hooks/usePrefersReducedMotion';
import { animatedStart } from '@/lib/motionFeaturesLoaded';
import { cn } from '@/lib/utils';
import { Team } from '@/types';

interface TeamsDivisionSectionProps {
  divisionName: string;
  teams: Team[];
  isExpanded: boolean;
  /** True only when a visitor opened this section, never for the default one. */
  scrollIntoViewOnExpand: boolean;
  onToggleExpand: () => void;
  onEditTeam: (team: Team) => void;
  onDeleteTeam: (teamId: string) => void;
  isLoading: boolean;
  viewMode: 'grid' | 'list';
}

const DivisionTitle: React.FC<{ divisionName: string; teamCount: number }> = ({
  divisionName,
  teamCount,
}) => (
  <span>
    {divisionName}
    <span className="ml-1.5 text-muted-foreground text-sm font-inter font-normal">
      ({teamCount})
    </span>
  </span>
);

export const TeamsDivisionSection: React.FC<TeamsDivisionSectionProps> = ({
  divisionName,
  teams,
  isExpanded,
  scrollIntoViewOnExpand,
  onToggleExpand,
  onEditTeam,
  onDeleteTeam,
  isLoading,
  viewMode,
}) => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const scrollBehavior = useScrollBehavior();
  const contentId = React.useId();

  // Only a section the visitor opened scrolls itself to the top of the screen.
  // The division that opens by default must leave the page where it is —
  // including the position the Teams page restored on the way back from a team.
  // No offset: nothing on this page is pinned at the top (the navbar scrolls
  // away), so the section header can sit right at the top edge.
  // Use double requestAnimationFrame to prevent forced reflow
  useEffect(() => {
    if (scrollIntoViewOnExpand && sectionRef.current) {
      const element = sectionRef.current;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const scrollTop = element.getBoundingClientRect().top + window.pageYOffset;
          window.scrollTo({ top: scrollTop, behavior: scrollBehavior });
        });
      });
    }
  }, [scrollIntoViewOnExpand, scrollBehavior]);

  if (teams.length === 0) return null;

  return (
    <div className="space-y-2 border-b pb-3 sm:pb-6 last:border-b-0" ref={sectionRef}>
      {/* The whole header is the toggle. The chevron is decoration inside it:
          as its own button it had no accessible name and no handler, so a
          keyboard or screen-reader user could not open a division at all. */}
      <h3 className="font-bebas text-base sm:text-lg uppercase tracking-wide">
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={isExpanded}
          aria-controls={contentId}
          className={cn(
            'flex w-full justify-between items-center text-left',
            'paper-label paper-clear bg-muted/50 rounded-lg',
            'px-3 py-2 sm:px-4 sm:py-3',
            // 44px tall to tap (it was 40px).
            'min-h-11',
            'hover:bg-accent transition-colors',
            'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring'
          )}
        >
          <DivisionTitle divisionName={divisionName} teamCount={teams.length} />
          <ChevronDown
            size={18}
            aria-hidden="true"
            className={cn('shrink-0 transition-transform duration-300', isExpanded && 'rotate-180')}
          />
        </button>
      </h3>

      {/* initial={false}: a division open on load appears at full height, with no grow-in. */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <m.div
            id={contentId}
            initial={animatedStart({ height: 0, opacity: 0 })}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <div className="pt-1 sm:pt-2">
              <TeamList
                teams={teams}
                isLoading={isLoading}
                onEdit={onEditTeam}
                onDelete={onDeleteTeam}
                viewMode={viewMode}
              />
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
};
