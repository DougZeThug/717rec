import { ChevronDown } from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';

import { PAGE_FRAME } from '@/components/layout/pageFrame';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SectionError } from '@/components/ui/SectionError';
import { ToggleButtonGroup, ToggleOption } from '@/components/ui/ToggleButtonGroup';
import { useTeamsArray } from '@/hooks/teams';
import { useTeamSearchText } from '@/hooks/teams/useTeamSearchText';
import { useLastSeasonByTeam, useLastSeasonCorrections } from '@/hooks/teams/useTeamSeasonResults';
import { useIsMobile } from '@/hooks/useMobile';
import useScrollRestoration from '@/hooks/useScrollRestoration';
import { DisplayMode, useTeamsPreferences, ViewMode } from '@/hooks/useTeamsPreferences';
import { cn } from '@/lib/utils';
import { hasCurrentResults } from '@/utils/teamDetailsUtils/lastSeason';

import FindTeam from './FindTeam';
import { LastSeasonContext, type LastSeasonLookup } from './shared/useLastSeasonRecord';
import TeamContainer from './TeamsContainer';
import TeamsHeader from './TeamsHeader';

interface CompactDropdownProps {
  label: string;
  valueLabel: string;
  /** An item with no onSelect is shown but off (disabled). */
  items: { label: string; onSelect?: () => void }[];
}

// Inline "Label: value" menu used by the mobile controls
const CompactDropdown: React.FC<CompactDropdownProps> = ({ label, valueLabel, items }) => (
  <DropdownMenu>
    <DropdownMenuTrigger className="flex min-h-11 items-center gap-0.5 text-muted-foreground hover:text-foreground">
      {label}: <span className="text-foreground font-medium">{valueLabel}</span>
      <ChevronDown className="size-3" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start">
      {items.map((item) => (
        <DropdownMenuItem key={item.label} onClick={item.onSelect} disabled={!item.onSelect}>
          {item.label}
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
);

const TeamsPageContainer: React.FC = () => {
  const isMobile = useIsMobile();

  // Preserve scroll position when navigating back from team details
  useScrollRestoration('/teams');

  // Manage display preferences with localStorage persistence
  const { displayMode, setDisplayMode, viewMode, setViewMode, sortMode, setSortMode } =
    useTeamsPreferences({
      defaultDisplayMode: isMobile ? 'grouped' : 'all',
      defaultViewMode: 'grid',
      defaultSortMode: 'rank',
    });

  const [searchText, setSearchText] = useTeamSearchText();
  const searchField = useRef<HTMLInputElement>(null);
  const clearSearch = () => {
    setSearchText('');
    searchField.current?.focus();
  };
  // A wide screen has Search in the header. A link that holds a query shows the field there
  // too, and it stays after the text is gone.
  const [hasSearched, setHasSearched] = useState(false);
  if (searchText && !hasSearched) setHasSearched(true);

  // The listed teams (Hidden left out), from the same cached read the cards use.
  const { teams } = useTeamsArray();
  // A team with no result this season (every team, off-season) shows its last
  // season instead of 0-0. One read for the whole league, only when needed.
  const waiting = useMemo(() => teams.filter((team) => !hasCurrentResults(team)), [teams]);
  const needsLastSeason = waiting.length > 0;
  // No listed team has a result this season (the off-season): there is no
  // Power Score to sort by, so the cards go A-Z. The saved choice is kept and
  // applies again once the season has results.
  const noResultsYet = needsLastSeason && waiting.length === teams.length;
  const effectiveSortMode = noResultsYet ? 'alpha' : sortMode;
  const lastSeasons = useLastSeasonByTeam(needsLastSeason);
  const corrections = useLastSeasonCorrections(lastSeasons.data, waiting);
  const lastSeasonLookup: LastSeasonLookup = useMemo(
    () => ({
      byTeam: lastSeasons.data,
      corrections,
      failed: lastSeasons.isError && !lastSeasons.data,
    }),
    [lastSeasons.data, lastSeasons.isError, corrections]
  );

  const viewModeOptions: ToggleOption<ViewMode>[] = useMemo(
    () => [
      { value: 'grid', label: 'Grid' },
      { value: 'list', label: 'List' },
    ],
    []
  );

  const displayModeOptions: ToggleOption<DisplayMode>[] = useMemo(
    () => [
      { value: 'all', label: 'All Teams' },
      { value: 'grouped', label: 'By Division' },
    ],
    []
  );

  return (
    <div className={cn(PAGE_FRAME, 'space-y-3 sm:space-y-6')}>
      <TeamsHeader title="Teams">
        {/* Mobile: Compact inline controls */}
        <div className="flex sm:hidden flex-wrap items-center gap-x-1 text-sm w-full">
          <CompactDropdown
            label="Sort"
            valueLabel={effectiveSortMode === 'rank' ? 'Power Score' : 'A-Z'}
            items={[
              noResultsYet
                ? { label: 'Power Score (in season)' }
                : { label: 'Power Score', onSelect: () => setSortMode('rank') },
              { label: 'A-Z', onSelect: () => setSortMode('alpha') },
            ]}
          />
          <span className="text-muted-foreground mx-1">·</span>
          <CompactDropdown
            label="View"
            valueLabel={displayMode === 'grouped' ? 'By Division' : 'All'}
            items={[
              { label: 'By Division', onSelect: () => setDisplayMode('grouped') },
              { label: 'All Teams', onSelect: () => setDisplayMode('all') },
            ]}
          />
          <span className="text-muted-foreground mx-1">·</span>
          <CompactDropdown
            label="Style"
            valueLabel={viewMode === 'grid' ? 'Grid' : 'List'}
            items={[
              { label: 'Grid', onSelect: () => setViewMode('grid') },
              { label: 'List', onSelect: () => setViewMode('list') },
            ]}
          />
        </div>

        {/* Desktop: Toggle buttons */}
        <div className="hidden sm:flex flex-wrap gap-3">
          <ToggleButtonGroup
            options={viewModeOptions}
            value={viewMode}
            onChange={(value) => setViewMode(value)}
            variant="segmented"
          />
          <ToggleButtonGroup
            options={displayModeOptions}
            value={displayMode}
            onChange={(value) => setDisplayMode(value)}
            variant="segmented"
          />
        </div>
      </TeamsHeader>

      {(isMobile || hasSearched) && (
        <FindTeam
          text={searchText}
          onChange={setSearchText}
          onClear={clearSearch}
          fieldRef={searchField}
        />
      )}

      {noResultsYet && (
        <p className="text-sm text-muted-foreground">
          No results this season yet · each card shows the team&apos;s last season
          {/* On a phone the Sort control right above says it. A wide screen has none. */}
          {!searchText && <span className="hidden sm:inline"> · A-Z</span>}
        </p>
      )}

      {needsLastSeason && lastSeasonLookup.failed && (
        <SectionError
          title="Last-season records"
          error={lastSeasons.error}
          onRetry={() => lastSeasons.refetch()}
        />
      )}

      <LastSeasonContext.Provider value={lastSeasonLookup}>
        <TeamContainer
          displayMode={displayMode}
          viewMode={viewMode}
          sortMode={effectiveSortMode}
          search={{ text: searchText.trim(), onClear: clearSearch }}
        />
      </LastSeasonContext.Provider>
    </div>
  );
};

export default TeamsPageContainer;
