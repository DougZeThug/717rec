import { describe, expect, it } from 'vitest';

import { findTeamSeasonBracketHref, linkedBracketTeam, playoffBracketHref } from '../bracketLinks';

describe('playoffBracketHref', () => {
  it('opens the Playoffs page on that season with that bracket', () => {
    expect(playoffBracketHref('s-1', 'b-1', 'team & one')).toBe(
      '/playoffs?season=s-1&bracket=b-1&team=team%20%26%20one'
    );
    expect(playoffBracketHref('s-1', 'b-1')).toBe('/playoffs?season=s-1&bracket=b-1');
  });
});

describe('findTeamSeasonBracketHref', () => {
  const brackets = [
    { bracketId: 'b-2025', seasonId: 's-2025', drawable: false },
    { bracketId: 'b-2026', seasonId: 's-2026', drawable: true },
    { bracketId: 'b-a', seasonId: 's-two', drawable: true },
    { bracketId: 'b-b', seasonId: 's-two', drawable: true },
  ];

  it('links the one bracket the team played in that season', () => {
    expect(findTeamSeasonBracketHref(brackets, 's-2026')).toBe(
      '/playoffs?season=s-2026&bracket=b-2026'
    );
  });

  it('gives no link to a legacy bracket (it cannot be drawn)', () => {
    expect(findTeamSeasonBracketHref(brackets, 's-2025')).toBeNull();
  });

  it('gives no link when the team played in two brackets that season', () => {
    expect(findTeamSeasonBracketHref(brackets, 's-two')).toBeNull();
  });

  it('gives no link with no season, no bracket list, or no bracket that season', () => {
    expect(findTeamSeasonBracketHref(brackets, null)).toBeNull();
    expect(findTeamSeasonBracketHref(undefined, 's-2026')).toBeNull();
    expect(findTeamSeasonBracketHref(brackets, 's-none')).toBeNull();
  });
});

it('reads the team only while its bracket is open', () => {
  const params = new URLSearchParams('bracket=b1&team=t2');
  expect(linkedBracketTeam(params, 'b1')).toBe('t2');
  expect(linkedBracketTeam(params, 'b2')).toBeUndefined();
  expect(linkedBracketTeam(params, null)).toBeUndefined();
  params.delete('team');
  expect(linkedBracketTeam(params, 'b1')).toBeUndefined();
});
