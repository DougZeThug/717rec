import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DatabaseError,
  DuplicateRoundError,
  LiveScoringNotEnabledError,
  ValidationError,
} from '@/types/errors';

// ─── Supabase mock (liveDb wraps the same client module) ─────────────────────

const mockFrom = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => mockFrom(table), rpc: vi.fn() },
}));

vi.mock('@/utils/logger', () => ({
  errorLog: vi.fn(),
  warnLog: vi.fn(),
  dbLog: vi.fn(),
  matchLog: vi.fn(),
}));

// Import after mocks
import type { InsertRoundInput } from '../RoundService';
import { RoundService } from '../RoundService';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const pgError = (code: string, msg = 'query failed') => ({
  message: msg,
  code,
  details: null,
  hint: null,
  name: 'PostgrestError',
});

const roundRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'round-1',
  match_id: 'match-1',
  game_id: 'game-1',
  round_number: 1,
  team1_score: 8,
  team2_score: 5,
  net_points: 3,
  winner_team: 1,
  team1_thrower_id: 'p1',
  team2_thrower_id: 'p2',
  team1_bags_in: 2,
  team1_bags_on: 2,
  team1_bags_off: 0,
  team2_bags_in: 1,
  team2_bags_on: 2,
  team2_bags_off: 1,
  entered_by_user_id: 'user-1',
  created_at: '2026-07-08T18:00:00Z',
  ...overrides,
});

const validInput = (overrides: Partial<InsertRoundInput> = {}): InsertRoundInput => ({
  matchId: 'match-1',
  gameId: 'game-1',
  roundNumber: 1,
  team1Score: 8,
  team2Score: 5,
  team1ThrowerId: 'p1',
  team2ThrowerId: 'p2',
  team1Bags: { bagsIn: 2, bagsOn: 2, bagsOff: 0 },
  team2Bags: { bagsIn: 1, bagsOn: 2, bagsOff: 1 },
  enteredByUserId: 'user-1',
  ...overrides,
});

// insert(payload).select(cols).single() → result
const insertChain = (result: { data: unknown; error: unknown }) => {
  const insert = vi.fn(() => ({ select: () => ({ single: () => Promise.resolve(result) }) }));
  mockFrom.mockReturnValue({ insert });
  return insert;
};

interface Reply {
  data: unknown;
  error: unknown;
}

/**
 * Answers the requests of one undo in order: the read, the delete, and the read
 * after a delete that removed nothing. Records what each one asked for.
 */
const undoRequests = (...replies: Reply[]) => {
  const sent: {
    verb: string;
    filters: Record<string, unknown>;
    retries: boolean;
    isLimited: boolean;
  }[] = [];
  mockFrom.mockImplementation(() => {
    const reply = replies[sent.length];
    if (!reply) throw new Error('One request too many');
    const request = {
      verb: 'read',
      filters: {} as Record<string, unknown>,
      retries: true,
      isLimited: false,
    };
    sent.push(request);
    const chain = {
      select: () => chain,
      delete: () => {
        request.verb = 'delete';
        return chain;
      },
      eq: (column: string, value: unknown) => {
        request.filters[column] = value;
        return chain;
      },
      order: () => chain,
      limit: () => chain,
      abortSignal: (signal: AbortSignal) => {
        request.isLimited = signal instanceof AbortSignal;
        return chain;
      },
      retry: (on: boolean) => {
        request.retries = on;
        return chain;
      },
      maybeSingle: () => Promise.resolve(reply),
      then: (done: (value: Reply) => unknown) => Promise.resolve(reply).then(done),
    };
    return chain;
  });
  return sent;
};

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── insertRound ──────────────────────────────────────────────────────────────

describe('insertRound', () => {
  it('inserts the round with mapped columns and returns the row', async () => {
    const insert = insertChain({ data: roundRow(), error: null });

    const result = await RoundService.insertRound(validInput());

    expect(mockFrom).toHaveBeenCalledWith('match_rounds');
    expect(insert).toHaveBeenCalledWith({
      match_id: 'match-1',
      game_id: 'game-1',
      round_number: 1,
      team1_score: 8,
      team2_score: 5,
      team1_thrower_id: 'p1',
      team2_thrower_id: 'p2',
      team1_bags_in: 2,
      team1_bags_on: 2,
      team1_bags_off: 0,
      team2_bags_in: 1,
      team2_bags_on: 2,
      team2_bags_off: 1,
      entered_by_user_id: 'user-1',
    });
    expect(result.id).toBe('round-1');
  });

  it('stores null bag columns when no breakdown was captured', async () => {
    const insert = insertChain({ data: roundRow(), error: null });

    await RoundService.insertRound(validInput({ team1Bags: null, team2Bags: null }));

    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ team1_bags_in: null, team2_bags_off: null })
    );
  });

  it('rejects the impossible score 11 before hitting the database', async () => {
    await expect(
      RoundService.insertRound(validInput({ team1Score: 11, team1Bags: null }))
    ).rejects.toBeInstanceOf(ValidationError);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('rejects out-of-range scores', async () => {
    await expect(
      RoundService.insertRound(validInput({ team2Score: 13, team2Bags: null }))
    ).rejects.toBeInstanceOf(ValidationError);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('rejects a bag breakdown that contradicts the score', async () => {
    await expect(
      RoundService.insertRound(validInput({ team1Bags: { bagsIn: 0, bagsOn: 3, bagsOff: 1 } }))
    ).rejects.toBeInstanceOf(ValidationError);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('maps a unique violation (23505) to DuplicateRoundError', async () => {
    insertChain({ data: null, error: pgError('23505', 'duplicate key value') });

    await expect(RoundService.insertRound(validInput())).rejects.toBeInstanceOf(
      DuplicateRoundError
    );
  });

  it('maps a missing table (42P01) to LiveScoringNotEnabledError', async () => {
    insertChain({ data: null, error: pgError('42P01', 'relation does not exist') });

    await expect(RoundService.insertRound(validInput())).rejects.toBeInstanceOf(
      LiveScoringNotEnabledError
    );
  });

  it('throws DatabaseError for other failures', async () => {
    insertChain({ data: null, error: pgError('500', 'boom') });

    await expect(RoundService.insertRound(validInput())).rejects.toBeInstanceOf(DatabaseError);
  });
});

// ─── undoRound ────────────────────────────────────────────────────────────────

describe('undoRound', () => {
  const round = (overrides = {}) => ({
    id: 'round-3',
    round_number: 3,
    team1_score: 6,
    team2_score: 3,
    ...overrides,
  });
  const target = { gameId: 'game-1', gameNumber: 1, round: round() };
  const latest = (overrides = {}, status = 'in_progress') => ({
    data: { ...round(overrides), game: { status } },
    error: null,
  });
  const removed = { data: [{ id: 'round-3' }], error: null };
  const nothing = { data: [], error: null };
  const found = (row: unknown) => ({ data: row, error: null });
  const failed = { data: null, error: pgError('500') };

  it('removes that one row, by its id and its values', async () => {
    const sent = undoRequests(latest(), removed);

    await RoundService.undoRound(target);

    expect(sent).toEqual([
      // A retried read is an old read, and the delete trusts it.
      { verb: 'read', filters: { game_id: 'game-1' }, retries: false, isLimited: true },
      {
        verb: 'delete',
        filters: {
          id: 'round-3',
          game_id: 'game-1',
          round_number: 3,
          team1_score: 6,
          team2_score: 3,
        },
        retries: true,
        isLimited: true,
      },
    ]);
  });

  it.each([
    [
      'round 4 is saved',
      latest({ id: 'round-4', round_number: 4 }),
      'Round 4 was saved. Nothing was removed.',
      false,
    ],
    [
      'round 3 is another row now',
      latest({ id: 'round-3b' }),
      'Round 3 was entered again. Nothing was removed.',
      true,
    ],
    [
      'round 3 has another score',
      latest({ team2_score: 0 }),
      'Round 3 was changed to 6–0. Nothing was removed.',
      false,
    ],
    [
      'round 3 is gone',
      latest({ id: 'round-2', round_number: 2 }),
      'Round 3 is already removed. Nothing else was removed.',
      true,
    ],
    [
      'no round is left',
      found(null),
      'Round 3 is already removed. Nothing else was removed.',
      true,
    ],
    ['the game is over', latest({}, 'completed'), 'Game 1 has ended. Nothing was removed.', false],
  ])('sends no delete when %s', async (_name, answer, reason, isGone) => {
    const sent = undoRequests(answer);

    await expect(RoundService.undoRound(target)).rejects.toMatchObject({
      name: 'StaleRoundError',
      message: reason,
      isGone,
    });
    expect(sent).toHaveLength(1);
  });

  it('sends no delete when the read fails', async () => {
    const sent = undoRequests(failed);
    await expect(RoundService.undoRound(target)).rejects.toBeInstanceOf(DatabaseError);
    expect(sent).toHaveLength(1);
  });

  // The league had another answer between the read and the delete.
  it.each([
    ['is gone', null, 'Round 3 is already removed. Nothing else was removed.', true],
    [
      'has another score',
      round({ team1_score: 9 }),
      'Round 3 was changed to 9–3. Nothing was removed.',
      false,
    ],
    ['is protected', round(), 'You can no longer change this game. Nothing was removed.', false],
  ])(
    'explains a delete that removed nothing because the round %s',
    async (_n, now, reason, isGone) => {
      undoRequests(latest(), nothing, found(now));
      await expect(RoundService.undoRound(target)).rejects.toMatchObject({
        name: 'StaleRoundError',
        message: reason,
        isGone,
      });
    }
  );

  it('counts a delete with a lost answer as done when the round is gone', async () => {
    const sent = undoRequests(latest(), failed, found(null));
    await expect(RoundService.undoRound(target)).resolves.toBeUndefined();
    // No request may hang: a delete that lands late can follow a newer round.
    expect(sent.map(({ verb, isLimited }) => [verb, isLimited])).toEqual([
      ['read', true],
      ['delete', true],
      ['read', true],
    ]);
  });

  it('reports the failure when the round is still there', async () => {
    undoRequests(latest(), failed, found(round()));
    await expect(RoundService.undoRound(target)).rejects.toBeInstanceOf(DatabaseError);
  });

  it('says that it does not know when nobody answers', async () => {
    undoRequests(latest(), failed, failed);
    await expect(RoundService.undoRound(target)).rejects.toMatchObject({
      name: 'BusinessLogicError',
      message:
        'We could not confirm the undo. When the signal is back, check the round log before the next round.',
    });
  });
});
