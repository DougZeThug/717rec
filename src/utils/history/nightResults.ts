import { formatDatelineTime } from '@/utils/dateline';
import { readMatchResult } from '@/utils/matchResult';

/** One stored match of a past league night. */
export interface NightMatch {
  id: string;
  date: string | null;
  team1_id: string | null;
  team2_id: string | null;
  winner_id: string | null;
  team1_game_wins: number | null;
  team2_game_wins: number | null;
}

/** "Offdogs beat Cuzzo's Clinic 2–1", the winner first. */
export interface NightLine {
  id: string;
  first: string;
  verb: 'beat' | 'tied' | 'played';
  second: string;
  /** "2–1", or "FINAL" when the games are not stored or do not agree with the result. */
  score: string;
}

/** The results of one start time, "6:30". */
export interface NightSlot {
  time: string;
  lines: NightLine[];
}

/**
 * A night's results by start time. `teamNames` holds the teams the season page
 * shows: a match keeps its line when one side is hidden, without that side's
 * name, and has no line when both are.
 */
export const readNightResults = (
  matches: readonly NightMatch[],
  teamNames: ReadonlyMap<string, string>
): NightSlot[] => {
  const slots = new Map<string, NightLine[]>();
  for (const match of matches) {
    const names = [match.team1_id, match.team2_id].map((id) => teamNames.get(id ?? ''));
    if (!names[0] && !names[1]) continue;

    const result = readMatchResult({
      iscompleted: true,
      team1Id: match.team1_id,
      team2Id: match.team2_id,
      winnerId: match.winner_id,
      team1_game_wins: match.team1_game_wins,
      team2_game_wins: match.team2_game_wins,
    });
    const games = result?.games ? [result.games.team1, result.games.team2] : null;
    if (result?.winnerSide === 'team2') {
      names.reverse();
      games?.reverse();
    }
    const unwon = result?.isTie ? 'tied' : 'played';

    const time = (match.date && formatDatelineTime(match.date)) || '';
    const lines = slots.get(time) ?? [];
    lines.push({
      id: match.id,
      first: names[0] ?? 'Another team',
      verb: result?.winnerSide ? 'beat' : unwon,
      second: names[1] ?? 'another team',
      score: games?.join('–') ?? 'FINAL',
    });
    slots.set(time, lines);
  }
  return [...slots].map(([time, lines]) => ({ time, lines }));
};
