import { useMemo, useRef, useState } from 'react';

import { useTeamsMap } from '@/hooks/teams';
import { useActiveSeason } from '@/hooks/useSeasons';
import { useToast } from '@/hooks/useToast';
import { normalizeScheduleDate } from '@/utils/autoSchedule/dateUtils';

import { useAutoScheduleSave } from './useAutoScheduleSave';
import { useAutoScheduleState } from './useAutoScheduleState';
import { useEditableMatches } from './useEditableMatches';
import { usePairingOperations } from './usePairingOperations';
import { useTeamOperations } from './useTeamOperations';
import { formatDate } from './utils';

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
   */
  const scheduleRevisionRef = useRef(0);
  const editRevisionRef = useRef(0);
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
  const { saveMatches: saveMatchesToDatabase, isSaving } = useAutoScheduleSave();

  /**
   * Whether the schedule on screen has been written to the database.
   *
   * A successful save clears the persisted copy but leaves `generatedMatches`
   * and `generatedPairings` in state, so "a schedule exists" is not the same as
   * "there is unsaved work". Generating or applying makes new work; saving
   * settles it. UX audit A-07.
   */
  const [isScheduleSaved, setIsScheduleSaved] = useState(false);

  const saveMatches: typeof saveMatchesToDatabase = async (...args) => {
    const scheduleAtStart = scheduleRevisionRef.current;
    const editsAtStart = editRevisionRef.current;
    const saved = await saveMatchesToDatabase(...args);
    // A schedule generated or applied during the write is not the one saved.
    if (saved && scheduleRevisionRef.current === scheduleAtStart) {
      // The save cleared the stored draft. Keep a queued write from putting it
      // back, unless it carries an edit made during the write.
      if (editRevisionRef.current === editsAtStart) cancelPendingPersist();
      setIsScheduleSaved(true);
    }
    return saved;
  };

  // Combined loading state
  const isLoadingState = isLoading || isGenerating || isProcessing || isSaving;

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
    scheduleRevisionRef.current += 1;
    setIsScheduleSaved(false);
    // Convert return type to void by not returning the result
    await handleGenerateClick(
      selectedDate,
      timeBlockTeams,
      teamsLoadedDate,
      avoidRematches,
      prioritizeQuality,
      dualMatchMode,
      setIsProcessing
    );
    // Return void explicitly by not having a return statement
  };

  const applySchedule = () => {
    scheduleRevisionRef.current += 1;
    setIsScheduleSaved(false);
    const result = handleApplySchedule(
      generatedPairings,
      selectedDate,
      dualMatchMode,
      setGeneratedMatches,
      setMatchQualityMetrics,
      setEditableMatches
    );

    // Reset edit mode when applying new schedule
    if (result) {
      setIsEditMode(false);
    }

    return result;
  };

  /**
   * A saved schedule is already in the database, and `saveAutoScheduleMatches`
   * only inserts. Saving it again, even after more edits, would add the whole
   * night a second time, because nothing in the `matches` table stops a
   * duplicate. So once a save lands, refuse further saves of this schedule
   * until a new one is generated or applied (both reset `isScheduleSaved`).
   * Returns true when the save must stop.
   */
  const refuseSecondSave = () => {
    if (!isScheduleSaved) return false;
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
    // Checked before applying: applying resets `isScheduleSaved`.
    if (refuseSecondSave()) return false;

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

    const applied = applySchedule();

    if (!applied || applied.length === 0) {
      // applySchedule has already explained why (no date, no pairings, stale
      // pairings for another day).
      return false;
    }

    const saved = await saveMatches(applied, selectedDate, dualMatchMode, activeSeason?.id);

    if (!saved) {
      // saveMatches has raised its own red toast. Put the screen back as it was
      // found, so the work is still there to try again with.
      //
      // `isScheduleSaved` is deliberately left false. Applying set it false, and
      // leaving it there keeps `hasUnsavedWork` true and the leave guard armed,
      // which is the safe direction after a failed write.
      setEditableMatches(previousEditable);
      setGeneratedMatches(previousGenerated);
      setMatchQualityMetrics(previousMetrics);
      setIsEditMode(previousEditMode);
    }

    return saved;
  };

  const saveSchedule = async () => {
    if (refuseSecondSave()) return false;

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

    const scheduleAtStart = scheduleRevisionRef.current;
    const editsAtStart = editRevisionRef.current;

    // Pass seasonId from already-fetched active season to avoid redundant query
    const saved = await saveMatches(matchesToSave, selectedDate, dualMatchMode, activeSeason?.id);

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
    // write keeps its own baseline. An edit made during the write is still
    // unsaved, so its draft write is kept.
    if (saved && isEditMode && scheduleRevisionRef.current === scheduleAtStart) {
      if (editRevisionRef.current === editsAtStart) skipNextPersist();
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
    isSaving,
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
    handleSaveSchedule: saveSchedule,
    handleSaveGeneratedSchedule: saveGeneratedSchedule,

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
