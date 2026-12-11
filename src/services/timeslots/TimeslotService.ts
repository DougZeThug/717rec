/**
 * TimeslotService — backwards-compatible wrapper.
 *
 * All logic now lives in the focused sub-services below.
 * Import from those directly for new code; this class exists so that
 * existing hooks and utilities require zero changes.
 */
import { BackToBackTimeslotService } from './BackToBackTimeslotService';
import { DoubleHeaderService } from './DoubleHeaderService';
import { TimeslotBatchService } from './TimeslotBatchService';
import { TimeslotQueryService } from './TimeslotQueryService';

export const TimeslotService = {
  // ── Query ──────────────────────────────────────────────────────────────────
  fetchByDate: TimeslotQueryService.fetchByDate,
  fetchWeekTimeslotsByTeam: TimeslotQueryService.fetchWeekTimeslotsByTeam,
  fetchTimeslotsForPair: TimeslotQueryService.fetchTimeslotsForPair,
  fetchTimeslotDates: TimeslotQueryService.fetchTimeslotDates,

  // ── Back-to-back ───────────────────────────────────────────────────────────
  deleteTimeslot: BackToBackTimeslotService.deleteTimeslot,

  // ── Double header ──────────────────────────────────────────────────────────
  batchAssignDoubleHeaders: DoubleHeaderService.batchAssignDoubleHeaders,

  // ── Batch ──────────────────────────────────────────────────────────────────
  batchAssignBackToBackTimeslots: TimeslotBatchService.batchAssignBackToBackTimeslots,
  /** @deprecated Use batchAssignBackToBackTimeslots instead */
  batchAssignTimeslots: TimeslotBatchService.batchAssignTimeslots,
  deleteTimeslotsByIds: TimeslotBatchService.deleteTimeslotsByIds,
};
