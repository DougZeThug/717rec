import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError, ValidationError } from '@/types/errors';

const mockFrom = vi.fn();
const calls: Array<[string, unknown[]]> = [];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => mockFrom(table) },
}));

import { fetchTeamPlayoffBrackets } from '../TeamPlayoffBracketsService';

const TEAM_ID = '11111111-1111-4111-8111-111111111111';

const serve = (result: { data: unknown; error: unknown }) =>
  mockFrom.mockImplementation(() => ({
    select: (...args: unknown[]) => {
      calls.push(['select', args]);
      return {
        or: (...orArgs: unknown[]) => {
          calls.push(['or', orArgs]);
          return Promise.resolve(result);
        },
      };
    },
  }));

const row = (bracket_id: string | null, season_id: string | null, flag: boolean | null) => ({
  bracket_id,
  brackets: season_id ? { season_id, uses_brackets_manager: flag } : null,
});

describe('fetchTeamPlayoffBrackets', () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it("reads the team's playoff matches once, with their bracket, and no other columns", async () => {
    serve({ data: [], error: null });

    await fetchTeamPlayoffBrackets(TEAM_ID);

    expect(mockFrom).toHaveBeenCalledWith('playoff_matches');
    expect(calls).toEqual([
      [
        'select',
        ['bracket_id, brackets!playoff_matches_bracket_id_fkey(season_id, uses_brackets_manager)'],
      ],
      ['or', [`team1_id.eq.${TEAM_ID},team2_id.eq.${TEAM_ID}`]],
    ]);
  });

  it('lists each bracket once, with its season and whether it can be drawn', async () => {
    serve({
      data: [
        row('b-new', 's-2026', true),
        row('b-new', 's-2026', true),
        row('b-legacy', 's-2025', false),
        row('b-unflagged', 's-2024', null),
        row(null, 's-2026', true),
        row('b-no-season', null, true),
      ],
      error: null,
    });

    expect(await fetchTeamPlayoffBrackets(TEAM_ID)).toEqual([
      { bracketId: 'b-new', seasonId: 's-2026', drawable: true },
      { bracketId: 'b-legacy', seasonId: 's-2025', drawable: false },
      // Strictly false only, like the Playoffs page: no flag is drawn.
      { bracketId: 'b-unflagged', seasonId: 's-2024', drawable: true },
    ]);
  });

  it('reads a null list as no brackets', async () => {
    serve({ data: null, error: null });

    expect(await fetchTeamPlayoffBrackets(TEAM_ID)).toEqual([]);
  });

  it('throws on a failed read instead of answering "no brackets"', async () => {
    serve({ data: null, error: { message: 'boom', code: '42P01', details: null, hint: null } });

    await expect(fetchTeamPlayoffBrackets(TEAM_ID)).rejects.toThrow(DatabaseError);
  });

  it('refuses a team id that is not a uuid before it builds a filter', async () => {
    await expect(fetchTeamPlayoffBrackets('x,team1_id.neq.y')).rejects.toThrow(ValidationError);
    expect(mockFrom).not.toHaveBeenCalled();
  });
});
