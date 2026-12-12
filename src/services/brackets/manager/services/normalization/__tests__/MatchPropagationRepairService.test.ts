import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFrom } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => mockFrom(table),
  },
}));

vi.mock('@/utils/logger', () => ({
  bracketLog: vi.fn(),
  errorLog: vi.fn(),
}));

import { DatabaseError } from '@/types/errors';
import { bracketLog } from '@/utils/logger';

import type { SupabaseSqlStorage } from '../../../SupabaseSqlStorage';
import { BYE_RESULT_SENTINEL } from '../../../SupabaseSqlStorage/matchTransforms';
import type { LbStructureService } from '../LbStructureService';
import { MatchPropagationRepairService } from '../MatchPropagationRepairService';

// These tests pin what the admin Repair Bracket propagation pass does today.
// They do not state a league rule. Status numbers are brackets-manager's:
// 0 Locked, 1 Waiting, 2 Ready, 3 Running, 4 Completed, 5 Archived.
// The pass acts only on status 4, so an Archived match with a winner is
// skipped too (not tested here).

const STAGE_ID = 400;

// Groups and rounds used by the stubs below.
const LB_GROUP = { id: 20, number: 2 };
const GF_GROUP = { id: 30, number: 3 };
const LB_R1 = { id: 21, number: 1 };
const LB_R2 = { id: 22, number: 2 };
const LB_R3 = { id: 23, number: 3 };
const GF_R1 = { id: 31, number: 1 };
const GF_R2 = { id: 32, number: 2 };
const WB_FINAL = { id: 13, number: 3 };
const LB_FINAL = { id: 24, number: 4 };

type GroupStub = { id: number; number: number };
type RoundStub = { id: number; number: number };
type MatchRow = Record<string, unknown>;

/** A match row as the `match` table stores it (what getNextMatch reads). */
interface PersistedRow {
  round_id: number;
  number: number;
  id: number;
  opponent1_id: number | null;
  opponent2_id: number | null;
  opponent1_result: string | null;
  opponent2_result: string | null;
  status: number;
}

type UpdateFields = Record<string, number>;

interface Write {
  fields: UpdateFields;
  column: string;
  value: number;
}

interface Scenario {
  lbGroup?: GroupStub | null;
  lbRounds?: RoundStub[];
  gfGroup?: GroupStub | null;
  gfRounds?: RoundStub[];
  wbFinalRound?: RoundStub | null;
  lbFinalRound?: RoundStub | null;
  /** Rows the brackets-manager storage returns, by round id. */
  matchesByRound?: Record<number, MatchRow[]>;
  /** Rows in the `match` table that the direct reads and writes see. */
  persisted?: PersistedRow[];
  updateError?: { message: string } | null;
}

/** A completed (status 4) match that opponent1 won. */
const won = (id: number, number: number, winnerId: number, loserId: number): MatchRow => ({
  id,
  number,
  status: 4,
  opponent1: { id: winnerId, result: 'win' },
  opponent2: { id: loserId, result: 'loss' },
});

/** A `match` table row; both slots empty and status 0 unless overridden. */
const slotRow = (
  roundId: number,
  number: number,
  id: number,
  extra: Partial<PersistedRow> = {}
): PersistedRow => ({
  round_id: roundId,
  number,
  id,
  opponent1_id: null,
  opponent2_id: null,
  opponent1_result: null,
  opponent2_result: null,
  status: 0,
  ...extra,
});

/**
 * A small in-memory `match` table. Reads answer
 * from('match').select(...).eq('round_id', r).eq('number', n); writes answer
 * from('match').update(fields).eq('id', id) and, when they succeed, change the
 * stored row so a later read in the same pass sees them.
 */
const fakeMatchTable = (rows: PersistedRow[], updateError: { message: string } | null) => {
  const reads: Array<Record<string, number>> = [];
  const writes: Write[] = [];

  const table = {
    select: vi.fn(() => ({
      eq: (firstColumn: string, firstValue: number) => ({
        eq: (secondColumn: string, secondValue: number) => {
          const filter = { [firstColumn]: firstValue, [secondColumn]: secondValue };
          reads.push(filter);
          const data = rows
            .filter((row) => row.round_id === filter.round_id && row.number === filter.number)
            .map((row) => ({
              id: row.id,
              opponent1_id: row.opponent1_id,
              opponent2_id: row.opponent2_id,
              opponent1_result: row.opponent1_result,
              opponent2_result: row.opponent2_result,
              status: row.status,
            }));
          return Promise.resolve({ data, error: null });
        },
      }),
    })),
    update: vi.fn((fields: UpdateFields) => ({
      eq: (column: string, value: number) => {
        writes.push({ fields, column, value });
        if (!updateError && column === 'id') {
          const row = rows.find((candidate) => candidate.id === value);
          if (row) Object.assign(row, fields);
        }
        return Promise.resolve({ error: updateError });
      },
    })),
  };

  return { table, reads, writes };
};

const setup = ({
  lbGroup = null,
  lbRounds = [],
  gfGroup = null,
  gfRounds = [],
  wbFinalRound = null,
  lbFinalRound = null,
  matchesByRound = {},
  persisted = [],
  updateError = null,
}: Scenario = {}) => {
  const matchTable = fakeMatchTable(persisted, updateError);
  mockFrom.mockImplementation((tableName: string) => {
    if (tableName !== 'match') throw new Error(`Unexpected table ${tableName}`);
    return matchTable.table;
  });

  const roundsByGroup: Record<number, RoundStub[]> = {
    [LB_GROUP.id]: lbRounds,
    [GF_GROUP.id]: gfRounds,
  };

  const storage = {
    select: vi.fn((_table: string, filter: { round_id: number }) =>
      Promise.resolve(matchesByRound[filter.round_id] ?? [])
    ),
    update: vi.fn(),
  };
  const lbStructure = {
    findLbGroup: vi.fn(() => Promise.resolve(lbGroup)),
    findGfGroup: vi.fn(() => Promise.resolve(gfGroup)),
    findGroupRounds: vi.fn((groupId: number) => Promise.resolve(roundsByGroup[groupId] ?? [])),
    findWbFinalRound: vi.fn(() => Promise.resolve(wbFinalRound)),
    findLbFinalRound: vi.fn(() => Promise.resolve(lbFinalRound)),
  };

  const service = new MatchPropagationRepairService(
    storage as unknown as SupabaseSqlStorage,
    lbStructure as unknown as LbStructureService
  );

  return {
    service,
    storage,
    lbStructure,
    reads: matchTable.reads,
    writes: matchTable.writes,
  };
};

describe("MatchPropagationRepairService.propagateCompletedMatches (pins today's behaviour)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('grand final round 1: WB final and LB final winners', () => {
    it('writes the WB champion to opponent1 alone, then the LB champion to opponent2 with status 2', async () => {
      // Both finals are done (7 beat 3 in the WB final; 3 dropped and lost
      // the LB final to 11), but neither winner reached the empty, Locked
      // grand final. 7 goes in first; the other side is still empty, so no
      // status is sent. 11 then fills the other side, so status 2 is sent.
      const { service, reads, writes } = setup({
        gfGroup: GF_GROUP,
        gfRounds: [GF_R1],
        wbFinalRound: WB_FINAL,
        lbFinalRound: LB_FINAL,
        matchesByRound: {
          [WB_FINAL.id]: [won(130, 1, 7, 3)],
          // Sides simplified: brackets-manager puts the WB loser (3) in
          // opponent1 here. The code reads the winner from either side, so
          // the result is the same.
          [LB_FINAL.id]: [won(240, 1, 11, 3)],
        },
        persisted: [slotRow(GF_R1.id, 1, 70)],
      });

      await service.propagateCompletedMatches(STAGE_ID);

      expect(reads).toEqual([
        { round_id: GF_R1.id, number: 1 },
        { round_id: GF_R1.id, number: 1 },
      ]);
      expect(writes).toEqual([
        { fields: { opponent1_id: 7 }, column: 'id', value: 70 },
        { fields: { opponent2_id: 11, status: 2 }, column: 'id', value: 70 },
      ]);
      expect(bracketLog).toHaveBeenCalledWith('🔧 [PROPAGATE→GF] Winner 7 → GF round 1 opponent1');
      expect(bracketLog).toHaveBeenCalledWith('🔧 [PROPAGATE→GF] Winner 11 → GF round 1 opponent2');
    });

    it.each([
      { status: 0, sendsStatus2: true },
      { status: 1, sendsStatus2: true },
      { status: 2, sendsStatus2: false },
      { status: 3, sendsStatus2: false },
    ])(
      'with the GF match at status $status and opponent1 filled, sends status 2: $sendsStatus2',
      async ({ status, sendsStatus2 }) => {
        // The WB champion (7) is already in the grand final, so it is not
        // written again. Only the LB champion (11) is missing. Status 2 is
        // sent only when the GF match is at status 0 or 1; at 2 or above the
        // write carries no status field.
        const { service, writes } = setup({
          gfGroup: GF_GROUP,
          gfRounds: [GF_R1],
          wbFinalRound: WB_FINAL,
          lbFinalRound: LB_FINAL,
          matchesByRound: {
            [WB_FINAL.id]: [won(130, 1, 7, 3)],
            // Sides simplified versus brackets-manager (WB loser 3 would be
            // opponent1); the winner is read from either side.
            [LB_FINAL.id]: [won(240, 1, 11, 3)],
          },
          persisted: [slotRow(GF_R1.id, 1, 70, { opponent1_id: 7, status })],
        });

        await service.propagateCompletedMatches(STAGE_ID);

        expect(writes).toEqual([
          {
            fields: sendsStatus2 ? { opponent2_id: 11, status: 2 } : { opponent2_id: 11 },
            column: 'id',
            value: 70,
          },
        ]);
      }
    );

    it('ignores a WB final that is not completed; the LB champion goes in with no status', async () => {
      // The WB final row carries a 'win' but its status is 3 (Running), so
      // the pass treats it as unfinished and moves nobody from it. The LB
      // champion (11) still goes to opponent2. opponent1 stays empty, so the
      // write has no status field.
      const { service, writes } = setup({
        gfGroup: GF_GROUP,
        gfRounds: [GF_R1],
        wbFinalRound: WB_FINAL,
        lbFinalRound: LB_FINAL,
        matchesByRound: {
          [WB_FINAL.id]: [{ ...won(130, 1, 7, 3), status: 3 }],
          [LB_FINAL.id]: [won(240, 1, 11, 3)],
        },
        persisted: [slotRow(GF_R1.id, 1, 70, { status: 1 })],
      });

      await service.propagateCompletedMatches(STAGE_ID);

      expect(writes).toEqual([{ fields: { opponent2_id: 11 }, column: 'id', value: 70 }]);
    });

    it('skips, with no write, when GF opponent1 already holds a different team', async () => {
      // The WB champion is 7, but GF opponent1 already holds team 5. The
      // pass does not overwrite it: it logs and moves on.
      const { service, writes } = setup({
        gfGroup: GF_GROUP,
        gfRounds: [GF_R1],
        wbFinalRound: WB_FINAL,
        matchesByRound: { [WB_FINAL.id]: [won(130, 1, 7, 3)] },
        persisted: [slotRow(GF_R1.id, 1, 70, { opponent1_id: 5, status: 1 })],
      });

      await service.propagateCompletedMatches(STAGE_ID);

      expect(writes).toEqual([]);
      expect(bracketLog).toHaveBeenCalledWith(
        '⚠️ [PROPAGATE→GF] opponent1 not available — skipping winner 7'
      );
    });

    it('skips, with no write, when GF opponent2 holds a stored BYE', async () => {
      // GF opponent2 has no team but its result column holds the stored BYE
      // marker. The pass never puts the LB champion (11) into a BYE slot.
      const { service, writes } = setup({
        gfGroup: GF_GROUP,
        gfRounds: [GF_R1],
        lbFinalRound: LB_FINAL,
        matchesByRound: { [LB_FINAL.id]: [won(240, 1, 11, 3)] },
        persisted: [
          slotRow(GF_R1.id, 1, 70, {
            opponent1_id: 7,
            opponent2_result: BYE_RESULT_SENTINEL,
            status: 1,
          }),
        ],
      });

      await service.propagateCompletedMatches(STAGE_ID);

      expect(writes).toEqual([]);
      expect(bracketLog).toHaveBeenCalledWith(
        '⚠️ [PROPAGATE→GF] opponent2 not available — skipping winner 11'
      );
    });

    it('throws a DatabaseError when the GF write fails, and stops there', async () => {
      // The write of the WB champion (7) fails. The pass throws loudly and
      // does not go on to the LB final.
      const { service, writes, lbStructure } = setup({
        gfGroup: GF_GROUP,
        gfRounds: [GF_R1],
        wbFinalRound: WB_FINAL,
        lbFinalRound: LB_FINAL,
        matchesByRound: {
          [WB_FINAL.id]: [won(130, 1, 7, 3)],
          [LB_FINAL.id]: [won(240, 1, 11, 3)],
        },
        persisted: [slotRow(GF_R1.id, 1, 70)],
        updateError: { message: 'write failed' },
      });

      const run = service.propagateCompletedMatches(STAGE_ID);

      await expect(run).rejects.toThrow(DatabaseError);
      await expect(run).rejects.toThrow(
        'Failed to propagate a winner into GF match 70: write failed'
      );
      expect(writes).toEqual([{ fields: { opponent1_id: 7 }, column: 'id', value: 70 }]);
      expect(lbStructure.findLbFinalRound).not.toHaveBeenCalled();
    });
  });

  describe('grand final reset (GF round 2)', () => {
    it('moves the GF round 1 winner into GF round 2 when a round 2 exists', async () => {
      // Both champions are already in GF round 1 (no write for them). The
      // LB champion (11, opponent2) won GF round 1. GF round 2 already holds
      // 7 in opponent1, so 11 goes to opponent2 and, with GF round 2 at
      // status 1, status 2 is sent. Only the winner is moved by this pass.
      const { service, reads, writes } = setup({
        gfGroup: GF_GROUP,
        gfRounds: [GF_R1, GF_R2],
        wbFinalRound: WB_FINAL,
        lbFinalRound: LB_FINAL,
        matchesByRound: {
          [WB_FINAL.id]: [won(130, 1, 7, 3)],
          [LB_FINAL.id]: [won(240, 1, 11, 3)],
          [GF_R1.id]: [
            {
              id: 70,
              number: 1,
              status: 4,
              opponent1: { id: 7, result: 'loss' },
              opponent2: { id: 11, result: 'win' },
            },
          ],
          [GF_R2.id]: [{ id: 71, number: 1, status: 1 }],
        },
        persisted: [
          slotRow(GF_R1.id, 1, 70, { opponent1_id: 7, opponent2_id: 11, status: 4 }),
          slotRow(GF_R2.id, 1, 71, { opponent1_id: 7, status: 1 }),
        ],
      });

      await service.propagateCompletedMatches(STAGE_ID);

      expect(reads).toEqual([
        { round_id: GF_R1.id, number: 1 },
        { round_id: GF_R1.id, number: 1 },
        { round_id: GF_R2.id, number: 1 },
      ]);
      expect(writes).toEqual([
        { fields: { opponent2_id: 11, status: 2 }, column: 'id', value: 71 },
      ]);
    });

    it('leaves GF round 2 alone while GF round 1 is not completed', async () => {
      // GF round 1 is still at status 3 (Running), so nothing moves into
      // GF round 2 and GF round 2 is not even read.
      const { service, reads, writes } = setup({
        gfGroup: GF_GROUP,
        gfRounds: [GF_R1, GF_R2],
        matchesByRound: {
          [GF_R1.id]: [
            {
              id: 70,
              number: 1,
              status: 3,
              opponent1: { id: 7 },
              opponent2: { id: 11 },
            },
          ],
          [GF_R2.id]: [{ id: 71, number: 1, status: 0 }],
        },
        persisted: [slotRow(GF_R2.id, 1, 71)],
      });

      await service.propagateCompletedMatches(STAGE_ID);

      expect(reads).toEqual([]);
      expect(writes).toEqual([]);
    });
  });

  describe('losers bracket round walk', () => {
    it('walks rounds in number order, skips winners already in place, then fills a halving round slot by slot', async () => {
      // The LB rounds come back out of order; the walk sorts them by number.
      // LB round 1 -> 2 is one match to one match: both round 1 winners (18
      // and 19) are already in round 2, so nothing is written there.
      // LB round 2 -> 3 halves (two matches feed one): winner 18 goes to
      // opponent1 alone (no status); winner 26 (who won from opponent2) then
      // fills opponent2, and with round 3 at status 0, status 2 is sent.
      // The completed source matches are never rewritten through storage.
      const { service, storage, reads, writes } = setup({
        lbGroup: LB_GROUP,
        lbRounds: [LB_R3, LB_R1, LB_R2],
        matchesByRound: {
          [LB_R1.id]: [won(211, 1, 18, 5), won(212, 2, 19, 6)],
          [LB_R2.id]: [
            won(221, 1, 18, 25),
            {
              id: 222,
              number: 2,
              status: 4,
              opponent1: { id: 19, result: 'loss' },
              opponent2: { id: 26, result: 'win' },
            },
          ],
          [LB_R3.id]: [{ id: 231, number: 1, status: 0 }],
        },
        // Sides simplified: brackets-manager would hold the round 1 winners
        // (18, 19) in opponent2, with the WB losers in opponent1. The code
        // checks both slots for a winner already in place, so the result is
        // the same.
        persisted: [
          slotRow(LB_R2.id, 1, 221, { opponent1_id: 18, opponent2_id: 25, status: 4 }),
          slotRow(LB_R2.id, 2, 222, { opponent1_id: 19, opponent2_id: 26, status: 4 }),
          slotRow(LB_R3.id, 1, 231),
        ],
      });

      await service.propagateCompletedMatches(STAGE_ID);

      expect(reads).toEqual([
        { round_id: LB_R2.id, number: 1 },
        { round_id: LB_R2.id, number: 2 },
        { round_id: LB_R3.id, number: 1 },
        { round_id: LB_R3.id, number: 1 },
      ]);
      expect(writes).toEqual([
        { fields: { opponent1_id: 18 }, column: 'id', value: 231 },
        { fields: { opponent2_id: 26, status: 2 }, column: 'id', value: 231 },
      ]);
      expect(storage.update).not.toHaveBeenCalled();
    });

    it.each([
      {
        label: 'two other teams',
        opponent1_id: 30,
        opponent1_result: null,
      },
      {
        label: 'a stored BYE and another team',
        opponent1_id: null,
        opponent1_result: BYE_RESULT_SENTINEL,
      },
    ])(
      'skips, with no write, when the next match holds $label',
      async ({ opponent1_id, opponent1_result }) => {
        // Winner 18 has nowhere to go: the next match has no empty, non-BYE
        // slot. The pass logs and moves on; it does not overwrite anyone.
        const { service, writes } = setup({
          lbGroup: LB_GROUP,
          lbRounds: [LB_R1, LB_R2],
          matchesByRound: {
            [LB_R1.id]: [won(211, 1, 18, 5)],
            [LB_R2.id]: [{ id: 221, number: 1, status: 1 }],
          },
          persisted: [
            slotRow(LB_R2.id, 1, 221, {
              opponent1_id,
              opponent1_result,
              opponent2_id: 31,
              status: 1,
            }),
          ],
        });

        await service.propagateCompletedMatches(STAGE_ID);

        expect(writes).toEqual([]);
        expect(bracketLog).toHaveBeenCalledWith(
          '⚠️ [PROPAGATE] No available slot in match 221 — skipping winner 18'
        );
      }
    );

    it('throws a DatabaseError when the LB write fails, before the grand final step', async () => {
      // Today the pass puts winner 18 in the first empty slot of the next
      // match (opponent1). brackets-manager itself would use opponent2 after
      // an odd LB round, because opponent1 is kept for the WB loser. This
      // test pins today's behaviour, not the library rule. The write fails,
      // so the pass throws loudly and never reaches the grand final step.
      const { service, writes, lbStructure } = setup({
        lbGroup: LB_GROUP,
        lbRounds: [LB_R1, LB_R2],
        gfGroup: GF_GROUP,
        gfRounds: [GF_R1],
        matchesByRound: {
          [LB_R1.id]: [won(211, 1, 18, 5)],
          [LB_R2.id]: [{ id: 221, number: 1, status: 0 }],
        },
        persisted: [slotRow(LB_R2.id, 1, 221)],
        updateError: { message: 'write failed' },
      });

      const run = service.propagateCompletedMatches(STAGE_ID);

      await expect(run).rejects.toThrow(DatabaseError);
      await expect(run).rejects.toThrow('Failed to advance a winner into match 221: write failed');
      expect(writes).toEqual([{ fields: { opponent1_id: 18 }, column: 'id', value: 221 }]);
      expect(lbStructure.findGfGroup).not.toHaveBeenCalled();
    });
  });
});
