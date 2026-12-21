import { Trophy } from 'lucide-react';
import React, { useMemo } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { SectionError } from '@/components/ui/SectionError';
import { Skeleton } from '@/components/ui/skeleton';
import { useChampionFlags } from '@/hooks/playoffs/useChampionFlags';
import { useDivisions } from '@/hooks/useDivisions';
import { useSeasons } from '@/hooks/useSeasons';
import type { PlayoffBracket } from '@/types/playoffTypes';
import { historySeasonHref } from '@/utils/historyLinks';

import BracketRow from './BracketRow';
import { groupArchive } from './groupArchive';

interface PlayoffArchiveProps {
  /** Every season's brackets (the list read with no season chosen). */
  brackets: PlayoffBracket[];
  /** The season(s) being played now: only their unfinished brackets can be live. */
  inPlaySeasonIds: readonly string[];
  isLoading: boolean;
  onViewBracket: (id: string) => void;
}

/**
 * The Playoffs page with no season chosen (the off-season): every bracket,
 * grouped by season, newest first, one row per bracket. A row opens its
 * bracket through the same path as a division card, so Back returns here.
 * The champion shows only when the stored facts agree (groupArchive.ts); if
 * the check cannot be read, the rows still work without it and a notice says
 * the champions could not be checked. A finished season whose bracket cannot
 * name its champion says "Bracket record incomplete" and links to that season
 * in History, where the season's own results are kept.
 */
const PlayoffArchive: React.FC<PlayoffArchiveProps> = ({
  brackets,
  inPlaySeasonIds,
  isLoading,
  onViewBracket,
}) => {
  const seasons = useSeasons();
  const flags = useChampionFlags();
  const championFlags = flags.data;
  // The page's own division read (same query): `isLoading` already waits for it.
  const { divisions } = useDivisions();

  const groups = useMemo(
    () => groupArchive(brackets, seasons.data ?? [], { inPlaySeasonIds, championFlags, divisions }),
    [brackets, seasons.data, inPlaySeasonIds, championFlags, divisions]
  );

  if (isLoading || seasons.isLoading) {
    return (
      <div className="space-y-4">
        {['archive-skel-1', 'archive-skel-2'].map((key) => (
          <Skeleton key={key} className="h-40 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  // Without the season list every bracket would read "Season not recorded".
  if (!seasons.data) {
    return (
      <SectionError
        title="Seasons"
        error={seasons.error}
        onRetry={() => {
          seasons.refetch().catch(() => undefined);
        }}
      />
    );
  }

  if (groups.length === 0) {
    return (
      <EmptyState
        icon={Trophy}
        title="No playoff brackets yet"
        description="Playoff brackets will appear here once they're created. Check back during playoff season!"
      />
    );
  }

  return (
    <div className="space-y-8">
      {/* Only when nothing was read: the rows then name no champion, and say why. */}
      {flags.isError && !championFlags && (
        <SectionError
          title="Champions"
          headline="The champions didn’t load."
          message="The brackets below still open. Check your connection and try again."
          error={flags.error}
          onRetry={() => {
            flags.refetch().catch(() => undefined);
          }}
        />
      )}
      {groups.map((group) => (
        <section key={group.seasonId ?? 'unknown'}>
          <h2 className="paper-label pb-1 text-sm font-semibold uppercase tracking-wider text-foreground">
            {group.seasonName}
          </h2>
          <ul>
            {group.rows.map((row) => (
              <li key={row.bracketId} className="paper-rule border-b last:border-b-0">
                <BracketRow
                  label={row.label}
                  detail={row.detail}
                  status={row.status}
                  champion={row.champion}
                  recordIncomplete={row.recordIncomplete}
                  historyHref={group.seasonId ? historySeasonHref(group.seasonId) : undefined}
                  onOpen={() => onViewBracket(row.bracketId)}
                  className="px-2"
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};

export default PlayoffArchive;
