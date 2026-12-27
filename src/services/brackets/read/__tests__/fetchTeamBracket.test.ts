import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError } from '@/types/errors';

type Answer = { data: unknown; error: unknown };
const answers = vi.hoisted(() => ({ byTable: new Map<string, unknown>() }));
const calls = vi.hoisted(() => vi.fn());

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: (...args: unknown[]) => {
          calls(table, ...args);
          return query;
        },
        in: (...args: unknown[]) => {
          calls(table, ...args);
          return query;
        },
        order: () => query,
        then: (resolve: (answer: unknown) => void) => resolve(answers.byTable.get(table)),
      };
      return query;
    },
  },
}));

import { fetchTeamBracket } from '../BracketParticipantService';

const answer = (table: string, value: Partial<Answer>) =>
  answers.byTable.set(table, { data: null, error: null, ...value });
const failure = { message: 'down', code: '57014', details: null, hint: null };

describe('fetchTeamBracket', () => {
  beforeEach(() => {
    answers.byTable.clear();
    answer('brackets', {
      data: [
        { id: 'new', state: 'completed' },
        { id: 'open', state: 'in_progress' },
        { id: 'other', state: 'in_progress' },
      ],
    });
    answer('participant', { data: [{ tournament_id: 'new' }] });
  });

  it('finds the bracket of the team in that season', async () => {
    expect(await fetchTeamBracket('team-1', 'season-9')).toEqual({
      hasBrackets: true,
      bracketId: 'new',
    });
    expect(calls).toHaveBeenCalledWith('brackets', 'season_id', 'season-9');
    expect(calls).toHaveBeenCalledWith('participant', 'team_id', 'team-1');
    expect(calls).toHaveBeenCalledWith('participant', 'tournament_id', ['new', 'open', 'other']);
  });

  it('takes the unfinished one of two', async () => {
    answer('participant', { data: [{ tournament_id: 'new' }, { tournament_id: 'open' }] });
    expect((await fetchTeamBracket('team-1', 'season-9')).bracketId).toBe('open');
  });

  it('tells "no bracket yet" from "not in a bracket"', async () => {
    answer('participant', { data: [] });
    expect(await fetchTeamBracket('team-1', 'season-9')).toEqual({
      hasBrackets: true,
      bracketId: null,
    });
    answer('brackets', { data: [] });
    expect(await fetchTeamBracket('team-1', 'season-9')).toEqual({
      hasBrackets: false,
      bracketId: null,
    });
  });

  it.each(['brackets', 'participant'])('throws when %s cannot be read', async (table) => {
    answer(table, { error: failure });
    await expect(fetchTeamBracket('team-1', 'season-9')).rejects.toBeInstanceOf(DatabaseError);
  });
});
