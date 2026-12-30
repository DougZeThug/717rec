import { describe, expect, it } from 'vitest';

import { pictureLines } from '../pictureLines';
import type { ResultRow } from '../presentCard';

/** 'W 2-0' of match n. `key` rows are the ones the story turns on. */
const rows = (results: string[], extra: Record<number, Partial<ResultRow>> = {}): ResultRow[] =>
  results.map((text, index) => {
    const [result, score] = text.split(' ');
    return {
      id: `m${index}`,
      opponentName: `Team ${index}`,
      opponentLogoUrl: null,
      isNamed: true,
      round: null,
      seed: null,
      verb: result === 'W' ? 'Won' : 'Lost',
      prize: null,
      isDecider: false,
      isKey: false,
      score: score.replace('-', '–'),
      spoken: '',
      href: null,
      ...extra[index],
    };
  });
const show = (list: ResultRow[]) =>
  pictureLines(list).map((line) => ('summary' in line ? line.summary : line.id));

describe('pictureLines', () => {
  it('draws up to five results as they are', () => {
    expect(show(rows(['W 2-0', 'L 0-2', 'W 2-0', 'W 2-0', 'L 1-2']))).toEqual([
      'm0',
      'm1',
      'm2',
      'm3',
      'm4',
    ]);
  });

  it('keeps a loss, its rematch and the final, and adds up what stands between', () => {
    const run = rows(['W 2-1', 'L 0-2', 'W 2-1', 'W 2-0', 'W 2-0', 'L 1-2'], {
      1: { isKey: true },
      4: { isKey: true },
    });
    expect(show(run)).toEqual(['m0', 'm1', '2 more wins: Team 2 2–1 and Team 3 2–0', 'm4', 'm5']);
  });

  it('keeps both finals of a reset before anything else', () => {
    const run = rows(['W 2-1', 'L 0-2', 'W 2-1', 'W 2-0', 'W 2-0', 'W 2-0', 'L 1-2'], {
      1: { isKey: true },
      4: { isKey: true },
      5: { prize: 'to force a reset' },
    });
    expect(show(run)).toEqual([
      'm0',
      'm1',
      '3 more wins: Team 2 2–1, Team 3 2–0 and Team 4 2–0',
      'm5',
      'm6',
    ]);
  });

  it('shows the first results of a run with no turn in it', () => {
    expect(show(rows(Array.from({ length: 7 }, () => 'W 2-1')))).toEqual([
      'm0',
      'm1',
      'm2',
      '3 more wins: Team 3 2–1, Team 4 2–1 and Team 5 2–1',
      'm6',
    ]);
  });

  it('names no team when the names would not fit, and never loses a result', () => {
    const long = Object.fromEntries(
      [3, 4, 5, 6, 7].map((index) => [index, { opponentName: 'Happy Valley Hole Hunters' }])
    );
    const run = rows(
      ['W 2-1', 'W 2-0', 'W 2-0', 'W 2-0', 'L 1-2', 'W 2-1', 'W 2-0', 'W 2-0', 'L 0-2'],
      long
    );
    expect(show(run)[3]).toBe('5 more: won 2–0, lost 1–2, won 2–1, won 2–0 and won 2–0');
  });

  it('is never more than five lines, in the order of play, with every result told', () => {
    for (let count = 1; count <= 12; count += 1) {
      for (let key = 0; key < count; key += 1) {
        const list = rows(
          Array.from({ length: count }, (_, index) => (index % 3 ? 'W 2-0' : 'L 1-2')),
          { [key]: { isKey: true } }
        );
        const lines = pictureLines(list);
        expect(lines.length).toBeLessThanOrEqual(5);
        expect(lines.at(-1)).toBe(list.at(-1));
        expect(lines).toContain(list[key]);
        const told = lines.flatMap((line) => ('summary' in line ? line.rows : [line]));
        expect(told).toEqual(list);
      }
    }
  });
});
