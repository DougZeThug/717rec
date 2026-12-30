import { describe, expect, it } from 'vitest';

import type { CardMatch } from '@/types/seasonCard';
import { splitSentences } from '@/utils/sentences';

import { cardMessage, headlineAlone, presentCard } from '../presentCard';
import {
  BRACKET,
  build,
  CHAMPION,
  inBracket,
  late,
  lead,
  match,
  option,
  source,
  TEAMS,
} from './cardFixture';

/**
 * The card prints its headline over the results that explain it. The team page and the
 * pasted text have no results, so there the headline names the night, the teams or the
 * part of the season itself.
 */

/** What is pasted for the card's first story, without the link. */
const pasted = (card: ReturnType<typeof build>, key = card.lead) =>
  cardMessage(presentCard(card, option(card, key))).split('\n');

describe('a headline with no results beside it', () => {
  it('gives a night its date, and says the date once', () => {
    const night = [match('W 2-0 t2', 29), match('W 2-1 t3', 29, late(29))];
    const card = build(source([match('L 0-2 t1', 1), ...night]));
    expect(lead(card).headline).toBe('Two matches, two wins.');
    expect(headlineAlone(lead(card))).toBe('Oct 29. Two matches, two wins.');
    expect(pasted(card)).toEqual([
      'Corn Kitties · Fall 2026',
      'Oct 29. Two matches, two wins. Against Sha-Bags and Double Trouble.',
    ]);
  });

  it('names no night while a match without a date can belong to it', () => {
    const night = [match('W 2-0 t2', 29), match('W 2-1 t3', 29, late(29))];
    const card = build(source([...night, match('W 2-0 t4', 1, { date: null })]));
    expect(card.options.map(headlineAlone).join(' ')).not.toMatch(/Oct/);
  });

  it('says that a Game 3 record is about the regular season, one time', () => {
    const card = build(source([match('W 2-1 t1', 1), match('W 2-1 t2', 8), match('W 2-1 t3', 15)]));
    expect(option(card, 'game-3').headline).toBe('3–0 when it went to Game 3.');
    expect(pasted(card, 'game-3')[1]).toBe('3–0 in regular-season matches that went to Game 3.');
  });

  it('says that a run in the middle is of the regular season', () => {
    const five = Array.from({ length: 5 }, (_, i) => match(`W 2-0 t${(i % 4) + 1}`, 5 + i));
    const inside = build(source([match('L 0-2 t2', 1), ...five, match('L 0-2 t2', 20)]));
    expect(pasted(inside, 'streak')[1]).toBe(
      'Five regular-season wins in a row. From October 5 to October 9.'
    );
    // The other two say it already.
    const atStart = build(source([...five, match('L 0-2 t2', 20)]));
    expect(headlineAlone(option(atStart, 'streak'))).toBe('5–0 to start the season.');
  });

  it.each([
    [1, 'One game short in five of six losses.'],
    [0, 'One game short in all five losses.'],
  ])('counts close losses beside all of them (%i other)', (others, words) => {
    const close = Array.from({ length: 5 }, (_, i) => match(`L 1-2 t${(i % 4) + 1}`, 5 + i));
    const other = Array.from({ length: others }, () => match('L 0-2 t3', 2));
    const card = build(source([...other, ...close]));
    expect(pasted(card, 'close-losses')[1]).toBe(`${words} Each of the five went to Game 3.`);
  });
});

describe('the answer with no results beside it', () => {
  const answer = (): CardMatch[] => [
    match('W 2-0 t3', 1),
    match('L 0-2 t2', 15),
    match('L 0-2 t1', 15, late(15)),
    inBracket('W 2-0 t2', 'winners 1'),
    inBracket('W 2-0 t1', 'winners 2'),
    inBracket('W 2-1 t1', 'finals 1'),
  ];
  const card = (teams = TEAMS, droppedOut: string[] = []) =>
    build(source(answer(), { ...BRACKET, droppedOut }, CHAMPION), teams);

  it('names both teams, in the voice that the team chose', () => {
    expect(pasted(card(), 'title-answer-ours')[1]).toBe(
      'Sha-Bags and Hole Enchilada Dogs swept us. We beat both for the title.'
    );
    expect(pasted(card(), 'title-answer')[1]).toBe(
      'Swept by Sha-Bags and Hole Enchilada Dogs. Beat both for the title.'
    );
    // The card keeps the short one: the names stand under it.
    expect(option(card(), 'title-answer-ours').headline).toBe(
      'They both swept us. We beat both for the title.'
    );
  });

  it('writes a name as the team does, also a long one or one with a small first letter', () => {
    const names: Record<string, string> = {
      t1: 'The Extraordinarily Long-Winded Throwers of Lancaster County',
      t2: 'baggers. & co',
    };
    const renamed = TEAMS.map((team) => ({ ...team, name: names[team.id] ?? team.name }));
    expect(pasted(card(renamed), 'title-answer-ours')[1]).toBe(
      `baggers. & co and ${names.t1} swept us. We beat both for the title.`
    );
  });

  it('tells nothing about a team that may not be named', () => {
    const hidden = card(TEAMS, ['t1']);
    expect(hidden.options.map(({ key }) => key)).not.toContain('title-answer-ours');
    expect(hidden.options.map(headlineAlone).join(' ')).not.toMatch(/Dogs|swept/);
  });
});

describe('every headline that leaves its card', () => {
  it('ends as a sentence and says none of its sentences twice', () => {
    const seasons = [
      [match('W 2-0 t2', 29), match('W 2-1 t3', 29, late(29)), match('L 0-2 t1', 1)],
      [match('W 2-1 t1', 1), match('W 2-1 t2', 8), match('W 2-1 t3', 15)],
      [1, 2, 3].map((day) => match('L 0-2 t1', day)).concat(match('W 2-0 t2', 9)),
    ];
    for (const matches of seasons) {
      const card = build(source(matches));
      for (const { key } of card.options) {
        const line = pasted(card, key)[1];
        const sentences = splitSentences(line);
        expect(line).toMatch(/[.?!]$/);
        expect(new Set(sentences).size).toBe(sentences.length);
      }
    }
  });
});
