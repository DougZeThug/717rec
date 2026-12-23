import { describe, expect, it } from 'vitest';

import { isPlayedPlayoffMatch } from '../isPlayedPlayoffMatch';

describe('isPlayedPlayoffMatch', () => {
  it.each([
    ['both teams', 'a', 'b', true],
    ['a bye in slot 2', 'a', null, false],
    ['a bye in slot 1', null, 'b', false],
    ['no teams', null, null, false],
  ])('%s', (_label, team1_id, team2_id, played) => {
    expect(isPlayedPlayoffMatch({ team1_id, team2_id })).toBe(played);
  });
});
