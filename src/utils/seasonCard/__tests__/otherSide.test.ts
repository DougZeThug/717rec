import { describe, expect, it } from 'vitest';

import type { CardMatch, SeasonCardSource } from '@/types/seasonCard';

import { buildSeasonCard } from '../buildSeasonCard';
import { findOtherSide, matchesToAsk } from '../otherSide';
import {
  BRACKET,
  build,
  CHAMPION,
  inBracket,
  late,
  match,
  option,
  source,
  TEAMS,
} from './cardFixture';

/** "us" lost to t1 and t2 on one night, and beat both in the playoffs for the title. */
const answer = () => {
  const swept = [match('L 0-2 t2', 15), match('L 0-2 t1', 15, late(15))];
  const run = [
    inBracket('W 2-0 t2', 'winners 1'),
    inBracket('W 2-0 t1', 'winners 2'),
    inBracket('W 2-1 t1', 'finals 1'),
  ];
  return { swept, champions: source([...swept, ...run], BRACKET, CHAMPION) };
};
/** The same match from the side of t1, whose first win it was. */
const firstWinOf = ({ id }: CardMatch, rest: Partial<SeasonCardSource> = {}) =>
  source(
    [
      ...[1, 2, 3].map((night) => match('L 0-2 t3', night)),
      match('W 2-0 us', 15, { id, ...late(15) }),
    ],
    { champions: { us: 'Recreational' }, ...rest }
  );
const FALL = { teamId: 'us', seasonId: 'fall' };
const read = (rows: SeasonCardSource) => buildSeasonCard(rows, 't1', TEAMS);

describe('one match in two stories', () => {
  it('asks the teams that the title answered, and links to the first win only', () => {
    const { swept, champions } = answer();
    const card = build(champions);
    const story = option(card, 'title-answer-ours');
    const asked = matchesToAsk(card, story);
    expect(asked.map(({ id }) => id)).toEqual(swept.map(({ id }) => id));
    expect(findOtherSide(story, FALL, asked[1], read(firstWinOf(swept[1])))).toEqual({
      night: 'Oct 15',
      label: 'The first win of Hole Enchilada Dogs',
      cue: 'Read their story',
      to: `/teams/t1?card=fall&moment=first-win-ours&event=${swept[1].id}`,
    });
    // A win over another match, another season, or no card at all.
    expect(findOtherSide(story, FALL, asked[0], read(firstWinOf(swept[1])))).toBeNull();
    expect(
      findOtherSide(story, { ...FALL, seasonId: 'summer' }, asked[1], read(firstWinOf(swept[1])))
    ).toBeNull();
    expect(findOtherSide(story, FALL, asked[1], null)).toBeNull();
    // The match was moved to another team, and this card is from before that.
    const moved = { ...FALL, teamId: 't2' };
    expect(findOtherSide(story, moved, asked[1], read(firstWinOf(swept[1])))).toBeNull();
    expect(findOtherSide(story, FALL, asked[1], { kind: 'none' })).toBeNull();
  });

  it('links the first win back to the champions, with no date when none is stored', () => {
    const { swept, champions } = answer();
    const first = read(firstWinOf(swept[1]));
    if (first.kind !== 'card') throw new Error(first.kind);
    const story = option(first.card, 'first-win-ours');
    const [asked] = matchesToAsk(first.card, story);
    const champion = { kind: 'card' as const, card: build(champions) };
    const link = findOtherSide(story, { ...FALL, teamId: 't1' }, asked, champion);
    expect(link).toMatchObject({
      night: 'Oct 15',
      label: 'How Corn Kitties answered',
      cue: 'Read the champions’ story',
    });
    const undated = { ...asked, date: null };
    expect(findOtherSide(story, { ...FALL, teamId: 't1' }, undated, champion)).toEqual({
      ...link,
      night: null,
    });
  });

  it('asks nobody for a story with one side, or for more teams than two', () => {
    const { champions } = answer();
    const card = build(champions);
    expect(matchesToAsk(card, option(card, 'title'))).toEqual([]);
    expect(matchesToAsk(card, option(card, 'record'))).toEqual([]);
    const story = option(card, 'title-answer');
    const all = card.matches.map(({ id }) => id);
    expect(matchesToAsk(card, { ...story, answeredIds: all })).toEqual([]);
  });
});
