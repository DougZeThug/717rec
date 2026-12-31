import { describe, expect, it } from 'vitest';

import {
  isResultInReview,
  type PathBracket,
  type PathMatch,
  readChampionPath,
  readTeamPath,
} from '../teamPath';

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

describe('readChampionPath', () => {
  const championOf = (matches: PathMatch[], bracket: Partial<PathBracket> = {}) =>
    readChampionPath({
      format: 'Double Elimination',
      state: 'completed',
      champion: ME,
      matches,
      ...bracket,
    });
  /** Unbeaten up to the grand final, after a bye. */
  const toTheFinal = () => [
    match('winners 1 | me v -', { winnerId: ME }),
    match('winners 2 | me 2-0 b'),
    match('winners 3 | a 0-2 me'),
  ];

  it('gives the path of the champion, its byes and the final that nobody needed left out', () => {
    const path = championOf([
      ...toTheFinal(),
      match('finals 1 | me 2-1 a'),
      match('finals 2 | me v a'),
    ]);
    expect(path).toMatchObject({ teamId: ME, teamName: 'Team me' });
    expect(tell(path)).toEqual([
      'Winners Semi-Final: won Team b 2–0',
      'Winners Final: won Team a 2–0',
      'Grand Final: won Team a 2–1',
    ]);
  });

  it('takes the second final as the last word when it was needed', () => {
    const matches = (second: string) => [
      match('winners 1 | me 2-0 a'),
      match('finals 1 | me 1-2 a'),
      match(second),
    ];
    expect(tell(championOf(matches('finals 2 | me 2-0 a')))?.at(-1)).toBe(
      'Grand Final - Round 2: won Team a 2–0'
    );
    // Needed, and not played or not stored yet.
    expect(championOf(matches('finals 2 | me v a'))).toBeNull();
    expect(championOf(matches('finals 2 | me v a'), { champion: 'a' })).toBeNull();
  });

  it('names nobody when the stored champion lost the last final', () => {
    const corrected = [...toTheFinal(), match('finals 1 | me 1-2 a')];
    expect(championOf(corrected)).toBeNull();
    expect(
      championOf([...toTheFinal(), match('finals 1 | me 2-1 a')], { champion: 'a' })
    ).toBeNull();
  });

  it('names nobody for a second final that the first one made needless', () => {
    // The first final was corrected after the second: "a" lost twice.
    expect(
      championOf(
        [match('winners 1 | me 2-0 a'), match('finals 1 | me 2-1 a'), match('finals 2 | me 0-2 a')],
        { champion: 'a' }
      )
    ).toBeNull();
  });

  it.each([
    ['no stored result', 'finals 1 | me v a', {}],
    ['a level score and no winner', 'finals 1 | me 1-1 a', { winnerId: null }],
    ['games but no stored winner', 'finals 1 | me 2-1 a', { winnerId: null }],
    ['nobody on the other side', 'finals 1 | me v -', { winnerId: ME }],
  ])('names nobody when the final has %s', (_, final, extra) => {
    expect(championOf([...toTheFinal(), match(final, extra)])).toBeNull();
  });

  it('names nobody for a double elimination bracket without a final', () => {
    expect(championOf(toTheFinal())).toBeNull();
  });

  it.each([
    ['no games', 'finals 1 | me v a'],
    ['0–0', 'finals 1 | me 0-0 a'],
  ])('keeps a final won by forfeit, with %s, and prints no score', (_, final) => {
    const path = championOf([...toTheFinal(), match(final, { winnerId: ME })]);
    expect(path?.steps.at(-1)).toMatchObject({
      opponent: { name: 'Team a' },
      isWon: true,
      score: null,
    });
  });

  it('reads the final of a single elimination bracket, not the match for third place', () => {
    const single = { format: 'Single Elimination' };
    const matches = [
      match('winners 1 | me 2-0 b'),
      match('winners 1 | a 2-0 c', { position: 2 }),
      match('winners 2 | me 2-1 a'),
      match('losers 1 | b 2-0 c'),
    ];
    expect(tell(championOf(matches, single))?.at(-1)).toBe('Final Round: won Team a 2–1');
    expect(championOf(matches, { ...single, champion: 'b' })).toBeNull();
  });

  it('takes no semi-final for the final that a single elimination bracket does not hold', () => {
    const single = { format: 'Single Elimination' };
    const semis = [match('winners 1 | a 2-0 b'), match('winners 1 | me 2-0 c', { position: 2 })];
    expect(championOf(semis, single)).toBeNull();
    // A draw of two teams is its final.
    expect(tell(championOf([match('winners 1 | me 2-0 c')], single))).toHaveLength(1);
  });

  it('names nobody without a stored champion, or before the bracket is over', () => {
    const matches = [...toTheFinal(), match('finals 1 | me 2-1 a')];
    expect(championOf(matches, { champion: null })).toBeNull();
    expect(championOf(matches, { state: 'in_progress' })).toBeNull();
    expect(championOf([], {})).toBeNull();
    expect(readChampionPath(null)).toBeNull();
  });

  it('names nobody when the champion has no name any more', () => {
    const nameless = [match('finals 1 | me 2-1 a', { team1Name: undefined })];
    expect(championOf(nameless)).toBeNull();
  });
});

describe('isResultInReview', () => {
  const inReview = (matches: PathMatch[], bracket: Partial<PathBracket> = {}) =>
    isResultInReview({
      format: 'Double Elimination',
      state: 'completed',
      champion: ME,
      matches,
      ...bracket,
    });
  const semi = match('winners 1 | me 2-0 a');

  it('is false for a champion that won the last final, and before the end', () => {
    expect(inReview([semi, match('finals 1 | me 2-1 a')])).toBe(false);
    expect(inReview([semi], { state: 'in_progress', champion: null })).toBe(false);
    expect(isResultInReview(null)).toBe(false);
  });

  it('is true when the matches deny the stored champion, or none is stored', () => {
    expect(inReview([semi, match('finals 1 | me 1-2 a'), match('finals 2 | me 0-2 a')])).toBe(true);
    expect(inReview([semi, match('finals 1 | me 2-1 a')], { champion: 'a' })).toBe(true);
    expect(inReview([semi, match('finals 1 | me 2-1 a')], { champion: null })).toBe(true);
  });

  it('is true while the second final that was needed has no result', () => {
    expect(inReview([semi, match('finals 1 | me 1-2 a'), match('finals 2 | me v a')])).toBe(true);
  });

  it('keeps the stored champion of an old draw without a result for its final', () => {
    expect(inReview([semi])).toBe(false);
    expect(inReview([semi, match('finals 1 | - v -'), match('finals 2 | - v -')])).toBe(false);
  });

  it('reads a single elimination from the losses of the champion', () => {
    const single = { format: 'Single Elimination' };
    const semis = [semi, match('winners 1 | b 2-0 c', { position: 2 })];
    expect(inReview(semis, single)).toBe(false);
    expect(inReview([...semis, match('winners 2 | me 0-2 b')], single)).toBe(true);
  });
});
