import { describe, expect, it } from 'vitest';

import { readPlayoffRun, type RunBracket, type RunMatch } from '../playoffRun';

const ME = 'me';

const match = (
  matchType: string,
  round: number,
  team1Id: string | null,
  team2Id: string | null,
  winnerId: string | null = null
): RunMatch => ({
  matchType,
  round,
  team1Id,
  team2Id,
  winnerId,
  team1Name: team1Id ? `Team ${team1Id}` : undefined,
  team2Name: team2Id ? `Team ${team2Id}` : undefined,
});

/** Eight teams: three winners rounds, four losers rounds, a final and its reset. */
const EMPTY = [
  ...[1, 2, 3].map((round) => match('winners', round, null, null)),
  ...[1, 2, 3, 4].map((round) => match('losers', round, null, null)),
  match('finals', 1, null, null),
  match('finals', 2, null, null),
];

const isSamePlace = (a: RunMatch, b: RunMatch) =>
  a.matchType === b.matchType && a.round === b.round;

const runOf = (played: RunMatch[], bracket: Partial<RunBracket> = {}) =>
  readPlayoffRun(
    {
      format: 'Double Elimination',
      state: 'in_progress',
      matches: [...EMPTY.filter((empty) => !played.some((m) => isSamePlace(m, empty))), ...played],
      ...bracket,
    },
    ME
  );

describe('readPlayoffRun', () => {
  it('names the assigned opponent and the round, from either side of the match', () => {
    const expected = {
      kind: 'assigned',
      round: 'Winners Round 1',
      opponent: { id: 'b', name: 'Team b', logoUrl: null },
      hadBye: false,
    };
    expect(runOf([match('winners', 1, ME, 'b')])).toEqual(expected);
    expect(runOf([match('winners', 1, 'b', ME)])).toEqual(expected);
  });

  it('waits when the other slot is not filled', () => {
    expect(runOf([match('winners', 1, ME, 'b', ME), match('winners', 2, ME, null)])).toEqual({
      kind: 'waiting',
      round: 'Winners Semi-Final',
      hadBye: false,
    });
  });

  it('says a bye apart from a win', () => {
    const bye = match('winners', 1, ME, null, ME);
    expect(runOf([bye, match('winners', 2, ME, null)])).toMatchObject({
      kind: 'waiting',
      hadBye: true,
    });
    expect(runOf([bye, match('winners', 2, 'c', ME)])).toMatchObject({
      kind: 'assigned',
      hadBye: true,
    });
  });

  it('goes on in the losers side after one loss', () => {
    const lost = match('winners', 2, ME, 'b', 'b');
    expect(runOf([lost, match('losers', 1, ME, 'c')])).toMatchObject({
      kind: 'assigned',
      round: 'Losers Round 1',
    });
  });

  it('does not end a run on a first loss whose next slot is not stored', () => {
    expect(runOf([match('winners', 1, ME, 'b', 'b')])).toEqual({ kind: 'unknown' });
  });

  it('ends a run on a losers side loss, and on a final loss', () => {
    const first = match('winners', 1, ME, 'b', 'b');
    expect(runOf([first, match('losers', 1, ME, 'c', 'c')])).toEqual({ kind: 'eliminated' });
    expect(runOf([first, match('finals', 1, 'c', ME, 'c')])).toEqual({ kind: 'eliminated' });
  });

  it('plays the second final when the first one forced it', () => {
    expect(runOf([match('finals', 1, ME, 'b', 'b'), match('finals', 2, ME, 'b')])).toMatchObject({
      kind: 'assigned',
      round: 'Grand Final - Round 2',
    });
  });

  it('leaves out a second final that is not needed, for both finalists', () => {
    // The winners side (first slot) won, and the library still filled the reset.
    const played = [match('finals', 1, 'b', ME, 'b'), match('finals', 2, 'b', ME)];
    expect(runOf(played)).toEqual({ kind: 'eliminated' });
    expect(runOf(played, { state: 'completed', champion: 'b' })).toEqual({ kind: 'eliminated' });
    const won = [match('finals', 1, ME, 'b', ME), match('finals', 2, ME, 'b')];
    expect(runOf(won)).toEqual({ kind: 'unknown' });
  });

  it('calls a team champion only when the finished bracket says so', () => {
    const won = [match('finals', 1, ME, 'b', ME)];
    expect(runOf(won)).toEqual({ kind: 'unknown' });
    expect(runOf(won, { champion: ME })).toEqual({ kind: 'unknown' });
    expect(runOf(won, { champion: ME, state: 'completed' })).toEqual({ kind: 'champion' });
  });

  it('ends a single elimination run on the first loss, and names third place', () => {
    const single = { format: 'Single Elimination' };
    const rounds = [match('winners', 1, null, null), match('winners', 2, null, null)];
    const lost = match('winners', 1, ME, 'b', 'b');
    expect(runOf([], { ...single, matches: [...rounds, lost] })).toEqual({ kind: 'eliminated' });
    expect(
      runOf([], { ...single, matches: [...rounds, lost, match('losers', 1, ME, 'c')] })
    ).toMatchObject({ kind: 'assigned', round: 'Third-place match' });
    expect(
      runOf([], { ...single, matches: [...rounds, match('winners', 2, ME, 'c')] })
    ).toMatchObject({ round: 'Final Round' });
  });

  it('knows nothing about a team that is not in the bracket', () => {
    expect(runOf([match('winners', 1, 'a', 'b')])).toEqual({ kind: 'unknown' });
  });
});
