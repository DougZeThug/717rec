import { useMemo, useRef, useState } from 'react';

import { useTeamsMap } from '@/hooks/teams';
import { useActiveSeason } from '@/hooks/useSeasons';
import { useToast } from '@/hooks/useToast';
import type { AutoScheduleMatch } from '@/types/autoSchedule';
import { normalizeScheduleDate } from '@/utils/autoSchedule/dateUtils';

import { useAutoScheduleSave } from './useAutoScheduleSave';
import { useAutoScheduleState } from './useAutoScheduleState';
import { useEditableMatches } from './useEditableMatches';
import { usePairingOperations } from './usePairingOperations';
import { useTeamOperations } from './useTeamOperations';
import { formatDate } from './utils';

/** What the counters read when a save started. See `scheduleRevisionRef`. */
interface SaveOperation {
  draftRevision: number;
  draftPairingsRevision: number;
  scheduleRevision: number;
  editRevision: number;
}

export function useAutoSchedule() {
  const { toast } = useToast();
  const { teams } = useTeamsMap();
  const { data: activeSeason } = useActiveSeason();

  // Get state management
  const {
    selectedDate,
    setSelectedDate,
    activeTab,
    setActiveTab,
    avoidRematches,
    setAvoidRematches,
    prioritizeQuality,
    setPrioritizeQuality,
    dualMatchMode,
    setDualMatchMode,
    isProcessing,
    setIsProcessing,
    generatedMatches,
    setGeneratedMatches,
    matchQualityMetrics,
    setMatchQualityMetrics,
    editableMatches,
    setEditableMatches,
    isEditMode,
    setIsEditMode,
    cancelPendingPersist,
    skipNextPersist,
  } = useAutoScheduleState();

  // Get editable matches operations
  const {
    validation,
    updateMatchTeam: updateMatchTeamBase,
    updateMatchTimeslot: updateMatchTimeslotBase,
    swapTeams: swapTeamsBase,
    removeMatch: removeMatchBase,
    resetToGenerated: resetToGeneratedBase,
    validateMatches,
    hasUnsavedEdits: checkHasUnsavedEdits,
  } = useEditableMatches(editableMatches, isEditMode);

  /**
   * Counters a save compares before and after its write. The controls stay
   * live while a save is in flight, so an admin can edit a match or generate
   * a new schedule before it lands. A save must then settle only what it
   * wrote: not mark a newer schedule as saved, and not drop a newer edit
   * from the stored draft.
   *
   * - `scheduleRevisionRef`: the newest work, generated or applied.
   * - `draftRevisionRef`: the applied draft. It is behind `scheduleRevisionRef`
   *   while newer pairings are generated and not applied.
   * - `editRevisionRef`: hand edits.
   *
   * What can be saved is a different question, so it has its own counters. The
   * same pairings can be applied again and again, but they are one night of
   * matches. Only a generation makes pairings that are not in the database yet.
   *
   * - `pairingsRevisionRef`: the newest generated pairings.
   * - `draftPairingsRevisionRef`: the pairings the applied draft came from.
   * - `savedPairingsRevisionRef`: the last pairings that are in the database.
   */
  const scheduleRevisionRef = useRef(0);
  const draftRevisionRef = useRef(0);
  const editRevisionRef = useRef(0);
  const pairingsRevisionRef = useRef(0);
  const draftPairingsRevisionRef = useRef(0);
  const savedPairingsRevisionRef = useRef<number | null>(null);
  const noteEdit = () => {
    editRevisionRef.current += 1;
  };

  // Wrap editing functions to pass setEditableMatches
  const updateMatchTeam = (matchId: string, teamPosition: 'team1' | 'team2', newTeamId: string) => {
    noteEdit();
    updateMatchTeamBase(matchId, teamPosition, newTeamId, setEditableMatches);
  };

  const updateMatchTimeslot = (matchId: string, newTimeslot: string) => {
    noteEdit();
    updateMatchTimeslotBase(matchId, newTimeslot, setEditableMatches);
  };

  const swapTeams = (matchId: string) => {
    noteEdit();
    swapTeamsBase(matchId, setEditableMatches);
  };

  const removeMatch = (matchId: string) => {
    noteEdit();
    removeMatchBase(matchId, setEditableMatches);
  };

  const resetToGenerated = () => {
    if (generatedMatches) {
      noteEdit();
      resetToGeneratedBase(generatedMatches, setEditableMatches);
    }
  };

  // Get team operations
  const {
    isLoading,
    timeBlockTeams,
    originalTimeBlockTeams,
    teamBlockMap: loadedTeamBlockMap,
    teamsLoadedDate,
    setTimeBlockTeams, // Expose this function for manual team assignment
    handleLoadTeams,
    getTeamCountStatus,
  } = useTeamOperations();

  // Get pairing operations
  const {
    isGenerating,
    generatedPairings,
    unmatchedTeamIds,
    handleGenerateClick,
    handleApplySchedule,
  } = usePairingOperations(setActiveTab, loadedTeamBlockMap, Object.values(teams));

  // Get save operations
  const { saveMatches: saveMatchesToDatabase, isSaving: isInserting } = useAutoScheduleSave();

  /**
   * Whether the schedule on screen has been written to the database.
   *
   * A successful save clears the persisted copy but leaves `generatedMatches`
   * and `generatedPairings` in state, so "a schedule exists" is not the same as
   * "there is unsaved work". Generating makes new work; saving settles it.
   * Applying saved pairings again does not make new work. UX audit A-07.
   *
   * For `hasUnsavedWork` only. `refuseSecondSave` reads the counters instead,
   * because a handler held from an older render would see an old value here.
   */
  const [isScheduleSaved, setIsScheduleSaved] = useState(false);

  /**
   * One save at a time, for both Save buttons. The ref stops a second press
   * that comes before the next render; the state disables the buttons. It
   * covers the whole save, the checks before the insert included: a second
   * save let in during those would insert the night again when the first ends.
   */
  const saveInFlightRef = useRef(false);
  const [isSaveRunning, setIsSaveRunning] = useState(false);

  const runSave = async (action: () => Promise<boolean>): Promise<boolean> => {
    if (saveInFlightRef.current) return false;
    saveInFlightRef.current = true;
    setIsSaveRunning(true);
    try {
      return await action();
    } finally {
      saveInFlightRef.current = false;
      setIsSaveRunning(false);
    }
  };

  /** Call it before the first `await` of a save, with the matches to write in hand. */
  const beginSaveOperation = (): SaveOperation => ({
    draftRevision: draftRevisionRef.current,
    draftPairingsRevision: draftPairingsRevisionRef.current,
    scheduleRevision: scheduleRevisionRef.current,
    editRevision: editRevisionRef.current,
  });

  /** No edit, no generation and no application since the save started. */
  const isUnchangedSince = (operation: SaveOperation) =>
    scheduleRevisionRef.current === operation.scheduleRevision &&
    editRevisionRef.current === operation.editRevision;

  const saveMatches = async (operation: SaveOperation, matches: AutoScheduleMatch[]) => {
    // Pass seasonId from already-fetched active season to avoid redundant query
    const saved = await saveMatchesToDatabase(
      matches,
      selectedDate,
      dualMatchMode,
      activeSeason?.id,
      () => isUnchangedSince(operation)
    );
    if (!saved) return false;

    savedPairingsRevisionRef.current = operation.draftPairingsRevision;
    // The save cleared the stored draft. Keep a queued write from putting it
    // back, unless it carries work done during the save.
    if (isUnchangedSince(operation)) cancelPendingPersist();
    // Pairings generated and never applied were not part of this save, so they
    // are still unsaved work, whenever they were generated. The same pairings
    // applied again during the save are saved. An edit made during the save does
    // not count here: `hasUnsavedEdits` reports it until it is reset.
    if (pairingsRevisionRef.current === operation.draftPairingsRevision) setIsScheduleSaved(true);
    return true;
  };

  // Combined loading state. `isInserting`, not `isSaveRunning`: Load Teams is
  // not disabled during the check before an edit-mode save.
  const isLoadingState = isLoading || isGenerating || isProcessing || isInserting;

  // Wrapped handlers that use local state
  const loadTeams = async () => {
    setIsProcessing(true);
    try {
      await handleLoadTeams(selectedDate, dualMatchMode);
    } finally {
      setIsProcessing(false);
    }
  };

  const generateSchedule = async () => {
    const generated = await handleGenerateClick(
      selectedDate,
      timeBlockTeams,
      teamsLoadedDate,
      avoidRematches,
      prioritizeQuality,
      dualMatchMode,
      setIsProcessing
    );
    // A generation that failed leaves the old schedule, saved or not, as it was.
    if (generated) {
      scheduleRevisionRef.current += 1;
      pairingsRevisionRef.current += 1;
      setIsScheduleSaved(false);
    }
  };

  const applySchedule = () => {
    const result = handleApplySchedule(
      generatedPairings,
      selectedDate,
      dualMatchMode,
      setGeneratedMatches,
      setMatchQualityMetrics,
      setEditableMatches
    );

    // Reset edit mode when applying new schedule. A refused apply changes nothing.
    if (result) {
      scheduleRevisionRef.current += 1;
      draftRevisionRef.current = scheduleRevisionRef.current;
      draftPairingsRevisionRef.current = pairingsRevisionRef.current;
      setIsScheduleSaved(savedPairingsRevisionRef.current === pairingsRevisionRef.current);
      setIsEditMode(false);
    }

    return result;
  };

  /**
   * A saved schedule is already in the database, and `saveAutoScheduleMatches`
   * only inserts. Saving it again, even after more edits, would add the whole
   * night a second time, because nothing in the `matches` table stops a
   * duplicate. So once a save lands, refuse further saves of these pairings
   * until new ones are generated. Applying them again does not open Save.
   * `pairingsRevision` is the pairings the caller would write. Returns true
   * when the save must stop.
   */
  const refuseSecondSave = (pairingsRevision: number) => {
    if (savedPairingsRevisionRef.current !== pairingsRevision) return false;
    toast({
      title: 'Already saved',
      description:
        'This schedule is already in the database. Saving it again would add every match a second time. To change a saved match, edit it on the Schedule page. To start over, generate a new schedule.',
      variant: 'destructive',
    });
    return true;
  };

  /**
   * Save what the Matches tab is currently previewing.
   *
   * The preview shows `generatedPairings`, which only becomes `generatedMatches`
   * when the schedule is applied. Saving the applied set here would refuse the
   * save before the first apply, and silently save an older draft after a
   * regenerate, because generating new pairings does not clear the applied
   * matches. Convert the live pairings instead. See UX audit A-06.
   */
  const saveGeneratedSchedule = async () => {
    // Checked before applying: a refused save must leave the screen as it is.
    if (refuseSecondSave(pairingsRevisionRef.current)) return false;

    // Taken before applying, restored if the write does not land.
    //
    // `applySchedule` was written for "Export to Match Form", and its contract
    // includes overwriting the editable copy and dropping out of edit mode. Done
    // here it happens before the write is even attempted, so a save that then
    // failed left an admin's hand edits gone with nothing written in their
    // place — and silently, because `hasUnsavedEdits` reads false outside edit
    // mode, so neither the banner nor the leave guard said a word.
    //
    // The sibling `saveSchedule` below gates its own re-baseline on `saved` for
    // the same reason. This is that, in the other direction.
    const previousEditable = editableMatches;
    const previousGenerated = generatedMatches;
    const previousMetrics = matchQualityMetrics;
    const previousEditMode = isEditMode;
    const previousDraftRevision = draftRevisionRef.current;
    const previousDraftPairingsRevision = draftPairingsRevisionRef.current;
    const previousScheduleRevision = scheduleRevisionRef.current;

    const applied = applySchedule();

    if (!applied || applied.length === 0) {
      // applySchedule has already explained why (no date, no pairings, stale
      // pairings for another day).
      return false;
    }

    const operation = beginSaveOperation();
    const saved = await saveMatches(operation, applied);

    if (
      !saved &&
      draftRevisionRef.current === operation.draftRevision &&
      editRevisionRef.current === operation.editRevision
    ) {
      // saveMatches has raised its own red toast. Put the screen back as it was
      // found, so the work is still there to try again with. An edit or a new
      // application made during the save is newer than that, so it stays.
      //
      // The revisions go back too: a saved draft that returns to the screen is
      // still saved, and must still be refused. Pairings generated during the
      // save keep their own revision.
      //
      // `isScheduleSaved` is deliberately left false. Applying set it false, and
      // leaving it there keeps `hasUnsavedWork` true and the leave guard armed,
      // which is the safe direction after a failed write.
      setEditableMatches(previousEditable);
      setGeneratedMatches(previousGenerated);
      setMatchQualityMetrics(previousMetrics);
      setIsEditMode(previousEditMode);
      draftRevisionRef.current = previousDraftRevision;
      draftPairingsRevisionRef.current = previousDraftPairingsRevision;
      if (scheduleRevisionRef.current === operation.scheduleRevision) {
        scheduleRevisionRef.current = previousScheduleRevision;
      }
    }

    return saved;
  };

  const saveSchedule = async () => {
    if (refuseSecondSave(draftPairingsRevisionRef.current)) return false;

    // In edit mode the editable copy IS the schedule, the empty case included.
    // Guarding on `editableMatches.length > 0` fell back to `generatedMatches`
    // when an admin removed every match, so Save wrote the pre-edit night back
    // under a green "Saved N matches". `saveAutoScheduleMatches` only inserts —
    // it never deletes — so an empty save cannot mean "clear the night"; it has
    // to reach the guard below and be refused.
    const matchesToSave = isEditMode ? editableMatches : generatedMatches;

    if (!matchesToSave || matchesToSave.length === 0) {
      toast({
        title: 'Nothing to save',
        description: 'Please generate and apply a schedule first',
        variant: 'destructive',
      });
      return false;
    }

    // Each match carries the date it was applied for, but saveMatches writes
    // them all on `selectedDate`. Moving the date picker after applying used to
    // write one night's pairings onto another. Applying already refuses a draft
    // made for a different day; this is the same refusal at save time. A date
    // that cannot be read proves nothing, and normalizeScheduleDate would read
    // it as today, so it is skipped rather than refused.
    if (selectedDate) {
      const selectedDay = normalizeScheduleDate(selectedDate, 'saveSchedule');
      const madeForDay = matchesToSave
        .map((match) => new Date(match.date))
        .filter((madeFor) => !Number.isNaN(madeFor.getTime()))
        .map((madeFor) => normalizeScheduleDate(madeFor, 'saveSchedule'))
        .find((day) => day !== selectedDay);

      if (madeForDay) {
        toast({
          title: 'Schedule is out of date',
          description: `These matches were made for ${madeForDay}. Pick that date again, or regenerate for the selected date before saving.`,
          variant: 'destructive',
        });
        return false;
      }
    }

    // Before the check below, which can be slow: what is written is what was on
    // screen when Save was pressed, so later work is not part of this save.
    const operation = beginSaveOperation();

    // Validate before saving if in edit mode
    if (isEditMode) {
      const currentValidation = await validateMatches();
      if (!currentValidation.isValid) {
        toast({
          title: "Can't save yet",
          description: `Schedule has ${currentValidation.errors.length} error(s). Please fix them first.`,
          variant: 'destructive',
        });
        return false;
      }
    }

    const saved = await saveMatches(operation, matchesToSave);

    // What is on screen is now what is in the database, so it is no longer
    // unsaved. `hasUnsavedEdits` diffs the editable copy against
    // `generatedMatches`, which still holds the pre-edit baseline — without
    // re-baselining it the alert, the leave guards and an enabled Save button
    // all survive the save, and a second press writes the night twice.
    // Baseline from `matchesToSave` rather than `editableMatches`: in edit mode
    // with nothing editable those two differ, and the saved set is the truth.
    //
    // Re-baselining is the whole fix; edit mode stays on deliberately. Save and
    // Reset are gated on `isEditMode && hasUnsavedEdits`, so the closed diff
    // already retires them. Dropping out of edit mode would instead render the
    // preview, which reads `generatedPairings` — untouched by editing — and
    // offers "Save Schedule to Database" against those stale pairings, writing
    // the pre-edit night on top of the edited one just saved.
    //
    // The re-baseline is a state change, and state changes are written to
    // sessionStorage. That write would put the just-saved night back under the
    // key the save cleared, so a returning admin would see it as unsaved work,
    // and a Save after an edit would insert it twice. Skip that one write.
    //
    // Both steps settle only what was written. A schedule applied during the
    // save keeps its own baseline. An edit or a generation made during the save
    // is still unsaved, so its draft write is kept.
    if (saved && isEditMode && draftRevisionRef.current === operation.draftRevision) {
      if (isUnchangedSince(operation)) skipNextPersist();
      setGeneratedMatches(structuredClone(matchesToSave));
    }

    return saved;
  };

  // Team statistics
  const { total, odd } = useMemo(() => {
    return getTeamCountStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- flagged dep not actually referenced inside memo body
  }, [timeBlockTeams, getTeamCountStatus]);

  // Check if there are unsaved edits
  const hasUnsavedEdits = useMemo(() => {
    if (!isEditMode || !generatedMatches) return false;
    return checkHasUnsavedEdits(generatedMatches);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- flagged dep not actually referenced inside memo body
  }, [isEditMode, editableMatches, generatedMatches, checkHasUnsavedEdits]);

  /**
   * Anything on screen that would be lost. Wider than `hasUnsavedEdits`, which
   * only reports hand edits made in edit mode: a schedule that was generated
   * and never saved is work too, and used to be thrown away silently.
   */
  const hasUnsavedWork = useMemo(
    () =>
      hasUnsavedEdits ||
      (!isScheduleSaved &&
        ((generatedMatches?.length ?? 0) > 0 || Object.keys(generatedPairings).length > 0)),
    [hasUnsavedEdits, isScheduleSaved, generatedMatches, generatedPairings]
  );

  return {
    // State
    selectedDate,
    setSelectedDate,
    activeTab,
    setActiveTab,
    avoidRematches,
    setAvoidRematches,
    prioritizeQuality,
    setPrioritizeQuality,
    dualMatchMode,
    setDualMatchMode,
    generatedMatches,
    matchQualityMetrics,

    // Edit state
    editableMatches,
    isEditMode,
    setIsEditMode,
    validation,
    hasUnsavedEdits,
    hasUnsavedWork,

    // Data
    isLoading: isLoadingState,
    isGenerating,
    isSaving: isSaveRunning,
    timeBlockTeams,
    originalTimeBlockTeams,
    teamBlockMap: loadedTeamBlockMap,
    setTimeBlockTeams,
    generatedPairings,
    unmatchedTeamIds,
    totalTeams: total,
    oddBlocks: odd,

    // Actions
    handleLoadTeams: loadTeams,
    handleGenerateClick: generateSchedule,
    handleApplySchedule: applySchedule,
    handleSaveSchedule: () => runSave(saveSchedule),
    handleSaveGeneratedSchedule: () => runSave(saveGeneratedSchedule),

    // Edit actions
    updateMatchTeam,
    updateMatchTimeslot,
    swapTeams,
    removeMatch,
    resetToGenerated,
    validateMatches,

    // Formatted utilities
    formattedDate: formatDate(selectedDate),
  };
}
