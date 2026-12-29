import { describe, expect, it } from 'vitest';

import { type PathBracket, type PathMatch, readTeamPath } from '../teamPath';

const ME = 'me';
let nextId = 0;

/** 'winners 1 | me 2-0 b'. No score is not played, and '-' for a team is an empty place. */
const match = (text: string, extra: Partial<PathMatch> = {}): PathMatch => {
  const [place, sides] = text.split(' | ');
  const [matchType, round] = place.split(' ');
  const [one, score, two] = sides.split(' ');
  const [first, second] = score === 'v' ? [null, null] : score.split('-').map(Number);
  const idOf = (name: string) => (name === '-' ? null : name);
  nextId += 1;
  return {
    id: `m${nextId}`,
    matchType,
    round: Number(round),
    position: 1,
    team1Id: idOf(one),
    team2Id: idOf(two),
    team1Name: one === '-' ? undefined : `Team ${one}`,
    team2Name: two === '-' ? undefined : `Team ${two}`,
    team1Score: first,
    team2Score: second,
    winnerId: first === null || second === null ? null : idOf(first > second ? one : two),
    ...extra,
  };
};

const pathOf = (matches: PathMatch[], bracket: Partial<PathBracket> = {}) =>
  readTeamPath({ format: 'Double Elimination', state: 'completed', matches, ...bracket }, ME);
const tell = (path: ReturnType<typeof pathOf>) =>
  path?.steps.map(({ round, opponent, isWon, score }) =>
    `${round}: ${{ true: 'won', false: 'lost', null: 'to play' }[String(isWon)]} ${opponent?.name ?? 'nobody yet'} ${score ?? ''}`.trim()
  );

describe('readTeamPath', () => {
  it('follows a team through the losers side to the second final, in the order it played', () => {
    const path = pathOf([
      match('finals 2 | a 0-2 me'),
      match('finals 1 | a 1-2 me'),
      match('losers 2 | me 2-0 b'),
      match('winners 1 | me v -', { winnerId: ME }),
      match('winners 3 | a 2-0 c'),
      match('winners 2 | me 0-2 a'),
    ]);
    expect(path?.teamName).toBe('Team me');
    expect(tell(path)).toEqual([
      'Winners Semi-Final: lost Team a 0–2',
      'Losers Final: won Team b 2–0',
      'Grand Final: won Team a 2–1',
      'Grand Final - Round 2: won Team a 2–0',
    ]);
  });

  it('keeps the stored winner and hides games that say otherwise', () => {
    // A corrected winner can stand beside the old count, or beside 0–0.
    expect(
      tell(
        pathOf([
          match('winners 1 | me 1-2 a', { winnerId: ME }),
          match('winners 2 | b 1-2 me', { winnerId: 'b' }),
          match('losers 1 | me 0-0 c', { winnerId: ME }),
          match('losers 2 | me 0-2 d'),
        ])
      )?.map((line) => line.split(': ')[1])
    ).toEqual(['won Team a', 'lost Team b', 'won Team c', 'lost Team d 0–2']);
  });

  it('leaves out a second final that was not needed', () => {
    expect(
      tell(pathOf([match('finals 1 | me 2-1 a'), match('finals 2 | me v a')], { champion: ME }))
    ).toEqual(['Grand Final: won Team a 2–1']);
  });

  it('tells two finals apart that an old bracket keeps in one round', () => {
    expect(
      tell(
        pathOf([
          match('finals 1 | a 0-2 me', { position: 2 }),
          match('finals 1 | a 1-2 me', { position: 1 }),
        ])
      )
    ).toEqual(['Grand Final: won Team a 2–1', 'Grand Final - Round 2: won Team a 2–0']);
  });

  it('asks for the second final of such a bracket only when the losers side wins the first', () => {
    const open = (first: string) =>
      tell(
        pathOf([match(first, { position: 1 }), match('finals 1 | a v me', { position: 2 })], {
          state: 'in_progress',
        })
      );
    expect(open('finals 1 | a 2-1 me')).toEqual(['Grand Final: lost Team a 1–2']);
    expect(open('finals 1 | a 1-2 me')).toEqual([
      'Grand Final: won Team a 2–1',
      'Grand Final - Round 2: to play Team a',
    ]);
  });

  it('shows a match to play while the bracket is open', () => {
    expect(
      tell(
        pathOf([match('winners 1 | me 2-0 a'), match('winners 2 | me v -')], {
          state: 'in_progress',
        })
      )
    ).toEqual(['Winners Semi-Final: won Team a 2–0', 'Winners Final: to play nobody yet']);
  });

  it('keeps a match with a team that has no row any more', () => {
    const lost = match('winners 1 | me 1-2 -', { winnerId: null });
    expect(tell(pathOf([lost]))).toEqual(['Winners Final: lost Unknown team 1–2']);
  });

  it('names the third-place match of a single elimination bracket', () => {
    expect(
      tell(
        pathOf(
          [
            match('winners 1 | me 0-2 a'),
            match('winners 2 | a 2-0 b'),
            match('losers 1 | me 2-1 c'),
          ],
          { format: 'Single Elimination' }
        )
      )
    ).toEqual(['Round 1: lost Team a 0–2', 'Third-place match: won Team c 2–1']);
  });

  it('says nothing about a team that is not in the bracket, or without one', () => {
    expect(pathOf([match('winners 1 | a 2-0 b')])).toBeNull();
    expect(readTeamPath(null, ME)).toBeNull();
    expect(readTeamPath({ format: '', state: '', matches: [] }, null)).toBeNull();
  });
});
