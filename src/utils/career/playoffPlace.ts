import { isPlayedPlayoffMatch } from './isPlayedPlayoffMatch';
import type { PlayoffMatchData } from './types';

/** What a finished season says for a team that played in the playoffs but has no stored place. */
export const PLACE_UNDER_REVIEW = 'Place under review';

export interface PlayoffRecord {
  wins: number;
  losses: number;
}

type PlayoffResult = Pick<
  PlayoffMatchData,
  'winner_id' | 'loser_id' | 'team1_id' | 'team2_id' | 'bracket_id'
>;

/**
 * A team's playoff wins and losses in each season, from the matches it played.
 * A bye is no match. This is the proof that a team was in the playoffs, so it
 * does not depend on the stored place, which can be empty.
 */
export const playoffRecordBySeason = (
  teamId: string,
  matches: readonly PlayoffResult[] | null,
  bracketSeasonMap: Record<string, string>
): Map<string, PlayoffRecord> => {
  const records = new Map<string, PlayoffRecord>();
  for (const match of matches ?? []) {
    const seasonId = match.bracket_id ? bracketSeasonMap[match.bracket_id] : undefined;
    const won = match.winner_id === teamId;
    if (!seasonId || !isPlayedPlayoffMatch(match) || (!won && match.loser_id !== teamId)) continue;
    const record = records.get(seasonId) ?? { wins: 0, losses: 0 };
    if (won) record.wins += 1;
    else record.losses += 1;
    records.set(seasonId, record);
  }
  return records;
};

/** "#4", or "T5" when another team of the division has the same place. */
export const formatPlayoffPlace = (rank: number, isTied: boolean): string =>
  `${isTied ? 'T' : '#'}${rank}`;

/** The places that two or more of these rows share. Give it the rows of ONE division and season. */
export const findTiedPlaces = (
  rows: readonly { playoff_rank: number | null }[]
): ReadonlySet<number> => {
  const seen = new Set<number>();
  const tied = new Set<number>();
  for (const { playoff_rank: rank } of rows) {
    if (rank === null) continue;
    if (seen.has(rank)) tied.add(rank);
    seen.add(rank);
  }
  return tied;
};
