import { useCallback, useEffect, useRef, useState } from 'react';

import { useLazyRef } from '@/hooks/useLazyRef';
import { AutoScheduleMatch } from '@/types/autoSchedule';
import { scheduleLog } from '@/utils/logger';

import { deserializeMatches, loadAutoScheduleState, saveAutoScheduleState } from './storage';
import { UseAutoScheduleState } from './types';

export const useAutoScheduleState = () => {
  // Load persisted state on mount
  const persistedState = useLazyRef(() => loadAutoScheduleState());
  const isInitialized = useRef(false);

  // Tab state - initialize from persisted or defaults
  const [selectedDate, setSelectedDate] = useState<Date | null>(() => {
    if (persistedState.current?.selectedDate) {
      return new Date(persistedState.current.selectedDate);
    }
    return new Date();
  });

  const [activeTab, setActiveTab] = useState<string>(
    () => persistedState.current?.activeTab || 'teams'
  );

  // Algorithm settings - initialize from persisted or defaults
  const [avoidRematches, setAvoidRematches] = useState(
    () => persistedState.current?.avoidRematches ?? true
  );
  const [prioritizeQuality, setPrioritizeQuality] = useState(
    () => persistedState.current?.prioritizeQuality ?? false
  );
  const [dualMatchMode, setDualMatchMode] = useState(
    () => persistedState.current?.dualMatchMode ?? true
  );

  // Processing state (transient - don't persist)
  const [isProcessing, setIsProcessing] = useState(false);

  // Generated data - initialize from persisted
  const [generatedMatches, setGeneratedMatches] = useState<
    UseAutoScheduleState['generatedMatches']
  >(() => {
    if (persistedState.current?.generatedMatches?.length) {
      return deserializeMatches(persistedState.current.generatedMatches);
    }
    return [];
  });

  const [matchQualityMetrics, setMatchQualityMetrics] = useState<
    UseAutoScheduleState['matchQualityMetrics']
  >(() => persistedState.current?.matchQualityMetrics || null);

  // Editable matches state - initialize from persisted
  const [editableMatches, setEditableMatches] = useState<AutoScheduleMatch[]>(() => {
    if (persistedState.current?.editableMatches?.length) {
      return deserializeMatches(persistedState.current.editableMatches);
    }
    return [];
  });

  // Edit mode should persist (admin may be mid-edit when navigating away)
  const [isEditMode, setIsEditMode] = useState(() => persistedState.current?.isEditMode ?? false);

  // Persist state changes (debounced via effect)
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Set right before a state change that must not be written back (the
  // re-baseline after a save). The next persist pass consumes it.
  const skipNextPersistRef = useRef(false);

  const persistState = useCallback(() => {
    // Skip initial mount to avoid overwriting with potentially stale state
    if (!isInitialized.current) {
      isInitialized.current = true;
      return;
    }

    // Clear any pending save
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }

    // Debounce saves to avoid excessive writes
    saveTimeoutRef.current = setTimeout(() => {
      scheduleLog('Persisting auto-schedule state to sessionStorage');
      saveAutoScheduleState({
        selectedDate: selectedDate?.toISOString() || null,
        activeTab,
        isEditMode,
        avoidRematches,
        prioritizeQuality,
        dualMatchMode,
        generatedMatches: generatedMatches ?? undefined,
        editableMatches,
        matchQualityMetrics,
      });
    }, 300);
  }, [
    selectedDate,
    activeTab,
    isEditMode,
    avoidRematches,
    prioritizeQuality,
    dualMatchMode,
    generatedMatches,
    editableMatches,
    matchQualityMetrics,
  ]);

  /**
   * A save clears the stored draft. Call this once the save succeeds so a
   * write that is still waiting on the debounce cannot put the saved schedule
   * back. Without it, a returning admin sees a false "not saved" warning, and
   * a later Save inserts the whole night a second time.
   */
  const cancelPendingPersist = useCallback(() => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
  }, []);

  /**
   * Do not write the next state change to storage. Call it right before a
   * state change that only records what was saved (the post-save re-baseline),
   * so the cleared draft stays cleared. Only call it when a state change
   * follows for certain, or the next real change is not stored.
   */
  const skipNextPersist = useCallback(() => {
    cancelPendingPersist();
    skipNextPersistRef.current = true;
  }, [cancelPendingPersist]);

  // Trigger persist on state changes
  useEffect(() => {
    persistState();

    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, [persistState]);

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
  };
};
