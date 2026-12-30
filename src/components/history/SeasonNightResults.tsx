import React, { useMemo } from 'react';
import { Link } from 'react-router';

import { SectionError } from '@/components/ui/SectionError';
import { Skeleton } from '@/components/ui/skeleton';
import { useSeasonNight } from '@/hooks/history/useSeasonNight';
import { useTeamsQuery } from '@/hooks/teams';
import { cn } from '@/lib/utils';
import { formatSpokenDay } from '@/utils/dateline';
import { type NightSlot, readNightResults } from '@/utils/history/nightResults';

import type { SeasonData } from './useSeasonAccordionViewModel';

interface SeasonNightResultsProps {
  seasonId: string;
  /** The league night the address names, 'yyyy-MM-dd'. */
  nightKey: string;
  /** The teams this page shows for the season. Undefined while they load. */
  teams: readonly SeasonData[] | undefined;
}

const ROW = 'flex items-baseline justify-between gap-3 py-1.5 text-sm';

const SlotResults: React.FC<{ slot: NightSlot }> = ({ slot: { time, lines } }) => (
  <div className="mb-3 break-inside-avoid">
    {time && <h5 className="paper-mono text-xs text-muted-foreground">{time}</h5>}
    <ul className="divide-y divide-border border-y border-border">
      {lines.map(({ id, first, verb, second, score, href }) => {
        const line = (
          <>
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <strong className="font-semibold">{first}</strong> {verb} {second}
            </span>{' '}
            <span className="paper-mono shrink-0 font-bold tabular-nums">{score}</span>
          </>
        );
        return (
          <li key={id} className={href ? undefined : ROW}>
            {href ? (
              <Link
                to={href}
                // The line is the link, 44px tall, and the underlined score shows it.
                className={cn(
                  ROW,
                  'min-h-11 items-center hover:bg-muted/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  '[&>:last-child]:underline [&>:last-child]:underline-offset-4'
                )}
              >
                {line}
              </Link>
            ) : (
              line
            )}
          </li>
        );
      })}
    </ul>
  </div>
);

/**
 * The results of the one league night a link named, e.g. the Schedule's on a
 * night of a past season. It stands right under the season's name, where that
 * link lands, and can be closed to reach the rest of the season.
 */
const SeasonNightResults: React.FC<SeasonNightResultsProps> = ({ seasonId, nightKey, teams }) => {
  const { data, error, refetch, isRefetching } = useSeasonNight(seasonId, nightKey);
  // The teams Compare can show. Without them the results stand here with no links.
  const { data: listed } = useTeamsQuery();
  const slots = useMemo(
    () =>
      data && teams
        ? readNightResults(
            data,
            new Map(teams.map((team) => [team.team_id, team.team_name])),
            new Set(listed?.map(({ id }) => id))
          )
        : undefined,
    [data, teams, listed]
  );
  const count = slots?.reduce((sum, { lines }) => sum + lines.length, 0) ?? 0;

  const results = () => {
    if (error && !data) {
      return (
        <SectionError
          title="The results of this night"
          error={error}
          onRetry={() => refetch()}
          retrying={isRefetching}
        />
      );
    }
    if (!slots) {
      return (
        <div aria-busy="true" className="pb-3">
          <Skeleton className="h-40 w-full" />
        </div>
      );
    }
    if (count === 0) {
      return (
        <p className="pb-2 text-sm text-muted-foreground">
          No regular-season results are stored for this night. A playoff night is in the playoff
          brackets.
        </p>
      );
    }
    return (
      <div className="gap-x-8 md:columns-2">
        {slots.map((slot) => (
          <SlotResults key={slot.time} slot={slot} />
        ))}
      </div>
    );
  };

  return (
    <details open className="border-b border-border px-3 md:px-6">
      <summary className="min-h-11 cursor-pointer py-2.5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
        <h4 className="paper-division-name inline text-base font-semibold text-foreground md:text-lg">
          {formatSpokenDay(nightKey)}
        </h4>
        {count > 0 && (
          <span className="ml-2 text-sm text-muted-foreground">
            {count} {count === 1 ? 'result' : 'results'}
          </span>
        )}
      </summary>
      {results()}
    </details>
  );
};

export default SeasonNightResults;
