import { describe, expect, it } from 'vitest';

import type { CardMatch, SeasonCardSource } from '@/types/seasonCard';

import { presentCard } from '../presentCard';
import { BRACKET, build, inBracket, lead, match, source, TEAMS } from './cardFixture';

/** What the disclosure under the strip holds, and what the strip marks. */
const proofOf = (matches: CardMatch[], rest: Partial<SeasonCardSource> = {}, teams = TEAMS) => {
  const card = build(source(matches, rest), teams);
  const story = lead(card);
  const { proof, strip } = presentCard(card, story);
  if (!proof) throw new Error(`no proof for ${story.key}`);
  return { ...proof, story, strip };
};
const wins = (count: number, from = 1) =>
  Array.from({ length: count }, (_, index) => match(`W 2-0 t${(index % 4) + 1}`, from + index));

describe('the matches behind a story of many matches', () => {
  it('lists the wins of a run in order, each with its date, score and own link', () => {
    const matches = [match('L 0-2 t2', 1), ...wins(5, 5), match('L 0-2 t2', 20)];
    const { label, parts, story, strip } = proofOf(matches);
    expect(label).toBe('See the five wins');
    expect(parts).toHaveLength(1);
    expect(parts[0].title).toBeNull();
    expect(parts[0].rows.map(({ round, score }) => [round, score])).toEqual([
      ['October 5', '2–0'],
      ['October 6', '2–0'],
      ['October 7', '2–0'],
      ['October 8', '2–0'],
      ['October 9', '2–0'],
    ]);
    expect(parts[0].rows[0].spoken).toBe('October 5: Corn Kitties beat Hole Enchilada Dogs 2–0.');
    expect(parts[0].rows[0].href).toContain(matches[1].id);
    // One set of matches for the words, the marks and the list.
    const ids = parts[0].rows.map(({ id }) => id);
    expect(ids).toEqual(story.matchIds);
    expect(ids).toEqual(strip?.marked);
  });

  it('lists the close losses, those of the playoffs under their round', () => {
    const matches = [
      match('W 2-0 t1', 1),
      match('L 0-2 t3', 2),
      ...[5, 6, 7, 8].map((night) => match('L 1-2 t2', night)),
      inBracket('L 1-2 t4', 'winners 1'),
    ];
    matches[2].date = null;
    const { label, parts } = proofOf(matches, BRACKET);
    expect(label).toBe('See the five close losses');
    // The match with no stored date shows none, and is not left out.
    expect(parts[0].rows.map(({ round }) => round).sort()).toEqual(
      [null, 'October 6', 'October 7', 'October 8', 'Winners Round 1'].sort()
    );
  });

  it('keeps the start, the rest of the season and the playoffs of a recovery apart', () => {
    const matches = [
      ...[1, 2, 3, 4].map((night) => match('L 0-2 t2', night)),
      match('W 2-1 t3', 8),
      match('L 0-2 t3', 9),
      ...wins(3, 10).map((entry) => ({ ...entry, opponentId: 't4' })),
      inBracket('W 2-0 t3', 'winners 1'),
      inBracket('L 0-2 t1', 'winners 2'),
      inBracket('W 2-0 t3', 'losers 1'),
    ];
    const { label, parts, story } = proofOf(matches, BRACKET);
    expect(story.text).toBe(
      'The first win came in match five. From there Corn Kitties went 6–2, playoffs included.'
    );
    expect(label).toBe('See the 0–4 start and the 6–2 after it');
    expect(parts.map(({ title, rows }) => [title, rows.length])).toEqual([
      ['The start: 0–4', 4],
      ['The rest of the regular season: 4–1', 5],
      ['Playoffs: 2–1', 3],
    ]);
    expect(parts.flatMap(({ rows }) => rows.map(({ id }) => id))).toEqual(
      matches.map(({ id }) => id)
    );
  });

  it('calls a tie after the bad start no first win', () => {
    const matches = [
      ...[1, 2, 3, 4].map((night) => match('L 0-2 t2', night)),
      match('T 1-1 t3', 8),
      ...wins(4, 10).map((entry, index) => ({ ...entry, opponentId: index % 2 ? 't3' : 't4' })),
    ];
    const { story } = proofOf(matches);
    expect(story).toMatchObject({
      key: 'turnaround',
      text: 'After the first four matches, Corn Kitties went 4–0.',
    });
    expect(story.mark).toBeUndefined();
  });

  it('gives nothing away about a team that dropped out', () => {
    const teams = TEAMS.map((team) =>
      team.id === 't1'
        ? { ...team, name: 'Secret Team', logoUrl: 'https://x.test/secret.png' }
        : team
    );
    const { parts } = proofOf(wins(5), { droppedOut: ['t1'] }, teams);
    const hidden = parts[0].rows.filter(({ isNamed }) => !isNamed);
    expect(hidden).toHaveLength(2);
    for (const row of hidden) {
      expect(row).toMatchObject({ opponentLogoUrl: null, href: null });
      expect(row.spoken).toContain('beat another team 2–0.');
    }
    expect(JSON.stringify(parts)).not.toMatch(/Secret|secret|"t1"/u);
  });

  it('offers nothing for one match, a plain record or rows that do not add up', () => {
    const firstWin = build(
      source([...[1, 2, 3].map((n) => match('L 0-2 t2', n)), match('W 2-0 t1', 8)])
    );
    const thin = build(source(wins(5), {}, { matchLosses: 9 }));
    for (const card of [firstWin, thin]) {
      for (const entry of card.options) expect(presentCard(card, entry).proof).toBeNull();
    }
  });
});
