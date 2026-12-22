import { describe, expect, it } from 'vitest';

import { nightOutlook } from '../nightOutlook';

const TODAY = '2026-12-17';
const BEFORE = '2026-12-10';
const AFTER = '2026-12-24';

describe('nightOutlook', () => {
  it.each([
    // A season runs.
    [BEFORE, 'season', '2026-12-01', 'slotsOnly'],
    [TODAY, 'season', '2026-12-01', 'toCome'],
    [AFTER, 'season', '2026-12-01', 'toCome'],
    // A night of the season before this one.
    [BEFORE, 'season', TODAY, 'notHere'],
    // The playoffs are on: past nights are archived, the others are in the bracket.
    [BEFORE, 'playoffs', null, 'notHere'],
    [TODAY, 'playoffs', null, 'bracket'],
    [AFTER, 'playoffs', null, 'bracket'],
    // The next season is made active while the playoffs still run.
    [TODAY, 'playoffs', AFTER, 'bracket'],
    [AFTER, 'playoffs', AFTER, 'toCome'],
    // Between seasons. Tonight, the playoffs were finalized.
    [BEFORE, 'between', null, 'notHere'],
    [TODAY, 'between', null, 'notHere'],
    [AFTER, 'between', null, 'toCome'],
    [AFTER, 'between', AFTER, 'toCome'],
    // The season read failed.
    [BEFORE, 'unknown', null, 'unknown'],
    [AFTER, 'unknown', null, 'unknown'],
    [AFTER, 'unknown', AFTER, 'toCome'],
  ] as const)('%s in %s with a season from %s is %s', (night, phase, activeStart, expected) => {
    expect(nightOutlook(night, phase, activeStart, TODAY)).toBe(expected);
  });
});
