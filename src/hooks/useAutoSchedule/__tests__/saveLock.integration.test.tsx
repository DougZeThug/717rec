import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Team } from '@/types';
import type { AutoScheduleMatch, PairingResult, TeamPairingMap } from '@/types/autoSchedule';

/**
 * One save at a time, and a save settles only what it wrote.
 *
 * The orchestrator, the save hook, sessionStorage and the validation are REAL.
 * Mocked: the insert, the season lookup, the rematch lookup, the team loader,
 * the pairing generator, the toast and the logger. A validation, an insert or
 * a generation is held with a deferred promise, never with a sleep. Only
 * setTimeout is faked, to step over the 300 ms draft write.
 */

const seams = vi.hoisted(() => ({
  toast: vi.fn(),
  generate: vi.fn(),
  activeSeason: { id: 'season-1' } as { id: string } | undefined,
  /** One entry per held validation call. Each call takes the next entry. */
  heldValidations: [] as Promise<void>[],
}));

vi.mock('@/services/matches/MatchWriteService', () => ({
  fetchActiveSeasonIdOptional: vi.fn(),
  saveAutoScheduleMatches: vi.fn(),
}));
vi.mock('@/services/matches/SchedulingHistoryService', () => ({
  haveTeamsPlayedBefore: vi.fn(),
  fetchSeasonHistoryForTeams: vi.fn(),
}));
vi.mock('@/services/timeslots/teamLoaderUtils', () => ({
  getAllBackToBackTeams: vi.fn(),
}));
vi.mock('@/utils/autoSchedule/validation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/autoSchedule/validation')>();
  return {
    ...actual,
    validateMatchSchedule: vi.fn(
      async (...args: Parameters<typeof actual.validateMatchSchedule>) => {
        await seams.heldValidations.shift();
        return actual.validateMatchSchedule(...args);
      }
    ),
  };
});
vi.mock('@/hooks/scheduling/usePairingGenerator', () => ({
  usePairingGenerator: () => ({
    isGenerating: false,
    generatedPairings: {},
    unmatchedTeamIds: [],
    teamBlockMap: {},
    generateMatchPairings: seams.generate,
  }),
}));
vi.mock('@/hooks/useSeasons', () => ({
  useActiveSeason: () => ({ data: seams.activeSeason }),
}));
vi.mock('@/hooks/teams', () => ({ useTeamsMap: () => ({ teams: {} }) }));
vi.mock('@/hooks/useToast', () => ({ useToast: () => ({ toast: seams.toast }) }));
vi.mock('@/utils/logger', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/logger')>()),
  errorLog: vi.fn(),
  warnLog: vi.fn(),
  scheduleLog: vi.fn(),
}));

import {
  fetchActiveSeasonIdOptional,
  saveAutoScheduleMatches,
} from '@/services/matches/MatchWriteService';
import { haveTeamsPlayedBefore } from '@/services/matches/SchedulingHistoryService';
import { getAllBackToBackTeams } from '@/services/timeslots/teamLoaderUtils';
import { validateMatchSchedule } from '@/utils/autoSchedule/validation';
import { scheduleLog } from '@/utils/logger';

import { useAutoSchedule } from '../index';
import { loadAutoScheduleState } from '../storage';

// ---- Fixtures -----------------------------------------------------------------

const team = (id: string) => ({ id, name: id }) as unknown as Team;
const [A, B, C, D] = ['team-a', 'team-b', 'team-c', 'team-d'].map(team);
const BLOCK = 'Early'; // 6:30 PM, then 7:00 PM

const pairingsOf = (...pairs: [Team, Team][]): TeamPairingMap => ({
  [BLOCK]: pairs.map(([team1, team2]) => ({
    team1,
    team2,
    compatibilityScore: 8,
    hasPlayedBefore: false,
  })),
});
/** Two schedules that share no pairing, so a payload names its schedule. */
const FIRST = pairingsOf([A, B], [C, D]);
const SECOND = pairingsOf([A, C], [B, D]);
const FIRST_PAIRS = ['team-a/team-b', 'team-c/team-d'];
const SECOND_PAIRS = ['team-a/team-c', 'team-b/team-d'];

const pairs = (matches: AutoScheduleMatch[] | null | undefined) =>
  (matches ?? []).map((match) => `${match.team1Id}/${match.team2Id}`);
/** The pairs of the insert with this number, 0 first. */
const insertedPairs = (call = 0) =>
  vi
    .mocked(saveAutoScheduleMatches)
    .mock.calls[call][0].map((row) => `${row.team1_id}/${row.team2_id}`);
const toastCount = (title: string) =>
  seams.toast.mock.calls.filter(([shown]) => shown.title === title).length;
const applyCount = () =>
  vi
    .mocked(scheduleLog)
    .mock.calls.filter(([message]) => String(message).startsWith('Applied schedule:')).length;

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type InsertedRows = Awaited<ReturnType<typeof saveAutoScheduleMatches>>;
const INSERTED = [{ id: 'm1' }] as unknown as InsertedRows;

// ---- Harness ------------------------------------------------------------------

/** Run every promise that is ready, then the renders. Nothing here waits on time. */
const settle = () =>
  act(async () => {
    await new Promise<void>((resolve) => setImmediate(resolve));
  });

/** Step over the 300 ms wait before the draft is written to sessionStorage. */
const passDraftDebounce = async () => {
  await settle();
  act(() => {
    vi.advanceTimersByTime(400);
  });
};

const holdNextValidation = () => {
  const held = deferred();
  seams.heldValidations.push(held.promise);
  return held;
};
const holdNextInsert = () => {
  const held = deferred<InsertedRows>();
  vi.mocked(saveAutoScheduleMatches).mockReturnValueOnce(held.promise);
  return held;
};

/**
 * Hold the next save at one of its two slow steps. In edit mode the held check
 * is the one the page makes; in preview it is the one the save hook makes.
 */
const PHASES = ['validation', 'insert'] as const;
const holdSaveAt = (phase: (typeof PHASES)[number]) => {
  if (phase === 'validation') {
    const held = holdNextValidation();
    return { land: () => held.resolve(), fail: () => held.reject(new Error('lookup down')) };
  }
  const held = holdNextInsert();
  return { land: () => held.resolve(INSERTED), fail: () => held.reject(new Error('db down')) };
};

type Hook = { current: ReturnType<typeof useAutoSchedule> };
type SaveAction = 'handleSaveSchedule' | 'handleSaveGeneratedSchedule';

const generate = async (result: Hook, pairings: TeamPairingMap) => {
  seams.generate.mockResolvedValueOnce({
    pairings,
    unmatchedTeamIds: [],
  } satisfies PairingResult);
  await act(async () => {
    await result.current.handleGenerateClick();
  });
};
const apply = (result: Hook) => {
  act(() => {
    result.current.handleApplySchedule();
  });
};
const setEditMode = async (result: Hook, on: boolean) => {
  act(() => {
    result.current.setIsEditMode(on);
  });
  await settle();
};
/** Save and wait for the answer. */
const save = async (result: Hook, action: SaveAction) => {
  let saved: boolean | undefined;
  await act(async () => {
    saved = await result.current[action]();
  });
  return saved;
};
/**
 * Start a save and leave it at the step that is held. The answer comes back in
 * an object: an async function that returned the bare promise would wait for it.
 */
const startSave = async (result: Hook, action: SaveAction) => {
  let answer!: Promise<boolean>;
  act(() => {
    answer = result.current[action]();
  });
  await settle();
  return { answer };
};

/** The one insert is still the only one, and neither Save button adds another. */
const expectSavedForGood = async (result: Hook) => {
  const unsavedBefore = result.current.hasUnsavedWork;
  const refusedBefore = toastCount('Already saved');
  const answers = [
    await save(result, 'handleSaveSchedule'),
    await save(result, 'handleSaveGeneratedSchedule'),
  ];
  expect(saveAutoScheduleMatches).toHaveBeenCalledTimes(1);
  expect(answers).toEqual([false, false]);
  expect(toastCount('Already saved') - refusedBefore).toBe(2);
  expect(unsavedBefore).toBe(false);
  expect(result.current.hasUnsavedWork).toBe(false);
};

/** Load teams and generate the first schedule. Nothing is applied yet. */
const renderGenerated = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useAutoSchedule(), { wrapper });
  await act(async () => {
    await result.current.handleLoadTeams();
  });
  await generate(result, FIRST);
  return result;
};
/** The first schedule, applied and open for editing. */
const renderEditing = async () => {
  const result = await renderGenerated();
  apply(result);
  await setEditMode(result, true);
  await passDraftDebounce();
  vi.mocked(validateMatchSchedule).mockClear();
  return result;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  sessionStorage.clear();
  seams.heldValidations.length = 0;
  seams.activeSeason = { id: 'season-1' };
  seams.generate.mockReset();
  vi.mocked(saveAutoScheduleMatches).mockReset().mockResolvedValue(INSERTED);
  vi.mocked(fetchActiveSeasonIdOptional).mockReset().mockResolvedValue('season-from-lookup');
  vi.mocked(haveTeamsPlayedBefore).mockReset().mockResolvedValue(false);
  vi.mocked(getAllBackToBackTeams).mockResolvedValue({ [BLOCK]: [A, B, C, D] });
});

afterEach(() => {
  vi.useRealTimers();
});

// ---- Tests --------------------------------------------------------------------

describe('one save at a time', () => {
  it('two edit saves during the first check insert the night once', async () => {
    const result = await renderEditing();
    const check = holdNextValidation();

    const first = await startSave(result, 'handleSaveSchedule');
    const busyDuringCheck = result.current.isSaving;
    const second = await startSave(result, 'handleSaveSchedule');
    check.resolve();
    await settle();

    expect(saveAutoScheduleMatches).toHaveBeenCalledTimes(1);
    expect(toastCount('Matches saved')).toBe(1);
    expect(busyDuringCheck).toBe(true);
    expect(await first.answer).toBe(true);
    expect(await second.answer).toBe(false);
    // The refused press is silent: the first one is still working.
    expect(seams.toast).not.toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'destructive' })
    );
    expect(result.current.isSaving).toBe(false);
  });

  // A lock around the insert alone does not stop this: the first save is
  // finished and unlocked before the second one gets there.
  it('refuses the second save at the door, not at the insert', async () => {
    const result = await renderEditing();
    const firstCheck = holdNextValidation();
    const secondCheck = holdNextValidation();

    const first = await startSave(result, 'handleSaveSchedule');
    const second = await startSave(result, 'handleSaveSchedule');
    const checksForBothPresses = vi.mocked(validateMatchSchedule).mock.calls.length;
    // Only the two presses are held, not the check the first save makes later.
    seams.heldValidations.length = 0;

    firstCheck.resolve();
    await settle();
    expect(saveAutoScheduleMatches).toHaveBeenCalledTimes(1);
    expect(await first.answer).toBe(true);

    secondCheck.resolve();
    await settle();
    expect(saveAutoScheduleMatches).toHaveBeenCalledTimes(1);
    expect(await second.answer).toBe(false);
    expect(checksForBothPresses).toBe(1);
  });

  it('two preview saves in one go apply once and insert once', async () => {
    const result = await renderEditing();
    act(() => {
      result.current.swapTeams('Early-0');
    });
    await setEditMode(result, false);
    const appliedBefore = applyCount();
    const insert = holdNextInsert();

    let first!: Promise<boolean>;
    let second!: Promise<boolean>;
    act(() => {
      first = result.current.handleSaveGeneratedSchedule();
      second = result.current.handleSaveGeneratedSchedule();
    });
    await settle();

    expect(applyCount() - appliedBefore).toBe(1);
    // The refused call did not put the hand edits back over the applied draft.
    expect(await second).toBe(false);
    expect(pairs(result.current.editableMatches)).toEqual(FIRST_PAIRS);

    insert.resolve(INSERTED);
    await settle();
    expect(await first).toBe(true);
    expect(saveAutoScheduleMatches).toHaveBeenCalledTimes(1);
    expect(pairs(result.current.editableMatches)).toEqual(FIRST_PAIRS);
  });

  it.each([
    ['edit, then preview', 'handleSaveSchedule', 'handleSaveGeneratedSchedule'],
    ['preview, then edit', 'handleSaveGeneratedSchedule', 'handleSaveSchedule'],
  ] as const)('%s: the two Save buttons share the lock', async (_name, firstAction, other) => {
    const result = await renderEditing();
    const check = holdNextValidation();

    const first = await startSave(result, firstAction);
    const second = await startSave(result, other);
    check.resolve();
    await settle();

    expect(saveAutoScheduleMatches).toHaveBeenCalledTimes(1);
    expect(await first.answer).toBe(true);
    expect(await second.answer).toBe(false);
  });
});

describe('a save that fails lets go of the lock', () => {
  const failures = {
    'an invalid schedule': async (result: Hook) => {
      act(() => {
        result.current.updateMatchTeam('Early-1', 'team1', 'team-a');
      });
      expect(await save(result, 'handleSaveSchedule')).toBe(false);
      expect(toastCount("Can't save yet")).toBe(1);
      expect(pairs(result.current.editableMatches)).toEqual(['team-a/team-b', 'team-a/team-d']);
      act(() => {
        result.current.updateMatchTeam('Early-1', 'team1', 'team-c');
      });
    },
    'a first check that throws': async (result: Hook) => {
      vi.mocked(validateMatchSchedule).mockRejectedValueOnce(new Error('lookup down'));
      await act(async () => {
        await expect(result.current.handleSaveSchedule()).rejects.toThrow('lookup down');
      });
    },
    'a second check that throws': async (result: Hook) => {
      const check = holdNextValidation();
      const pending = await startSave(result, 'handleSaveSchedule');
      vi.mocked(validateMatchSchedule).mockRejectedValueOnce(new Error('lookup down'));
      check.resolve();
      await settle();
      expect(await pending.answer).toBe(false);
      expect(toastCount("Couldn't save matches")).toBe(1);
    },
    'a season lookup that throws': async (result: Hook) => {
      vi.mocked(fetchActiveSeasonIdOptional).mockRejectedValueOnce(new Error('no answer'));
      expect(await save(result, 'handleSaveSchedule')).toBe(false);
      expect(toastCount("Couldn't save matches")).toBe(1);
    },
    'an insert that throws': async (result: Hook) => {
      vi.mocked(saveAutoScheduleMatches).mockRejectedValueOnce(new Error('db down'));
      expect(await save(result, 'handleSaveSchedule')).toBe(false);
      expect(toastCount("Couldn't save matches")).toBe(1);
      // Only the retry counts below.
      vi.mocked(saveAutoScheduleMatches).mockClear();
    },
  };

  it.each(Object.entries(failures))('%s', async (name, fail) => {
    if (name === 'a season lookup that throws') seams.activeSeason = undefined;
    const result = await renderEditing();

    await fail(result);

    expect(saveAutoScheduleMatches).not.toHaveBeenCalled();
    expect(result.current.isSaving).toBe(false);
    expect(result.current.hasUnsavedWork).toBe(true);
    expect(pairs(result.current.editableMatches)).toEqual(FIRST_PAIRS);
    await passDraftDebounce();
    expect(pairs(loadAutoScheduleState()?.editableMatches)).toEqual(FIRST_PAIRS);

    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    expect(saveAutoScheduleMatches).toHaveBeenCalledTimes(1);
    expect(insertedPairs()).toEqual(FIRST_PAIRS);
  });
});

describe('a saved schedule is not saved again', () => {
  it('refuses both Save buttons, and one held from before the save', async () => {
    const result = await renderEditing();
    const heldFromBefore = {
      edit: result.current.handleSaveSchedule,
      preview: result.current.handleSaveGeneratedSchedule,
    };
    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    expect(result.current.hasUnsavedWork).toBe(false);

    expect(await save(result, 'handleSaveSchedule')).toBe(false);
    expect(await save(result, 'handleSaveGeneratedSchedule')).toBe(false);
    for (const action of Object.values(heldFromBefore)) {
      await act(async () => {
        expect(await action()).toBe(false);
      });
    }

    expect(saveAutoScheduleMatches).toHaveBeenCalledTimes(1);
    expect(toastCount('Already saved')).toBe(4);
  });

  it('a new generation can be saved', async () => {
    const result = await renderEditing();
    await save(result, 'handleSaveSchedule');

    await generate(result, SECOND);

    expect(result.current.hasUnsavedWork).toBe(true);
    expect(await save(result, 'handleSaveGeneratedSchedule')).toBe(true);
    expect(insertedPairs(1)).toEqual(SECOND_PAIRS);
  });

  it('a new application can be saved', async () => {
    const result = await renderEditing();
    await save(result, 'handleSaveSchedule');

    await generate(result, SECOND);
    apply(result);

    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    expect(insertedPairs(1)).toEqual(SECOND_PAIRS);
  });

  it('a generation that failed does not open it again', async () => {
    const result = await renderEditing();
    await save(result, 'handleSaveSchedule');

    // The generator answers null after its own error toast, or it throws.
    seams.generate.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('no pairings'));
    for (let press = 0; press < 2; press += 1) {
      await act(async () => {
        await result.current.handleGenerateClick();
      });
    }

    expect(seams.generate).toHaveBeenCalledTimes(3);
    expect(result.current.hasUnsavedWork).toBe(false);
    expect(await save(result, 'handleSaveSchedule')).toBe(false);
    expect(await save(result, 'handleSaveGeneratedSchedule')).toBe(false);
    expect(saveAutoScheduleMatches).toHaveBeenCalledTimes(1);
  });

  it('an application that was refused does not open it again', async () => {
    const result = await renderEditing();
    await save(result, 'handleSaveSchedule');
    const madeFor = result.current.selectedDate as Date;

    act(() => {
      result.current.setSelectedDate(new Date(madeFor.getTime() + 7 * 24 * 60 * 60 * 1000));
    });
    apply(result);
    expect(toastCount('Schedule is out of date')).toBe(1);
    act(() => {
      result.current.setSelectedDate(madeFor);
    });

    expect(result.current.isEditMode).toBe(true);
    expect(result.current.hasUnsavedWork).toBe(false);
    expect(await save(result, 'handleSaveSchedule')).toBe(false);
    expect(await save(result, 'handleSaveGeneratedSchedule')).toBe(false);
    expect(saveAutoScheduleMatches).toHaveBeenCalledTimes(1);
  });

  it('saving the applied draft leaves later pairings to be saved on their own', async () => {
    const result = await renderEditing();
    await generate(result, SECOND);

    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    expect(insertedPairs(0)).toEqual(FIRST_PAIRS);
    expect(result.current.hasUnsavedWork).toBe(true);
    expect(await save(result, 'handleSaveSchedule')).toBe(false);

    expect(await save(result, 'handleSaveGeneratedSchedule')).toBe(true);
    expect(insertedPairs(1)).toEqual(SECOND_PAIRS);
    expect(result.current.hasUnsavedWork).toBe(false);
    expect(saveAutoScheduleMatches).toHaveBeenCalledTimes(2);
  });

  it('a saved draft that a failed preview save puts back is still refused', async () => {
    const result = await renderEditing();
    await save(result, 'handleSaveSchedule');
    await generate(result, SECOND);

    vi.mocked(saveAutoScheduleMatches).mockRejectedValueOnce(new Error('db down'));
    expect(await save(result, 'handleSaveGeneratedSchedule')).toBe(false);
    expect(pairs(result.current.generatedMatches)).toEqual(FIRST_PAIRS);
    vi.mocked(saveAutoScheduleMatches).mockClear();

    expect(await save(result, 'handleSaveSchedule')).toBe(false);
    expect(saveAutoScheduleMatches).not.toHaveBeenCalled();
    // The pairings that did not land can still be tried again.
    expect(await save(result, 'handleSaveGeneratedSchedule')).toBe(true);
    expect(insertedPairs()).toEqual(SECOND_PAIRS);
  });
});

// "Export to Match Form" and the Edit Mode button both apply the pairings on
// screen. Only Generate makes new pairings, so only Generate opens Save again.
describe('applying the same pairings again', () => {
  it.each([
    ['an edit save', true, 'handleSaveSchedule'],
    ['a save from the Export step', false, 'handleSaveSchedule'],
    ['a preview save', false, 'handleSaveGeneratedSchedule'],
  ] as const)('does not open Save again after %s', async (_name, editing, action) => {
    const result = await renderEditing();
    if (!editing) await setEditMode(result, false);
    expect(await save(result, action)).toBe(true);

    apply(result);

    await expectSavedForGood(result);
  });

  it('does not open Save again after more hand edits', async () => {
    const result = await renderEditing();
    act(() => {
      result.current.swapTeams('Early-0');
    });
    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    act(() => {
      result.current.swapTeams('Early-1');
    });

    apply(result);
    apply(result);
    await setEditMode(result, true);

    await expectSavedForGood(result);
  });

  // The Edit Mode button applies the pairings when no editable match is left.
  it('does not open Save again after every match is removed', async () => {
    const result = await renderEditing();
    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    for (const id of ['Early-0', 'Early-1']) {
      act(() => {
        result.current.removeMatch(id);
      });
    }
    await setEditMode(result, false);
    expect(result.current.editableMatches).toEqual([]);

    apply(result);
    await setEditMode(result, true);

    expect(pairs(result.current.editableMatches)).toEqual(FIRST_PAIRS);
    await expectSavedForGood(result);
  });

  it.each(['handleSaveSchedule', 'handleSaveGeneratedSchedule'] as const)(
    'after a failed %s, it can be saved once',
    async (action) => {
      const result = await renderEditing();
      vi.mocked(saveAutoScheduleMatches).mockRejectedValueOnce(new Error('db down'));
      expect(await save(result, action)).toBe(false);
      vi.mocked(saveAutoScheduleMatches).mockClear();

      apply(result);

      expect(result.current.hasUnsavedWork).toBe(true);
      expect(await save(result, 'handleSaveSchedule')).toBe(true);
      expect(insertedPairs()).toEqual(FIRST_PAIRS);
      await expectSavedForGood(result);
    }
  );

  it('before any save, it can be saved once', async () => {
    const result = await renderGenerated();
    apply(result);
    apply(result);

    expect(result.current.hasUnsavedWork).toBe(true);
    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    await expectSavedForGood(result);
  });

  it('newer pairings that were not in the save can be applied and saved', async () => {
    const result = await renderEditing();
    await generate(result, SECOND);
    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    expect(insertedPairs(0)).toEqual(FIRST_PAIRS);

    apply(result);

    expect(result.current.hasUnsavedWork).toBe(true);
    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    expect(insertedPairs(1)).toEqual(SECOND_PAIRS);
    expect(result.current.hasUnsavedWork).toBe(false);
  });
});

describe.each(PHASES)('work done during the %s of a save', (phase) => {
  it.each(['handleSaveSchedule', 'handleSaveGeneratedSchedule'] as const)(
    'the same pairings applied again during %s are saved with it',
    async (action) => {
      const result = await renderEditing();
      const held = holdSaveAt(phase);
      const pending = await startSave(result, action);

      apply(result);
      held.land();
      await settle();

      expect(await pending.answer).toBe(true);
      expect(insertedPairs()).toEqual(FIRST_PAIRS);
      await expectSavedForGood(result);
    }
  );

  it('the same pairings applied again during a save that fails can be saved once', async () => {
    const result = await renderEditing();
    const held = holdSaveAt(phase);
    const pending = await startSave(result, 'handleSaveGeneratedSchedule');

    apply(result);
    held.fail();
    await settle();

    expect(await pending.answer).toBe(false);
    expect(result.current.hasUnsavedWork).toBe(true);
    vi.mocked(saveAutoScheduleMatches).mockClear();
    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    await expectSavedForGood(result);
  });

  it('keeps an edit, unsaved and in the stored draft', async () => {
    const result = await renderEditing();
    const held = holdSaveAt(phase);
    const pending = await startSave(result, 'handleSaveSchedule');

    act(() => {
      result.current.swapTeams('Early-0');
    });
    held.land();
    await settle();

    expect(await pending.answer).toBe(true);
    expect(insertedPairs()).toEqual(FIRST_PAIRS);
    const edited = ['team-b/team-a', 'team-c/team-d'];
    expect(pairs(result.current.editableMatches)).toEqual(edited);
    expect(result.current.hasUnsavedEdits).toBe(true);
    await passDraftDebounce();
    expect(pairs(loadAutoScheduleState()?.editableMatches)).toEqual(edited);
  });

  // The saved night is what Reset goes back to, so nothing is left to lose.
  it('has no unsaved work once an edit made during it is reset', async () => {
    const result = await renderEditing();
    const held = holdSaveAt(phase);
    const pending = await startSave(result, 'handleSaveSchedule');

    act(() => {
      result.current.swapTeams('Early-0');
    });
    held.land();
    await settle();

    expect(await pending.answer).toBe(true);
    expect(result.current.hasUnsavedEdits).toBe(true);
    expect(result.current.hasUnsavedWork).toBe(true);

    act(() => {
      result.current.resetToGenerated();
    });
    await settle();

    expect(pairs(result.current.editableMatches)).toEqual(FIRST_PAIRS);
    expect(result.current.hasUnsavedEdits).toBe(false);
    expect(result.current.hasUnsavedWork).toBe(false);
  });

  it('keeps a new generation, unsaved and in the stored draft', async () => {
    const result = await renderEditing();
    const held = holdSaveAt(phase);
    const pending = await startSave(result, 'handleSaveSchedule');

    await generate(result, SECOND);
    held.land();
    await settle();

    expect(await pending.answer).toBe(true);
    expect(insertedPairs(0)).toEqual(FIRST_PAIRS);
    expect(result.current.hasUnsavedWork).toBe(true);
    await passDraftDebounce();
    expect(loadAutoScheduleState()?.generatedPairings).toEqual(SECOND);
    expect(await save(result, 'handleSaveGeneratedSchedule')).toBe(true);
    expect(insertedPairs(1)).toEqual(SECOND_PAIRS);
  });

  it('keeps a generation that started before the save', async () => {
    const result = await renderEditing();
    const generation = deferred<PairingResult>();
    seams.generate.mockReturnValueOnce(generation.promise);
    act(() => {
      void result.current.handleGenerateClick();
    });
    const held = holdSaveAt(phase);
    const pending = await startSave(result, 'handleSaveSchedule');

    generation.resolve({ pairings: SECOND, unmatchedTeamIds: [] });
    await settle();
    held.land();
    await settle();

    expect(await pending.answer).toBe(true);
    expect(insertedPairs(0)).toEqual(FIRST_PAIRS);
    expect(result.current.hasUnsavedWork).toBe(true);
    await passDraftDebounce();
    expect(loadAutoScheduleState()?.generatedPairings).toEqual(SECOND);
    expect(await save(result, 'handleSaveGeneratedSchedule')).toBe(true);
    expect(insertedPairs(1)).toEqual(SECOND_PAIRS);
  });

  it('keeps a new application, unsaved and in the stored draft', async () => {
    const result = await renderEditing();
    await generate(result, SECOND);
    const held = holdSaveAt(phase);
    const pending = await startSave(result, 'handleSaveSchedule');

    apply(result);
    held.land();
    await settle();

    expect(await pending.answer).toBe(true);
    expect(insertedPairs(0)).toEqual(FIRST_PAIRS);
    expect(pairs(result.current.generatedMatches)).toEqual(SECOND_PAIRS);
    expect(result.current.hasUnsavedWork).toBe(true);
    await passDraftDebounce();
    expect(pairs(loadAutoScheduleState()?.generatedMatches)).toEqual(SECOND_PAIRS);
    expect(loadAutoScheduleState()?.generatedPairings).toEqual(SECOND);
    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    expect(insertedPairs(1)).toEqual(SECOND_PAIRS);
  });

  it('a preview save that fails does not undo a newer edit', async () => {
    const result = await renderGenerated();
    const held = holdSaveAt(phase);
    const pending = await startSave(result, 'handleSaveGeneratedSchedule');

    await setEditMode(result, true);
    act(() => {
      result.current.swapTeams('Early-0');
    });
    held.fail();
    await settle();

    expect(await pending.answer).toBe(false);
    const edited = ['team-b/team-a', 'team-c/team-d'];
    expect(pairs(result.current.editableMatches)).toEqual(edited);
    expect(result.current.isEditMode).toBe(true);
    await passDraftDebounce();
    expect(pairs(loadAutoScheduleState()?.editableMatches)).toEqual(edited);

    vi.mocked(saveAutoScheduleMatches).mockClear();
    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    expect(insertedPairs()).toEqual(edited);
  });

  it('a preview save that fails does not undo a newer application', async () => {
    const result = await renderGenerated();
    const held = holdSaveAt(phase);
    const pending = await startSave(result, 'handleSaveGeneratedSchedule');

    await generate(result, SECOND);
    apply(result);
    held.fail();
    await settle();

    expect(await pending.answer).toBe(false);
    expect(pairs(result.current.generatedMatches)).toEqual(SECOND_PAIRS);
    await passDraftDebounce();
    expect(pairs(loadAutoScheduleState()?.generatedMatches)).toEqual(SECOND_PAIRS);

    vi.mocked(saveAutoScheduleMatches).mockClear();
    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    expect(insertedPairs()).toEqual(SECOND_PAIRS);
  });

  it('a preview save that fails keeps a newer generation, and the saved draft stays refused', async () => {
    const result = await renderEditing();
    await save(result, 'handleSaveSchedule');
    await generate(result, pairingsOf([A, D], [B, C]));
    const held = holdSaveAt(phase);
    const pending = await startSave(result, 'handleSaveGeneratedSchedule');

    await generate(result, SECOND);
    held.fail();
    await settle();

    expect(await pending.answer).toBe(false);
    expect(pairs(result.current.generatedMatches)).toEqual(FIRST_PAIRS);
    vi.mocked(saveAutoScheduleMatches).mockClear();
    expect(await save(result, 'handleSaveSchedule')).toBe(false);
    expect(saveAutoScheduleMatches).not.toHaveBeenCalled();
    expect(await save(result, 'handleSaveGeneratedSchedule')).toBe(true);
    expect(insertedPairs()).toEqual(SECOND_PAIRS);
  });
});

describe('what a save writes, and what it refuses', () => {
  it('clears the stored draft when nothing changed during the save', async () => {
    const result = await renderEditing();
    act(() => {
      result.current.swapTeams('Early-0');
    });
    await passDraftDebounce();
    expect(loadAutoScheduleState()).not.toBeNull();

    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    await passDraftDebounce();

    expect(result.current.hasUnsavedWork).toBe(false);
    expect(loadAutoScheduleState()).toBeNull();
  });

  it('writes the season, block type and courts numbered per timeslot', async () => {
    const result = await renderGenerated();
    await generate(result, pairingsOf([A, B], [C, D], [A, C], [B, D]));

    expect(await save(result, 'handleSaveGeneratedSchedule')).toBe(true);

    const rows = vi.mocked(saveAutoScheduleMatches).mock.calls[0][0];
    const timeslot = (row: (typeof rows)[number]) =>
      (row.metadata as { timeslot: string }).timeslot;
    expect(rows.map((row) => [timeslot(row), row.location])).toEqual([
      ['6:30 PM', 'Court 1'],
      ['6:30 PM', 'Court 2'],
      ['7:00 PM', 'Court 1'],
      ['7:00 PM', 'Court 2'],
    ]);
    for (const row of rows) {
      expect(row.season_id).toBe('season-1');
      expect(row.metadata).toMatchObject({ blockType: 'primary', dualMatchMode: true });
    }
    expect(fetchActiveSeasonIdOptional).not.toHaveBeenCalled();
  });

  it('looks the season up when the page has none yet', async () => {
    seams.activeSeason = undefined;
    const result = await renderGenerated();

    expect(await save(result, 'handleSaveGeneratedSchedule')).toBe(true);

    const rows = vi.mocked(saveAutoScheduleMatches).mock.calls[0][0];
    expect(rows.map((row) => row.season_id)).toEqual(['season-from-lookup', 'season-from-lookup']);
  });

  it('warns about rematches and still saves', async () => {
    vi.mocked(haveTeamsPlayedBefore).mockResolvedValue(true);
    const result = await renderGenerated();

    expect(await save(result, 'handleSaveGeneratedSchedule')).toBe(true);

    expect(seams.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Heads up: rematch',
        description: '2 matches involve teams that have already played this season.',
      })
    );
    expect(saveAutoScheduleMatches).toHaveBeenCalledTimes(1);
  });

  it('refuses an emptied schedule and a moved date, then saves when put right', async () => {
    const result = await renderEditing();
    for (const id of ['Early-0', 'Early-1']) {
      act(() => {
        result.current.removeMatch(id);
      });
    }
    expect(await save(result, 'handleSaveSchedule')).toBe(false);
    expect(toastCount('Nothing to save')).toBe(1);
    act(() => {
      result.current.resetToGenerated();
    });

    const madeFor = result.current.selectedDate as Date;
    act(() => {
      result.current.setSelectedDate(new Date(madeFor.getTime() + 7 * 24 * 60 * 60 * 1000));
    });
    expect(await save(result, 'handleSaveSchedule')).toBe(false);
    expect(toastCount('Schedule is out of date')).toBe(1);
    expect(saveAutoScheduleMatches).not.toHaveBeenCalled();

    act(() => {
      result.current.setSelectedDate(madeFor);
    });
    expect(await save(result, 'handleSaveSchedule')).toBe(true);
    expect(insertedPairs()).toEqual(FIRST_PAIRS);
  });
});
