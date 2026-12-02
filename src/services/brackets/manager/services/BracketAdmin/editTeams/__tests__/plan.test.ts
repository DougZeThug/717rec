import { describe, expect, it } from 'vitest';

import type { StorageMatch } from '../../../../types/BracketServiceTypes';
import type { EditTeamsContext } from '../context';
import { applyFields, assertFootprint } from '../footprint';
import { planLosersChanges } from '../losersPlan';
import type { WantedMatch } from '../occupancy';
import { planOccupancy } from '../occupancy';
import { assertEditableMatch } from '../plan';
import type { Occupant } from '../types';
import { planWinnersChanges } from '../winnersPlan';

/**
 * A size-4 single elimination: Round 1 Match 1 = P1 vs P2 (real), Round 1
 * Match 2 = P3 vs BYE (walkover, P3 already in Round 2 Match 1).
 */
function fixture(overrides: { settings?: Record<string, unknown>; roundTwo?: boolean } = {}) {
  const matches: StorageMatch[] = [
    {
      id: 1,
      stage_id: 1,
      group_id: 1,
      round_id: 11,
      number: 1,
      status: 2,
      opponent1: { id: 1, position: 1 },
      opponent2: { id: 2, position: 4 },
    },
    {
      id: 2,
      stage_id: 1,
      group_id: 1,
      round_id: 11,
      number: 2,
      status: 0,
      opponent1: { id: 3, position: 2, result: 'win' },
      opponent2: null,
    },
  ];
  if (overrides.roundTwo !== false) {
    matches.push({
      id: 3,
      stage_id: 1,
      group_id: 1,
      round_id: 12,
      number: 1,
      status: 1,
      opponent1: { id: null },
      opponent2: { id: 3 },
    });
  }
  const ctx: EditTeamsContext = {
    match: matches[1],
    stage: {
      id: 1,
      tournament_id: 'b1',
      name: 'S',
      type: 'single_elimination',
      number: 1,
      settings: overrides.settings ?? { size: 4 },
    },
    groupNumberById: new Map([[1, 1]]),
    roundNumberById: new Map([
      [11, 1],
      [12, 2],
    ]),
    stageMatches: matches,
    participants: [1, 2, 3, 4].map((id) => ({ id, tournament_id: 'b1', name: `P${id}` })),
  };
  return { ctx, matches };
}

const teamOf = (participantId: number): Occupant => ({
  kind: 'team',
  participantId,
  name: `P${participantId}`,
});
const seedOf = () => null;

describe('assertEditableMatch', () => {
  it('accepts a round 1 match of a single-elimination bracket', () => {
    const { ctx } = fixture();
    expect(() => assertEditableMatch(ctx)).not.toThrow();
  });

  it('refuses a bracket that is not elimination', () => {
    const { ctx } = fixture();
    const roundRobin = { ...ctx, stage: { ...ctx.stage, type: 'round_robin' as const } };
    expect(() => assertEditableMatch(roundRobin)).toThrow(
      'Edit teams only works in elimination brackets.'
    );
  });

  it('refuses a bracket that skips its first round', () => {
    const { ctx } = fixture({ settings: { size: 4, skipFirstRound: true } });
    expect(() => assertEditableMatch(ctx)).toThrow(
      "Edit teams doesn't support this bracket's layout."
    );
  });

  it('refuses a match that has several games', () => {
    const { ctx, matches } = fixture();
    matches[1].child_count = 3;
    expect(() => assertEditableMatch(ctx)).toThrow(
      "This match has several games, so Edit teams can't change it."
    );
  });
});

describe('planWinnersChanges', () => {
  it('replaces a walkover winner in its round 2 slot', () => {
    const { ctx, matches } = fixture();
    const wanted: WantedMatch[] = [
      { match: matches[1], opponent1: teamOf(4), opponent2: { kind: 'bye' } },
    ];
    const plan = planWinnersChanges(ctx, wanted, seedOf);
    expect(plan.roundTwoWrites).toEqual([{ matchId: 3, fields: { opponent2_id: 4 } }]);
    expect(plan.byeChanges).toEqual([]);
  });

  it('refuses a round 2 slot holding a team the match could not have sent', () => {
    const { ctx, matches } = fixture();
    matches[2].opponent2 = { id: 2 };
    const wanted: WantedMatch[] = [
      { match: matches[1], opponent1: teamOf(3), opponent2: teamOf(4) },
    ];
    expect(() => planWinnersChanges(ctx, wanted, seedOf)).toThrow(
      "Round 2 Match 1 holds a team there that did not come from Round 1 Match 2, so this change can't be made safely."
    );
  });

  it('refuses a BYE change when there is no next round', () => {
    const { ctx, matches } = fixture({ roundTwo: false });
    const wanted: WantedMatch[] = [
      { match: matches[1], opponent1: teamOf(3), opponent2: teamOf(4) },
    ];
    expect(() => planWinnersChanges(ctx, wanted, seedOf)).toThrow('it has no next round');
  });

  it('refuses a BYE change in a bracket with a third-place match', () => {
    const { ctx, matches } = fixture({ settings: { size: 4, consolationFinal: true } });
    const wanted: WantedMatch[] = [
      { match: matches[1], opponent1: teamOf(3), opponent2: teamOf(4) },
    ];
    expect(() => planWinnersChanges(ctx, wanted, seedOf)).toThrow('third-place match');
  });

  it('refuses a BYE change when the round 2 match has been played', () => {
    const { ctx, matches } = fixture();
    matches[2].status = 4;
    const wanted: WantedMatch[] = [
      { match: matches[1], opponent1: teamOf(3), opponent2: teamOf(4) },
    ];
    expect(() => planWinnersChanges(ctx, wanted, seedOf)).toThrow(
      'This change needs to update Round 2 Match 1, but that match has already been played.'
    );
  });

  it('adds no admin message when a round 2 spot that waits for no team stays without one', () => {
    const { ctx, matches } = fixture();
    const wanted: WantedMatch[] = [
      { match: matches[0], opponent1: { kind: 'bye' }, opponent2: { kind: 'bye' } },
    ];
    const plan = planWinnersChanges(ctx, wanted, seedOf);
    expect(plan.byeChanges).toEqual([{ match: matches[0], nowBye: true }]);
    expect(plan.consequences).toEqual([]);
  });

  it('takes a walkover winner back out of round 2 when its match gets a real opponent', () => {
    const { ctx, matches } = fixture();
    const wanted: WantedMatch[] = [
      { match: matches[1], opponent1: teamOf(3), opponent2: teamOf(4) },
    ];
    const plan = planWinnersChanges(ctx, wanted, seedOf);
    expect(plan.roundTwoWrites).toEqual([
      expect.objectContaining({
        matchId: 3,
        fields: expect.objectContaining({ opponent2_id: null }),
      }),
    ]);
    expect(plan.consequences).toEqual([
      'P3 is taken back out of Round 2 Match 1; that spot now waits for Round 1 Match 2 to be played.',
    ]);
  });
});

describe('applyFields', () => {
  it('turns a BYE sentinel into a null slot and a team write into a slot object', () => {
    const match: StorageMatch = {
      id: 9,
      stage_id: 1,
      group_id: 1,
      round_id: 11,
      number: 1,
      status: 2,
      opponent1: { id: 1, position: 1, result: 'win' },
      opponent2: null,
    };
    applyFields(match, {
      opponent1_id: null,
      opponent1_position: null,
      opponent1_score: null,
      opponent1_result: 'bye',
      opponent2_id: 5,
      opponent2_position: 8,
      opponent2_score: null,
      opponent2_result: null,
      status: 0,
    });
    expect(match).toMatchObject({ opponent1: null, opponent2: { id: 5, position: 8 }, status: 0 });

    applyFields(match, { opponent2_id: 6 });
    expect(match.opponent2).toEqual({ id: 6, position: 8 });
  });

  it('drops a cleared column from the slot but keeps a cleared id as null', () => {
    const match: StorageMatch = {
      id: 9,
      stage_id: 1,
      group_id: 1,
      round_id: 11,
      number: 1,
      status: 2,
      opponent1: { id: 1, position: 1, score: 0, result: 'win' },
      opponent2: { id: 2, position: 4 },
    };
    applyFields(match, { opponent1_result: null, opponent1_score: null, opponent2_id: null });

    expect(match.opponent1).toEqual({ id: 1, position: 1 });
    expect(Object.keys(match.opponent1 ?? {})).not.toContain('result');
    expect(match.opponent2).toEqual({ id: null, position: 4 });
  });
});

describe('assertFootprint', () => {
  it('refuses a plan that leaves a team in two matches', () => {
    const { ctx, matches } = fixture();
    const wanted: WantedMatch[] = [
      { match: matches[0], opponent1: teamOf(1), opponent2: teamOf(3) },
    ];
    // P3 moves into Match 1 but stays in Match 2 and its round 2 slot.
    expect(() =>
      assertFootprint(ctx, wanted, [{ matchId: 1, fields: { opponent2_id: 3 } }])
    ).toThrow('This change would leave P3 in the wrong place');
  });

  it('accepts a walkover winner in its round 1 slot and the round 2 slot it feeds', () => {
    const { ctx, matches } = fixture();
    const wanted: WantedMatch[] = [
      { match: matches[1], opponent1: teamOf(4), opponent2: { kind: 'bye' } },
    ];
    expect(() =>
      assertFootprint(ctx, wanted, [
        { matchId: 3, fields: { opponent2_id: 4 } },
        { matchId: 2, fields: { opponent1_id: 4 } },
      ])
    ).not.toThrow();
  });
});

describe('assertFootprint losers audit', () => {
  /** Losers Round 1 Match 1 feeds Losers Round 2 Match 1 through its opponent1 spot. */
  function losersFixture(
    feeder: Pick<StorageMatch, 'opponent1' | 'opponent2'>,
    landed: number | null
  ) {
    const { ctx } = fixture();
    const losersMatches: StorageMatch[] = [
      { id: 101, stage_id: 1, group_id: 2, round_id: 21, number: 1, status: 1, ...feeder },
      {
        id: 102,
        stage_id: 1,
        group_id: 2,
        round_id: 22,
        number: 1,
        status: 1,
        opponent1: { id: landed },
        opponent2: { id: null },
      },
    ];
    return {
      ctx: {
        ...ctx,
        stage: { ...ctx.stage, type: 'double_elimination' as const },
        groupNumberById: new Map([
          [1, 1],
          [2, 2],
        ]),
        roundNumberById: new Map([
          [11, 1],
          [12, 2],
          [21, 1],
          [22, 2],
        ]),
        stageMatches: [...ctx.stageMatches, ...losersMatches],
      },
      losers: {
        landings: { '101': { matchId: 102, side: 'opponent1' as const }, '102': null },
        startMatchIds: [101],
      },
    };
  }

  it('refuses a team left in a later spot after its earlier match went back to waiting', () => {
    const { ctx, losers } = losersFixture({ opponent1: { id: null }, opponent2: { id: 4 } }, 4);
    expect(() => assertFootprint(ctx, [], [], losers)).toThrow(
      'This change would leave Losers Round 2 Match 1 out of step with the match before it.'
    );
  });

  it('accepts a walkover team in the spot its match sends it to', () => {
    const { ctx, losers } = losersFixture(
      { opponent1: { id: 4, result: 'win' }, opponent2: null },
      4
    );
    expect(() => assertFootprint(ctx, [], [], losers)).not.toThrow();
  });

  it('skips a match with two teams, whose winner is whoever played', () => {
    const { ctx, losers } = losersFixture({ opponent1: { id: 3 }, opponent2: { id: 4 } }, 3);
    expect(() => assertFootprint(ctx, [], [], losers)).not.toThrow();
  });
});

describe('planLosersChanges', () => {
  it('refuses when no losers-bracket spot carries the match number', () => {
    const { ctx, matches } = fixture();
    const wanted: WantedMatch[] = [
      { match: matches[1], opponent1: teamOf(3), opponent2: teamOf(4) },
    ];
    const snapshot = { bracketId: 'b1', stageId: 1, matches: [], landings: {}, names: {} };
    expect(() => planLosersChanges(ctx, snapshot, wanted, new Set([2]))).toThrow(
      "The losers-bracket spot fed by Round 1 Match 2 can't be found. Run Repair Bracket first."
    );
  });
});

describe('planLosersChanges targets', () => {
  it('lists a target that needs no change, so the audit still starts from it', () => {
    const { ctx, matches } = fixture();
    const slot = (feederMarker: number | null, position: number | null) => ({
      shape: 'tbd' as const,
      participantId: null,
      position,
      feederMarker,
      result: null,
      score: null,
      isOrigin: false,
      isDerived: false,
    });
    const snapshot = {
      bracketId: 'b1',
      stageId: 1,
      matches: [
        {
          id: 101,
          number: 1,
          roundNumber: 1,
          status: 1,
          editable: false,
          lockedReason: null,
          opponent1: slot(2, 2),
          opponent2: slot(null, null),
        },
      ],
      landings: {},
      names: {},
    };
    const wanted: WantedMatch[] = [
      { match: matches[1], opponent1: teamOf(3), opponent2: teamOf(4) },
    ];

    const plan = planLosersChanges(ctx, snapshot, wanted, new Set());

    expect(plan.writes).toEqual([]);
    expect(plan.targetMatchIds).toEqual([101]);
  });
});

describe('planOccupancy trades', () => {
  const bye: Occupant = { kind: 'bye' };
  const summary = (wanted: WantedMatch[]) =>
    wanted.map((entry) => [
      entry.match.id,
      entry.opponent1.kind === 'team' ? entry.opponent1.participantId : entry.opponent1.kind,
      entry.opponent2.kind === 'team' ? entry.opponent2.participantId : entry.opponent2.kind,
    ]);

  it("hands the replaced team the picked team's old spot", () => {
    const { ctx, matches } = fixture();
    ctx.match = matches[0];
    // P3 comes over from the walkover in Match 2; P1 takes its place there.
    expect(summary(planOccupancy(ctx, { opponent1: teamOf(3), opponent2: teamOf(2) }))).toEqual([
      [1, 3, 2],
      [2, 1, 'bye'],
    ]);
  });

  it('keeps a team that only switches sides, and trades the one it replaces', () => {
    const { ctx, matches } = fixture();
    ctx.match = matches[0];
    expect(summary(planOccupancy(ctx, { opponent1: teamOf(2), opponent2: teamOf(3) }))).toEqual([
      [1, 2, 3],
      [2, 1, 'bye'],
    ]);
  });

  it('lets a replaced team nobody takes leave the bracket', () => {
    const { ctx, matches } = fixture();
    ctx.match = matches[0];
    const newTeam: Occupant = { kind: 'team', participantId: -1, name: 'P9' };
    expect(summary(planOccupancy(ctx, { opponent1: teamOf(3), opponent2: newTeam }))).toEqual([
      [1, 3, -1],
      [2, 1, 'bye'],
    ]);
  });

  it('moves a replaced BYE into the other match', () => {
    const { ctx } = fixture();
    // Editing Match 2 (P3 vs BYE): P1 comes over, the BYE goes to Match 1.
    expect(summary(planOccupancy(ctx, { opponent1: teamOf(3), opponent2: teamOf(1) }))).toEqual([
      [2, 3, 1],
      [1, 'bye', 2],
    ]);
    expect(() => planOccupancy(ctx, { opponent1: bye, opponent2: bye })).toThrow(
      'both sides are set to BYE'
    );
  });
});
