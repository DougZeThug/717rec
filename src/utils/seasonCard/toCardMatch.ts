import type { CardMatch } from '@/types/seasonCard';

interface Sides {
  id: string;
  team1_id: string | null;
  team2_id: string | null;
  winner_id: string | null;
}

/**
 * The games, or null when they are not stored or do not agree with the result:
 * a corrected winner can stand beside the old count ("won 1–2"). The same rule
 * as src/utils/matchResult.ts.
 */
const readGames = (
  result: CardMatch['result'],
  [us, them]: [number | null, number | null]
): CardMatch['games'] => {
  if (us === null || them === null || us + them === 0) return null;
  const agrees = { W: us > them, L: us < them, T: us === them }[result];
  return agrees ? [us, them] : null;
};

/** A result from the team's side. A bye has no opponent and is no match. */
export const toCardMatch = (
  teamId: string,
  row: Sides,
  games: [number | null, number | null],
  rest: Pick<CardMatch, 'seasonId' | 'date' | 'playoff'>
): CardMatch => {
  const isTeam1 = row.team1_id === teamId;
  const lost = row.winner_id === null ? 'T' : 'L';
  const result = row.winner_id === teamId ? 'W' : lost;
  return {
    id: row.id,
    opponentId: isTeam1 ? row.team2_id : row.team1_id,
    result,
    games: readGames(result, isTeam1 ? games : [games[1], games[0]]),
    ...rest,
  };
};

/**
 * The viewer prints participant.position. A missing or ambiguous assignment
 * in this bracket must never be guessed from the standings or row order.
 */
export const uniqueSeeds = (
  entries: readonly { team_id: string | null; position: number | null }[]
): Record<string, number> => {
  const seeds: Record<string, number> = {};
  for (const row of entries) {
    const { team_id: team, position } = row;
    if (!team || !position || !Number.isSafeInteger(position) || position < 1) continue;
    const ambiguous = entries.some(
      (other) => other !== row && (other.team_id === team || other.position === position)
    );
    if (!ambiguous) seeds[team] = position;
  }
  return seeds;
};
