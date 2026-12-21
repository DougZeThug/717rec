import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Team } from '@/types';
import type { PairingResult, TeamPairingMap, TimeBlockTeamsMap } from '@/types/autoSchedule';

/**
 * Integration test for the REAL auto-schedule generate -> apply -> edit -> conflict
 * -> corrective-edit loop.
 *
 * Only the external data seams are mocked (Supabase-backed team loading, the pairing
 * algorithm, season/team query hooks, toast, logger, sessionStorage persistence, and the
 * rematch history lookup). The pieces under test stay REAL:
 *   - useAutoSchedule (orchestrator)
 *   - useEditableMatches (edit ops + async validation effect)
 *   - validateMatchSchedule / findTeamConflicts (validateMatchSchedule is wrapped in a
 *     spy that still runs the real code, so the test can see what it was called with)
 *
 * The loop exercised end-to-end:
 *   1. load teams (mocked loader) -> generate (mocked algorithm) -> apply (REAL conversion)
 *      produces a deterministic set of editableMatches with no conflicts -> isValid === true.
 *   2. edit that double-books one team into two matches at the SAME timeslot
 *      -> validation.isValid === false with a real 'duplicate-team' error.
 *   3. corrective edit (move that team's match to a different timeslot)
 *      -> validation returns to isValid === true.
 */

// ---- Deterministic fixtures ---------------------------------------------------

const TEAM_A: Team = { id: 'team-a', name: 'Team A' } as unknown as Team;
const TEAM_B: Team = { id: 'team-b', name: 'Team B' } as unknown as Team;
const TEAM_C: Team = { id: 'team-c', name: 'Team C' } as unknown as Team;
const TEAM_D: Team = { id: 'team-d', name: 'Team D' } as unknown as Team;

// Two matches, both in the SINGLE block "Early" so the block map is consistent and the
// cross-block defensive validation inside handleApplySchedule passes trivially.
const BLOCK = 'Early';
// Applying a schedule resolves the block name to the block's real start time, so every
// timeslot the rest of this test sees is a clock time, never a block name.
const BLOCK_TIME = '6:30 PM';
const OTHER_BLOCK_TIME = '8:30 PM';
// The second half of the Early pair, where the block's second round belongs.
const BLOCK_SECOND_TIME = '7:00 PM';

const LOADED_TEAMS: TimeBlockTeamsMap = {
  [BLOCK]: [TEAM_A, TEAM_B, TEAM_C, TEAM_D],
};

const GENERATED_PAIRINGS: TeamPairingMap = {
  [BLOCK]: [
    { team1: TEAM_A, team2: TEAM_B, compatibilityScore: 8, hasPlayedBefore: false },
    { team1: TEAM_C, team2: TEAM_D, compatibilityScore: 8, hasPlayedBefore: false },
  ],
};

// ---- External seam mocks (must precede import of the hook under test) ----------

// Rematch async check: deterministic, never hits Supabase.
vi.mock('@/services/matches/SchedulingHistoryService', () => ({
  haveTeamsPlayedBefore: vi.fn().mockResolvedValue(false),
  fetchSeasonHistoryForTeams: vi.fn().mockResolvedValue([]),
}));

// Real validation, wrapped so the tests can read the arguments it receives.
vi.mock('@/utils/autoSchedule/validation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/autoSchedule/validation')>();
  return { ...actual, validateMatchSchedule: vi.fn(actual.validateMatchSchedule) };
});

// sessionStorage persistence: no-ops / passthrough (mirrors useAutoScheduleState.test.ts).
vi.mock('../storage', () => ({
  loadAutoScheduleState: () => null,
  saveAutoScheduleState: vi.fn(),
  clearAutoScheduleState: vi.fn(),
  deserializeMatches: (matches: unknown) => matches,
}));

// Team loader seam (Supabase-backed) -> known teams for the block.
vi.mock('@/services/timeslots/teamLoaderUtils', () => ({
  getAllBackToBackTeams: vi.fn().mockResolvedValue({ Early: [] }),
  getTeamsByBackToBackPair: vi.fn().mockResolvedValue([]),
}));

// Pairing algorithm seam -> known pairings, no algorithm/network work.
const mockGenerateMatchPairings = vi.fn();
vi.mock('@/hooks/scheduling/usePairingGenerator', () => ({
  usePairingGenerator: () => ({
    isGenerating: false,
    generatedPairings: {},
    unmatchedTeamIds: [],
    teamBlockMap: {},
    generateMatchPairings: mockGenerateMatchPairings,
  }),
}));

// Season / teams query hooks.
vi.mock('@/hooks/useSeasons', () => ({
  useActiveSeason: () => ({ data: { id: 'season-1' } }),
}));
vi.mock('@/hooks/teams', () => ({
  useTeamsMap: () => ({ teams: {} }),
}));

// Toast + logger as no-op spies.
const mockToast = vi.fn();
const mockSaveMatches = vi.fn();

vi.mock('../useAutoScheduleSave', () => ({
  useAutoScheduleSave: () => ({ saveMatches: mockSaveMatches, isSaving: false }),
}));

vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ toast: mockToast }),
}));
vi.mock('@/utils/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/logger')>();
  // Keep the real module shape (many logger exports are referenced deep in the call
  // graph) but silence the console-writing helpers we care about.
  return {
    ...actual,
    log: vi.fn(),
    errorLog: vi.fn(),
    warnLog: vi.fn(),
    debugLog: vi.fn(),
    dbLog: vi.fn(),
    scheduleLog: vi.fn(),
    successLog: vi.fn(),
  };
});

import { haveTeamsPlayedBefore } from '@/services/matches/SchedulingHistoryService';
import { getAllBackToBackTeams } from '@/services/timeslots/teamLoaderUtils';
import { validateMatchSchedule } from '@/utils/autoSchedule/validation';

import { useAutoSchedule } from '../index';
import { saveAutoScheduleState } from '../storage';

// ---- Test harness -------------------------------------------------------------

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
};

/**
 * Drive load -> generate -> apply so editableMatches + edit mode are populated with
 * the two deterministic, conflict-free matches.
 */
async function renderReadyToEdit() {
  vi.mocked(getAllBackToBackTeams).mockResolvedValue(LOADED_TEAMS);
  mockGenerateMatchPairings.mockResolvedValue({
    pairings: GENERATED_PAIRINGS,
    unmatchedTeamIds: [],
  } satisfies PairingResult);

  const { result } = renderHook(() => useAutoSchedule(), { wrapper: createWrapper() });

  // 1. Load teams (mocked loader populates timeBlockTeams -> teamBlockMap).
  await act(async () => {
    await result.current.handleLoadTeams();
  });

  // 2. Generate pairings (mocked algorithm populates generatedPairings state).
  await act(async () => {
    await result.current.handleGenerateClick();
  });

  await waitFor(() => {
    expect(mockGenerateMatchPairings).toHaveBeenCalled();
  });

  // 3. Apply -> REAL pairing->match conversion sets generatedMatches + editableMatches.
  act(() => {
    result.current.handleApplySchedule();
  });

  await waitFor(() => {
    expect(result.current.editableMatches).toHaveLength(2);
  });

  // Enter edit mode so useEditableMatches runs its validation effect.
  act(() => {
    result.current.setIsEditMode(true);
  });

  return result;
}

// ---- Tests --------------------------------------------------------------------

describe('auto-schedule generate -> conflict -> edit loop (integration)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('generate+apply yields a conflict-free schedule that validates as isValid=true', async () => {
    const result = await renderReadyToEdit();

    // The applied schedule matches the deterministic pairings exactly.
    const timeslots = result.current.editableMatches.map((m) => m.timeslot);
    expect(timeslots).toEqual([BLOCK_TIME, BLOCK_TIME]);
    expect(result.current.editableMatches.map((m) => m.team1Id)).toEqual(['team-a', 'team-c']);

    // REAL async validation effect settles to a clean, valid result.
    await waitFor(() => {
      expect(result.current.validation).not.toBeNull();
      expect(result.current.validation?.isValid).toBe(true);
    });
    expect(result.current.validation?.errors).toHaveLength(0);
  });

  it('edit that double-books a team at one timeslot surfaces a real duplicate-team conflict, and a corrective edit clears it', async () => {
    const result = await renderReadyToEdit();

    // Baseline: clean and valid.
    await waitFor(() => {
      expect(result.current.validation?.isValid).toBe(true);
    });

    // The two matches are: match "Early-0" (A vs B) and "Early-1" (C vs D), both at "Early".
    const matchToEdit = result.current.editableMatches[1]; // Early-1 (C vs D)
    expect(matchToEdit.id).toBe('Early-1');

    // ---- EDIT: double-book team-a into the second match at the SAME timeslot ("Early").
    // Now team-a is in both Early-0 and Early-1 at "Early" -> duplicate-team conflict.
    act(() => {
      result.current.updateMatchTeam(matchToEdit.id, 'team1', 'team-a');
    });

    // hasUnsavedEdits reflects the divergence from the generated schedule.
    await waitFor(() => {
      expect(result.current.hasUnsavedEdits).toBe(true);
    });

    // REAL validation recomputes (async effect) and reports the conflict.
    await waitFor(() => {
      expect(result.current.validation?.isValid).toBe(false);
    });

    const duplicateErrors = (result.current.validation?.errors ?? []).filter(
      (e) => e.type === 'duplicate-team'
    );
    // findTeamConflicts pushes one error per matchId involved in the conflict (2 here).
    expect(duplicateErrors.length).toBeGreaterThanOrEqual(2);
    expect(duplicateErrors.map((e) => e.matchId).sort()).toEqual(['Early-0', 'Early-1']);
    expect(duplicateErrors[0].message).toContain(BLOCK_TIME);
    expect(duplicateErrors[0].severity).toBe('error');

    // ---- CORRECTIVE EDIT: move the double-booked match to a different timeslot.
    // team-a is now at 6:30 PM (Early-0) and 8:30 PM (Early-1) -> no same-timeslot conflict.
    act(() => {
      result.current.updateMatchTimeslot(matchToEdit.id, OTHER_BLOCK_TIME);
    });

    // REAL validation recomputes and returns to valid.
    await waitFor(() => {
      expect(result.current.validation?.isValid).toBe(true);
    });
    expect(
      (result.current.validation?.errors ?? []).filter((e) => e.type === 'duplicate-team')
    ).toHaveLength(0);
  });
  // The rematch check reads this season's history through the function the hook
  // hands to validateMatchSchedule. MatchHistoryService has a same-named function
  // with the same signature (any season, and it throws), so only these identity
  // checks catch a wrong import. One test per call site in useEditableMatches.
  it('"Reset" puts the generated schedule back after a hand edit', async () => {
    const result = await renderReadyToEdit();
    const matchToEdit = result.current.editableMatches[1];

    act(() => {
      result.current.updateMatchTeam(matchToEdit.id, 'team1', 'team-a');
    });
    await waitFor(() => {
      expect(result.current.hasUnsavedEdits).toBe(true);
    });

    act(() => {
      result.current.resetToGenerated();
    });

    await waitFor(() => {
      expect(result.current.hasUnsavedEdits).toBe(false);
    });
    expect(result.current.editableMatches[1].team1Id).toBe('team-c');
  });

  describe('rematch history function', () => {
    it('the edit-mode validation effect passes the SchedulingHistoryService lookup', async () => {
      const result = await renderReadyToEdit();
      await waitFor(() => {
        expect(result.current.validation?.isValid).toBe(true);
      });

      expect(validateMatchSchedule).toHaveBeenCalledWith(
        result.current.editableMatches,
        haveTeamsPlayedBefore
      );
      // And the real validation used it for each pairing.
      expect(haveTeamsPlayedBefore).toHaveBeenCalledWith('team-a', 'team-b');
      expect(haveTeamsPlayedBefore).toHaveBeenCalledWith('team-c', 'team-d');
    });

    it('the check before an edit-mode save passes the SchedulingHistoryService lookup', async () => {
      mockSaveMatches.mockResolvedValue(true);
      const result = await renderReadyToEdit();
      await waitFor(() => {
        expect(result.current.validation?.isValid).toBe(true);
      });
      // Forget the effect's call: the first call after this is the save's own check.
      vi.mocked(validateMatchSchedule).mockClear();

      await act(async () => {
        await result.current.handleSaveSchedule();
      });

      expect(validateMatchSchedule).toHaveBeenNthCalledWith(
        1,
        result.current.editableMatches,
        haveTeamsPlayedBefore
      );
    });
  });

  it("a block's two rounds spread over its two slots and validate clean", async () => {
    vi.mocked(getAllBackToBackTeams).mockResolvedValue(LOADED_TEAMS);
    // What blossom really returns for one block: two rounds, so every team plays twice.
    mockGenerateMatchPairings.mockResolvedValue({
      pairings: {
        [BLOCK]: [
          { team1: TEAM_A, team2: TEAM_B, compatibilityScore: 8, hasPlayedBefore: false },
          { team1: TEAM_C, team2: TEAM_D, compatibilityScore: 8, hasPlayedBefore: false },
          { team1: TEAM_A, team2: TEAM_C, compatibilityScore: 8, hasPlayedBefore: false },
          { team1: TEAM_B, team2: TEAM_D, compatibilityScore: 8, hasPlayedBefore: false },
        ],
      } as TeamPairingMap,
      unmatchedTeamIds: [],
    } satisfies PairingResult);

    const { result } = renderHook(() => useAutoSchedule(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.handleLoadTeams();
    });
    await act(async () => {
      await result.current.handleGenerateClick();
    });
    await waitFor(() => {
      expect(mockGenerateMatchPairings).toHaveBeenCalled();
    });
    act(() => {
      result.current.handleApplySchedule();
    });
    await waitFor(() => {
      expect(result.current.editableMatches).toHaveLength(4);
    });
    act(() => {
      result.current.setIsEditMode(true);
    });

    expect(result.current.editableMatches.map((m) => m.timeslot)).toEqual([
      BLOCK_TIME,
      BLOCK_TIME,
      BLOCK_SECOND_TIME,
      BLOCK_SECOND_TIME,
    ]);

    // REAL validation: no team is booked twice at one time, so the save is not refused.
    await waitFor(() => {
      expect(result.current.validation).not.toBeNull();
      expect(result.current.validation?.isValid).toBe(true);
    });
  });

  // UX audit A-06 follow-up: Save is now offered on the Matches tab in preview
  // mode, before "Export to Match Form" has been pressed. At that point the
  // pairings exist but generatedMatches is still null, so saveSchedule has to
  // convert them itself rather than refusing with "No Matches to Save".
  it('saves straight from generated pairings, without applying first', async () => {
    vi.mocked(getAllBackToBackTeams).mockResolvedValue(LOADED_TEAMS);
    mockGenerateMatchPairings.mockResolvedValue({
      pairings: GENERATED_PAIRINGS,
      unmatchedTeamIds: [],
    } satisfies PairingResult);
    mockSaveMatches.mockResolvedValue(true);

    const { result } = renderHook(() => useAutoSchedule(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.handleLoadTeams();
    });
    await act(async () => {
      await result.current.handleGenerateClick();
    });

    // Deliberately no handleApplySchedule() here.
    expect(result.current.generatedMatches ?? []).toHaveLength(0);

    await act(async () => {
      await result.current.handleSaveGeneratedSchedule();
    });

    expect(mockSaveMatches).toHaveBeenCalledTimes(1);
    const [savedMatches] = mockSaveMatches.mock.calls[0];
    expect(savedMatches).toHaveLength(2);
  });

  // Generating new pairings does not clear an applied draft, so saving the
  // applied set from the Matches tab would silently write the older schedule.
  it('saves the pairings on screen, not an older applied draft', async () => {
    vi.mocked(getAllBackToBackTeams).mockResolvedValue(LOADED_TEAMS);
    mockGenerateMatchPairings.mockResolvedValue({
      pairings: GENERATED_PAIRINGS,
      unmatchedTeamIds: [],
    } satisfies PairingResult);
    mockSaveMatches.mockResolvedValue(true);

    const { result } = renderHook(() => useAutoSchedule(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.handleLoadTeams();
    });
    await act(async () => {
      await result.current.handleGenerateClick();
    });
    // Apply once, leaving a draft in state.
    act(() => {
      result.current.handleApplySchedule();
    });
    expect(result.current.generatedMatches).toHaveLength(2);

    // Regenerate with a different pairing set; the applied draft is untouched.
    mockGenerateMatchPairings.mockResolvedValue({
      pairings: { [BLOCK]: [GENERATED_PAIRINGS[BLOCK][0]] },
      unmatchedTeamIds: [],
    } satisfies PairingResult);
    await act(async () => {
      await result.current.handleGenerateClick();
    });

    await act(async () => {
      await result.current.handleSaveGeneratedSchedule();
    });

    // One match, from the regenerated pairings — not the two-match stale draft.
    const [savedMatches] = mockSaveMatches.mock.calls[0];
    expect(savedMatches).toHaveLength(1);
  });

  // The preview save converts the pairings on screen, and converting overwrites
  // the editable copy. Doing that before the write is attempted meant a failed
  // write threw the admin's hand edits away with nothing written in their place.
  describe('when the preview save fails', () => {
    const editThenLeaveEditMode = async () => {
      const result = await renderReadyToEdit();

      const matchToEdit = result.current.editableMatches[1];
      act(() => {
        result.current.updateMatchTeam(matchToEdit.id, 'team1', 'team-a');
      });
      await waitFor(() => {
        expect(result.current.editableMatches[1].team1Id).toBe('team-a');
      });

      // The preview Save only renders outside edit mode, so this is the path.
      act(() => {
        result.current.setIsEditMode(false);
      });

      return result;
    };

    it('keeps the hand edits when the write does not land', async () => {
      mockSaveMatches.mockResolvedValue(false);
      const result = await editThenLeaveEditMode();

      let saved: boolean | undefined;
      await act(async () => {
        saved = await result.current.handleSaveGeneratedSchedule();
      });

      expect(saved).toBe(false);
      expect(mockSaveMatches).toHaveBeenCalledTimes(1);
      // The edit is still there to try again with.
      expect(result.current.editableMatches[1].team1Id).toBe('team-a');
    });

    it('re-baselines as before when the write does land', async () => {
      mockSaveMatches.mockResolvedValue(true);
      const result = await editThenLeaveEditMode();

      await act(async () => {
        await result.current.handleSaveGeneratedSchedule();
      });

      // What was written is the converted pairings, so the editable copy is
      // re-baselined onto them — the edit is gone because it was saved over,
      // which is the existing contract and must not change.
      expect(result.current.editableMatches[1].team1Id).toBe('team-c');
    });
  });

  it('refuses to save when there are no pairings to convert', async () => {
    vi.mocked(getAllBackToBackTeams).mockResolvedValue(LOADED_TEAMS);
    mockSaveMatches.mockResolvedValue(true);

    const { result } = renderHook(() => useAutoSchedule(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.handleLoadTeams();
    });

    // Never generated, so applySchedule has nothing to convert. It explains
    // why itself; the save must not reach the database.
    let saved: boolean | undefined;
    await act(async () => {
      saved = await result.current.handleSaveGeneratedSchedule();
    });

    expect(saved).toBe(false);
    expect(mockSaveMatches).not.toHaveBeenCalled();
  });

  // UX audit A-07: the hand-rolled beforeunload only noticed edits made in edit
  // mode, so a schedule that was generated and never saved went silently.
  describe('unsaved work', () => {
    it('reports nothing before a schedule exists', async () => {
      vi.mocked(getAllBackToBackTeams).mockResolvedValue(LOADED_TEAMS);
      const { result } = renderHook(() => useAutoSchedule(), { wrapper: createWrapper() });

      await act(async () => {
        await result.current.handleLoadTeams();
      });

      expect(result.current.hasUnsavedWork).toBe(false);
    });

    it('reports a generated schedule that has never been saved', async () => {
      const result = await renderReadyToEdit();

      expect(result.current.hasUnsavedEdits).toBe(false);
      expect(result.current.hasUnsavedWork).toBe(true);
    });

    it('stops reporting once the schedule is saved', async () => {
      mockSaveMatches.mockResolvedValue(true);
      const result = await renderReadyToEdit();

      await act(async () => {
        await result.current.handleSaveSchedule();
      });

      await waitFor(() => expect(result.current.hasUnsavedWork).toBe(false));
    });

    it('keeps reporting when the save fails', async () => {
      mockSaveMatches.mockResolvedValue(false);
      const result = await renderReadyToEdit();

      await act(async () => {
        await result.current.handleSaveSchedule();
      });

      expect(result.current.hasUnsavedWork).toBe(true);
    });

    // A save in edit mode used to leave `generatedMatches` holding the pre-edit
    // copy, so the diff against it never closed: the amber alert stayed up, the
    // guards stayed armed, and Save stayed enabled — a second press wrote the
    // whole night a second time.
    it('settles after a save that followed a real edit', async () => {
      mockSaveMatches.mockResolvedValue(true);
      const result = await renderReadyToEdit();

      const matchToEdit = result.current.editableMatches[1];
      act(() => {
        result.current.updateMatchTimeslot(matchToEdit.id, OTHER_BLOCK_TIME);
      });

      await waitFor(() => expect(result.current.hasUnsavedEdits).toBe(true));

      await act(async () => {
        await result.current.handleSaveSchedule();
      });

      expect(mockSaveMatches).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(result.current.hasUnsavedEdits).toBe(false));
      expect(result.current.hasUnsavedWork).toBe(false);
    });

    // `saveAutoScheduleMatches` only inserts. Editing again after a save made
    // the diff open, which re-enabled Save, and a second press inserted the
    // whole night a second time, on top of the first.
    it('refuses a second save after more edits, so the night is not inserted twice', async () => {
      mockSaveMatches.mockResolvedValue(true);
      const result = await renderReadyToEdit();

      const first = result.current.editableMatches[1];
      act(() => {
        result.current.updateMatchTimeslot(first.id, OTHER_BLOCK_TIME);
      });
      await waitFor(() => expect(result.current.hasUnsavedEdits).toBe(true));
      await act(async () => {
        await result.current.handleSaveSchedule();
      });
      await waitFor(() => expect(result.current.hasUnsavedEdits).toBe(false));

      // Edit again, then press Save again.
      act(() => {
        result.current.updateMatchTimeslot(first.id, BLOCK_SECOND_TIME);
      });
      await waitFor(() => expect(result.current.hasUnsavedEdits).toBe(true));

      let saved: boolean | undefined;
      await act(async () => {
        saved = await result.current.handleSaveSchedule();
      });

      expect(saved).toBe(false);
      expect(mockSaveMatches).toHaveBeenCalledTimes(1);
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Already saved', variant: 'destructive' })
      );
    });

    it('refuses a second preview save of the same schedule', async () => {
      mockSaveMatches.mockResolvedValue(true);
      const result = await renderReadyToEdit();
      act(() => {
        result.current.setIsEditMode(false);
      });

      await act(async () => {
        await result.current.handleSaveGeneratedSchedule();
      });
      let saved: boolean | undefined;
      await act(async () => {
        saved = await result.current.handleSaveGeneratedSchedule();
      });

      expect(saved).toBe(false);
      expect(mockSaveMatches).toHaveBeenCalledTimes(1);
    });

    // The save clears the stored draft. The re-baseline right after it is a
    // state change, and state changes are written to sessionStorage 300 ms
    // later. That write used to put the saved night back under the cleared key,
    // so an admin who came back saw it as unsaved work, and a Save after an
    // edit inserted the whole night a second time.
    it('does not write the saved schedule back to storage after the save', async () => {
      mockSaveMatches.mockResolvedValue(true);
      const result = await renderReadyToEdit();

      const matchToEdit = result.current.editableMatches[1];
      act(() => {
        result.current.updateMatchTimeslot(matchToEdit.id, OTHER_BLOCK_TIME);
      });
      await waitFor(() => expect(result.current.hasUnsavedEdits).toBe(true));
      // Let the edit's own write land, so only writes after the save are counted.
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 350));
      });
      vi.mocked(saveAutoScheduleState).mockClear();

      await act(async () => {
        await result.current.handleSaveSchedule();
      });
      await waitFor(() => expect(result.current.hasUnsavedEdits).toBe(false));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 350));
      });

      expect(mockSaveMatches).toHaveBeenCalledTimes(1);
      expect(saveAutoScheduleState).not.toHaveBeenCalled();
    });

    // The controls stay live while a save is in flight. An edit made then is
    // not in the database, so its draft write must survive the save.
    it('keeps an edit made while the save is in flight in the stored draft', async () => {
      let finishSave: (saved: boolean) => void = vi.fn();
      mockSaveMatches.mockReturnValue(
        new Promise<boolean>((resolve) => {
          finishSave = resolve;
        })
      );
      const result = await renderReadyToEdit();
      const [first, second] = result.current.editableMatches;

      act(() => {
        result.current.updateMatchTimeslot(second.id, OTHER_BLOCK_TIME);
      });
      await waitFor(() => expect(result.current.hasUnsavedEdits).toBe(true));

      let savePromise: Promise<boolean> = Promise.resolve(false);
      act(() => {
        savePromise = result.current.handleSaveSchedule();
      });
      await waitFor(() => expect(mockSaveMatches).toHaveBeenCalledTimes(1));

      // Edit again while the write is still pending.
      act(() => {
        result.current.swapTeams(first.id);
      });
      vi.mocked(saveAutoScheduleState).mockClear();

      await act(async () => {
        finishSave(true);
        await savePromise;
      });
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 350));
      });

      expect(result.current.hasUnsavedEdits).toBe(true);
      expect(saveAutoScheduleState).toHaveBeenCalled();
    });

    // Generate stays enabled while a save is in flight. The late save must not
    // mark the new schedule as saved, or its own save is refused.
    it('does not mark a schedule generated during the save as saved', async () => {
      let finishSave: (saved: boolean) => void = vi.fn();
      mockSaveMatches.mockReturnValueOnce(
        new Promise<boolean>((resolve) => {
          finishSave = resolve;
        })
      );
      const result = await renderReadyToEdit();
      act(() => {
        result.current.setIsEditMode(false);
      });

      let savePromise: Promise<boolean> = Promise.resolve(false);
      act(() => {
        savePromise = result.current.handleSaveGeneratedSchedule();
      });
      await waitFor(() => expect(mockSaveMatches).toHaveBeenCalledTimes(1));

      await act(async () => {
        await result.current.handleGenerateClick();
      });
      await act(async () => {
        finishSave(true);
        await savePromise;
      });

      mockSaveMatches.mockResolvedValue(true);
      let saved: boolean | undefined;
      await act(async () => {
        saved = await result.current.handleSaveGeneratedSchedule();
      });

      expect(saved).toBe(true);
      expect(mockSaveMatches).toHaveBeenCalledTimes(2);
    });

    // Leaving edit mode on save looked tidy and reopened the same hole from the
    // other side. The preview renders generatedPairings, which editing never
    // touches, and the tab only offers "Save Schedule to Database" while edit
    // mode is off. So dropping out of edit mode would show the admin their
    // pre-edit schedule and hand them a button that re-applies those stale
    // pairings — writing the unedited night on top of the edited one just
    // saved. Re-baselining generatedMatches is what settles the flags; staying
    // in edit mode is what keeps that second path out of reach.
    it('stays in edit mode after saving, so the stale preview cannot be saved over it', async () => {
      mockSaveMatches.mockResolvedValue(true);
      const result = await renderReadyToEdit();

      const matchToEdit = result.current.editableMatches[1];
      act(() => {
        result.current.updateMatchTimeslot(matchToEdit.id, OTHER_BLOCK_TIME);
      });
      await waitFor(() => expect(result.current.hasUnsavedEdits).toBe(true));

      await act(async () => {
        await result.current.handleSaveSchedule();
      });

      expect(result.current.isEditMode).toBe(true);
      await waitFor(() => expect(result.current.hasUnsavedEdits).toBe(false));

      // And what was written is the edit, not the pairing it came from.
      const [savedMatches] = mockSaveMatches.mock.calls[0];
      expect(
        (savedMatches as { id: string; timeslot: string }[]).find((m) => m.id === matchToEdit.id)
          ?.timeslot
      ).toBe(OTHER_BLOCK_TIME);
    });

    // Removing every match in edit mode used to leave `editableMatches` empty,
    // and the save picker fell through to the pre-edit `generatedMatches` — so
    // Save wrote the night the admin had just cleared, and reported it as a
    // success. `saveAutoScheduleMatches` only inserts, so an empty save can
    // never mean "delete the night": it has to be refused.
    it('refuses to save when the admin has removed every match in edit mode', async () => {
      mockSaveMatches.mockResolvedValue(true);
      const result = await renderReadyToEdit();

      // One act() per removal: removeMatch closes over the editable list as it
      // was rendered, so the second call has to read the re-rendered handler.
      const [first, second] = result.current.editableMatches;
      act(() => {
        result.current.removeMatch(first.id);
      });
      act(() => {
        result.current.removeMatch(second.id);
      });

      await waitFor(() => expect(result.current.editableMatches).toHaveLength(0));

      let saved: boolean | undefined;
      await act(async () => {
        saved = await result.current.handleSaveSchedule();
      });

      expect(saved).toBe(false);
      expect(mockSaveMatches).not.toHaveBeenCalled();
      expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Nothing to save' }));

      // The screen still differs from the database, so the tab keeps offering
      // Reset next to the refused Save rather than calling the night settled.
      expect(result.current.hasUnsavedEdits).toBe(true);
    });

    it('reports again after a saved schedule is applied afresh', async () => {
      mockSaveMatches.mockResolvedValue(true);
      const result = await renderReadyToEdit();

      await act(async () => {
        await result.current.handleSaveSchedule();
      });
      await waitFor(() => expect(result.current.hasUnsavedWork).toBe(false));

      act(() => {
        result.current.handleApplySchedule();
      });

      expect(result.current.hasUnsavedWork).toBe(true);
    });
  });

  // Every match carries the date it was applied for, but the save writes them
  // all on the date the picker shows now. Moving the picker after applying
  // used to write one night's pairings onto another.
  describe('saving after the date has moved', () => {
    // Noon, so no daylight-saving change can move the day.
    const daysAfter = (date: Date, days: number) =>
      new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);

    const saveNow = async (result: Awaited<ReturnType<typeof renderReadyToEdit>>) => {
      let saved: boolean | undefined;
      await act(async () => {
        saved = await result.current.handleSaveSchedule();
      });
      return saved;
    };

    it('refuses the edit-mode save', async () => {
      mockSaveMatches.mockResolvedValue(true);
      const result = await renderReadyToEdit();
      const madeFor = result.current.editableMatches[0].date;

      act(() => {
        result.current.setSelectedDate(daysAfter(madeFor, 7));
      });

      expect(await saveNow(result)).toBe(false);
      expect(mockSaveMatches).not.toHaveBeenCalled();
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Schedule is out of date', variant: 'destructive' })
      );
    });

    it('refuses the Export tab save too', async () => {
      mockSaveMatches.mockResolvedValue(true);
      const result = await renderReadyToEdit();
      const madeFor = result.current.editableMatches[0].date;

      // The Export tab saves the applied set, outside edit mode.
      act(() => {
        result.current.setIsEditMode(false);
      });
      act(() => {
        result.current.setSelectedDate(daysAfter(madeFor, 7));
      });

      expect(await saveNow(result)).toBe(false);
      expect(mockSaveMatches).not.toHaveBeenCalled();
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Schedule is out of date', variant: 'destructive' })
      );
    });

    it('still saves on the same night at another time of day', async () => {
      mockSaveMatches.mockResolvedValue(true);
      const result = await renderReadyToEdit();
      const madeFor = result.current.editableMatches[0].date;

      act(() => {
        result.current.setSelectedDate(
          new Date(
            madeFor.getFullYear(),
            madeFor.getMonth(),
            madeFor.getDate(),
            madeFor.getHours() === 23 ? 0 : 23,
            30
          )
        );
      });

      expect(await saveNow(result)).toBe(true);
      expect(mockSaveMatches).toHaveBeenCalledTimes(1);
      expect(mockToast).not.toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Schedule is out of date' })
      );
    });
  });
});
