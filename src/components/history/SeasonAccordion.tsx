import { AnimatePresence, m } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import React, { useState } from 'react';
import { useLocation } from 'react-router';

import { useRecordBookSource } from '@/hooks/history/useRecordBookSource';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { animatedStart } from '@/lib/motionFeaturesLoaded';
import { cn } from '@/lib/utils';
import { nightFromSearch, seasonIdFromHash } from '@/utils/historyLinks';

import SeasonAccordionExpandedContent from './SeasonAccordionExpandedContent';
import SeasonAccordionHeader from './SeasonAccordionHeader';
import SeasonAccordionSummary from './SeasonAccordionSummary';
import { Season } from './seasonAccordionTypes';
import SeasonNightResults from './SeasonNightResults';
import { useLinkedOpen } from './useLinkedOpen';
import { useSeasonAccordionViewModel } from './useSeasonAccordionViewModel';
import { useSeasonData } from './useSeasonData';

const SeasonAccordion: React.FC<{ season: Season }> = ({ season }) => {
  const { hash, search } = useLocation();
  const isLinked = seasonIdFromHash(hash) === season.id;
  // The league night the address names in this season (`?night=…#season-<id>`), or null.
  const linkedNight = isLinked ? nightFromSearch(search) : null;
  const [isExpanded, setIsExpanded] = useLinkedOpen(`season:${season.id}`, isLinked);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const {
    data: seasonData,
    isLoading,
    error,
    refetch,
    isRefetching,
  } = useSeasonData(season.id, true);
  // The seasons do not wait for this read, and show the stored figures without it.
  const { data: results } = useRecordBookSource(seasonData !== undefined);
  const { isAdminAccessGranted } = useAdminAccess();
  const {
    visibleTeams,
    divisionData,
    teamCount,
    matchCount,
    championTeams,
    titlesUnderReview,
    highlights,
    formatDateRange,
  } = useSeasonAccordionViewModel(season, seasonData, results);

  return (
    // paper-panel: one ink rule on top on the paper page (src/styles/paper.css).
    <div className="paper-panel rounded-xl shadow-md overflow-hidden border bg-card border-border">
      <SeasonAccordionHeader
        season={season}
        dateRange={formatDateRange()}
        teamCount={teamCount}
        matchCount={matchCount}
        isLoading={isLoading}
      />
      {/* Not without the teams: it could then name one that must stay hidden. The
          recap below says that the season did not load. */}
      {linkedNight && (seasonData || !error) && (
        <SeasonNightResults
          key={linkedNight}
          seasonId={season.id}
          nightKey={linkedNight}
          teams={seasonData && visibleTeams}
        />
      )}
      <SeasonAccordionSummary
        seasonId={season.id}
        seasonName={season.name}
        isLoading={isLoading}
        seasonData={seasonData}
        championTeams={championTeams}
        titlesUnderReview={titlesUnderReview}
        highlights={highlights}
      />
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className={cn(
          // 44px tall at every width: a tablet is touched too (it was 41px from 768px).
          'paper-recap w-full min-h-11 px-3 py-2 md:px-6 md:py-3 flex items-center justify-center gap-1.5',
          'text-xs font-semibold uppercase tracking-wider transition-colors',
          'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset',
          'text-muted-foreground hover:text-foreground hover:bg-muted/50 border-t border-border'
        )}
        aria-expanded={isExpanded}
        // Every season has this button: its name says which season. The
        // visible words come first, so a voice command that says them works.
        aria-label={`Full Season Recap, ${season.name}`}
      >
        Full Season Recap
        <ChevronDown
          className={cn('size-3.5 transition-transform duration-200', isExpanded && 'rotate-180')}
        />
      </button>
      {/* initial={false}: a season left open appears at full height, with no grow-in. */}
      <AnimatePresence initial={false}>
        {/* An open editor stays in the page while the recap is closed, only out of
            sight: unmounted, it would lose the unsaved edits without a word. */}
        {(isExpanded || isEditMode) && (
          <m.div
            hidden={!isExpanded}
            initial={animatedStart({ height: 0, opacity: 0 })}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <SeasonAccordionExpandedContent
              isLoading={isLoading}
              error={error}
              season={season}
              seasonData={seasonData}
              visibleTeams={visibleTeams}
              isEditMode={isEditMode}
              setIsEditMode={setIsEditMode}
              isSaving={isSaving}
              setIsSaving={setIsSaving}
              refetch={refetch}
              isRefetching={isRefetching}
              divisionData={divisionData}
              isAdminAccessGranted={isAdminAccessGranted}
            />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default React.memo(SeasonAccordion);
