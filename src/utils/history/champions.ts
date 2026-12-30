/**
 * Who won a finished season, in words. Pure functions shared by the offseason
 * edition (Insights) and the Home section above League History, so the two
 * always name the same champions in the same order.
 */
import { isHiddenDivisionName } from '@/utils/divisions/realDivisionOverrides';
import {
  getHistoryDivisionDisplayName,
  getHistoryDivisionOrder,
} from '@/utils/historyDivisionUtils';

import type { RecordSeason } from './recordBook';

/** One team's row in a finished season. */
export interface SeasonTeamRow {
  teamId: string;
  teamName: string;
  logoUrl: string | null;
  /** As stored: "Competitive", "Intermediate High", "Hidden" or nothing. */
  divisionName: string | null;
  champion: boolean;
}

export type SeasonChampion<Row extends SeasonTeamRow = SeasonTeamRow> = Row & {
  /** The division as History prints it. Null for Hidden or no division. */
  division: string | null;
  /** The same team won the same division the season before. */
  kept: boolean;
};

/** Only these are the same division from one season to the next; a split one is not. */
const KEEPABLE = /^(competitive|intermediate|recreational)$/i;

/** Over: not active, its playoffs are closed, and it has started. */
export const isFinishedSeason = (
  season: Pick<RecordSeason, 'isActive' | 'playoffsActive' | 'startDate'>,
  todayKey: string
): boolean =>
  !season.isActive &&
  !season.playoffsActive &&
  season.startDate !== null &&
  season.startDate.slice(0, 10) <= todayKey;

export const divisionLabel = (name: string | null): string | null =>
  !name?.trim() || isHiddenDivisionName(name) ? null : getHistoryDivisionDisplayName(name.trim());

/** A title that the results deny. Two of one season can have the same label. */
export interface TitleUnderReview {
  /** Tells two lines apart. The team is not named. */
  teamId: string;
  /** "Competitive result under review" */
  label: string;
}

/** What a list says where a title was, while the results and the record disagree. */
export const titleUnderReview = (
  teamId: string,
  divisionName: string | null
): TitleUnderReview => ({
  teamId,
  label: `${divisionLabel(divisionName) ?? 'Division'} result under review`,
});

export const isCompetitive = (name: string | null): boolean =>
  name?.trim().toLowerCase() === 'competitive';

/** The season's one Competitive champion. Null when there is none, or more than one. */
export const competitiveChampion = <Row extends { champion: boolean; divisionName: string | null }>(
  rows: readonly Row[]
): Row | null => {
  const winners = rows.filter((row) => row.champion && isCompetitive(row.divisionName));
  return winners.length === 1 ? winners[0] : null;
};

/** The top division first; a champion with no division label goes last. */
const orderOf = (champion: SeasonChampion): number => {
  if (isCompetitive(champion.divisionName)) return 0;
  return champion.division ? getHistoryDivisionOrder(champion.division) : 1000;
};

/** The champions of one season, the top division first. `previous` is the season before it. */
export const pickChampions = <Row extends SeasonTeamRow>(
  rows: readonly Row[],
  previous: readonly Pick<Row, 'teamId' | 'divisionName' | 'champion'>[]
): SeasonChampion<Row>[] =>
  rows
    .filter((row) => row.champion)
    .map((row) => {
      const division = divisionLabel(row.divisionName);
      const kept =
        division !== null &&
        KEEPABLE.test(division) &&
        previous.some(
          (old) =>
            old.champion &&
            old.teamId === row.teamId &&
            divisionLabel(old.divisionName)?.toLowerCase() === division.toLowerCase()
        );
      return { ...row, division, kept };
    })
    .sort((a, b) => orderOf(a) - orderOf(b) || a.teamName.localeCompare(b.teamName));

export const championsHeadline = (
  seasonName: string,
  champions: readonly SeasonChampion[]
): string => {
  const top = competitiveChampion(champions);
  if (!top) return `${seasonName} champions`;
  return top.kept ? `${top.teamName} did it again.` : `${top.teamName} took the top title.`;
};
