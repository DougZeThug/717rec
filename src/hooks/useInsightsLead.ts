import { useMemo } from 'react';

import { useRecordBookSource } from '@/hooks/history/useRecordBookSource';
import { usePublishedRecapEdition } from '@/hooks/useRecapEditions';
import { deriveWeekNumber, getWeekWindow } from '@/services/weeklyRecap/weekWindow';
import { isDecided, type RecordBookSource, type RecordSeason } from '@/utils/history/recordBook';
import { type LatestPlay, pickStakesSplit, type StakesSplit } from '@/utils/history/stakesSplit';
import { leagueNightKey, leagueTodayKey } from '@/utils/leagueNight';

interface InsightsLead {
  split: StakesSplit | null;
  totalMatches: number | null;
  /** True during the first try only: a failed read must not hold the page. */
  isLoading: boolean;
}

/** The Record Book has completed results for both sides, including unrated teams.
 * Count a tie once, even when its row is in both tables during archiving. */
const countMatches = (
  { regularMatches, playoffMatches, brackets }: RecordBookSource,
  seasonId: string
) => {
  const regular = new Set<string>();
  for (const { id, seasonId: season, team1Id, team2Id } of regularMatches) {
    if (season === seasonId && team1Id && team2Id && team1Id !== team2Id) regular.add(id);
  }
  const mine = new Set(brackets.filter((row) => row.seasonId === seasonId).map(({ id }) => id));
  return (
    regular.size +
    playoffMatches.filter((match) => mine.has(match.bracketId ?? '') && isDecided(match)).length
  );
};

/**
 * The newest finished part of this season: its open bracket once that has a
 * result (a bye is not one), else the league week of the newest night before
 * today. Tonight does not count until it is over.
 */
const findLatestPlay = (
  { regularMatches, playoffMatches, brackets }: RecordBookSource,
  { id: seasonId, startDate, playoffsActive }: RecordSeason,
  today: string
): LatestPlay | null => {
  const mine = new Set(brackets.filter((row) => row.seasonId === seasonId).map(({ id }) => id));
  if (
    playoffsActive &&
    playoffMatches.some((match) => isDecided(match) && mine.has(match.bracketId ?? ''))
  ) {
    return { kind: 'playoffs', seasonId };
  }
  if (!startDate) return null;
  const last = regularMatches
    .filter((match) => match.seasonId === seasonId && (leagueNightKey(match.date) ?? today) < today)
    .reduce((newest, { date }) => (date && date > newest ? date : newest), '');
  if (!last) return null;
  const week = deriveWeekNumber(startDate, new Date(last));
  return { kind: 'week', seasonId, week, ...getWeekWindow(startDate, week), today };
};

/**
 * The lead story of Insights while a season runs. Two reads, both shared with
 * other pages: the Record Book's and the published recap's. With either one
 * missing the page still works; with no Record Book it has no lead.
 */
export const useInsightsLead = (activeTeamIds: string[]): InsightsLead => {
  const book = useRecordBookSource(true);
  const recap = usePublishedRecapEdition();
  const today = leagueTodayKey();

  const { split, totalMatches } = useMemo(() => {
    if (!book.data) return { split: null, totalMatches: null };
    const active = book.data.seasons.find((season) => season.isActive || season.playoffsActive);
    // Last season's headline says nothing about this one.
    const isCurrent = active !== undefined && recap.data?.facts.seasonId === active.id;
    const headline = isCurrent ? recap.data?.version.headline : null;
    const latest = active ? findLatestPlay(book.data, active, today) : null;
    return {
      split: pickStakesSplit(book.data, new Set(activeTeamIds), headline, latest),
      totalMatches: active ? countMatches(book.data, active.id) : null,
    };
  }, [book.data, recap.data, activeTeamIds, today]);

  return {
    split,
    totalMatches,
    // errorUpdateCount too: a read that failed starts again from zero failures
    // when the reader comes back to the tab, and must not take the page away.
    isLoading: [book, recap].some(
      (read) => read.isLoading && read.failureCount === 0 && read.errorUpdateCount === 0
    ),
  };
};
