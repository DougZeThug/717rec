import { useMemo } from 'react';

import type { Match } from '@/types';
import { type NightOutlook, nightOutlook } from '@/utils/schedule/nightOutlook';
import { openingNight, type SlotNights } from '@/utils/schedule/openingNight';

import { useSeasonPhase } from './useSeasonPhase';

interface ScheduleSeasonInput {
  /** The active season's matches; undefined until they have loaded. */
  matches: Match[] | undefined;
  matchesLoading: boolean;
  /** Nights that have matches. */
  matchDates: Set<string>;
  slotNights: SlotNights;
  /** Every night the page knows about: matches or posted timeslots. */
  nights: string[];
  /** Today in league time, 'yyyy-MM-dd'. */
  today: string;
}

/**
 * The break between two seasons. `ends` is the first day of the next season. Null outside a
 * break, while the reads load, and when the season could not be read: nothing is announced then.
 */
const readBreak = (ends: string | null, nights: string[], today: string) => {
  const isPosted = nights.some((night) => night > today || night === ends);
  return {
    /** The first day of the next season, until its timeslots or a night before it are posted. */
    opener: isPosted ? null : ends,
    /** The night a plain visit opens on, in a break only. A posted night comes first. */
    breakNight: ends && (nights.find((night) => night >= today) ?? ends),
    /** The last known night, today included. In a break or not. */
    lastNight: nights.filter((night) => night <= today).at(-1) ?? null,
  };
};

/** Where the league is, and what that means for the nights on the Schedule. */
export const useScheduleSeason = ({
  matches,
  matchesLoading,
  matchDates,
  slotNights,
  nights,
  today,
}: ScheduleSeasonInput) => {
  // One small extra read (shared with Home, kept ten minutes), two when no
  // season runs: where the league is, and where the season starts, so the
  // band's arrows do not walk into the season before.
  const { phase, activeStart, nextStart, isLoading: seasonLoading } = useSeasonPhase();

  const firstMatchNight = useMemo(() => [...matchDates].sort()[0] ?? null, [matchDates]);
  // Every match row is of the active season, so its first night says where that
  // season is when the season read is slow or failed. With neither, the next
  // season's first day: its opening night can have timeslots before an admin
  // makes the season active.
  const seasonStart = activeStart ?? firstMatchNight ?? nextStart;

  const hasNoMatches = matches?.length === 0;
  // An empty match list also waits for what explains it: the season, and
  // between seasons the posted nights. In a season there are matches, so a
  // league night never waits for those.
  const waitsForSeason =
    hasNoMatches && (seasonLoading || (phase === 'between' && slotNights === 'loading'));

  const nightsUnsure = !matches || !Array.isArray(slotNights);
  const nothingAhead = hasNoMatches && !nights.some((night) => night > today);
  const isBetween = hasNoMatches && phase === 'between';
  const { opener, breakNight, lastNight } = readBreak(isBetween ? nextStart : null, nights, today);
  const isLoading = matchesLoading || waitsForSeason;

  return {
    phase,
    activeStart,
    nextStart,
    /** The matches are loading, or there are none and what explains it is loading. */
    isLoading,
    /** The matches or the posted nights are not known, so `nights` can miss some. */
    nightsUnsure,
    /** Every night of the league is in `nights`. In the playoffs the nights to come are in the bracket, not here. */
    knowsAllNights: !nightsUnsure && (phase === 'season' || phase === 'between'),
    /** No matches, and no known night after today. */
    nothingAhead,
    opener,
    lastNight,
    /**
     * The night a visit with no date opens on, from what has loaded so far. Between seasons
     * it is the first night of the next season, when that is known. Null while it cannot tell.
     */
    opensOn: isLoading ? null : (breakNight ?? openingNight(matches, slotNights)),
    /** What it means when a night has no match row. */
    outlookFor: (nightKey: string): NightOutlook =>
      nightOutlook(nightKey, phase, seasonStart, today),
  };
};
