import { useSyncExternalStore } from 'react';

import { removeToast, toast } from '@/hooks/useToast';

type ToastContent = Parameters<typeof toast>[0];

/** Where one match's score reports stand. */
interface MatchReportStatus {
  /** The newest attempt for this match. */
  latestSeq: number;
  /** The attempt whose warning or refusal is showing; 0 when none is. */
  warnSeq: number;
  warnToastId: string | null;
}

// Module-level, not React state: Home mounts usePendingScoresMatches three
// times, and a report's answer can arrive after the hook that sent it has
// unmounted. Each match keeps one status toast at a time, whichever hook sent it.
let lastSeq = 0;
const statusByMatch = new Map<string, MatchReportStatus>();

// The matches whose report was saved, by the user id that sent it (undefined
// for a visitor): on a shared phone the next reader must not see them. In this
// page's memory only: a reload forgets them (useReportsInReview adds what the
// league holds). A reader's set is replaced on each change, never mutated, so
// useSyncExternalStore sees a new value.
const sentByReader = new Map<string | undefined, ReadonlySet<string>>();
const NONE_SENT: ReadonlySet<string> = new Set();
const sentListeners = new Set<() => void>();

const subscribeToSent = (listener: () => void) => {
  sentListeners.add(listener);
  return () => {
    sentListeners.delete(listener);
  };
};

/**
 * The matches this reader has sent a report for from this page. It says a
 * report arrived, never that an admin approved it. A correction that fails
 * later does not remove its match: the first report is still waiting.
 */
export const useSentReportIds = (readerId: string | undefined) => {
  const getSentIds = () => sentByReader.get(readerId) ?? NONE_SENT;
  return useSyncExternalStore(subscribeToSent, getSentIds, getSentIds);
};

/** Records a new attempt to report this match. Returns its sequence number. */
export function startScoreReport(matchId: string): number {
  lastSeq += 1;
  const status = statusByMatch.get(matchId);
  if (status) {
    status.latestSeq = lastSeq;
  } else {
    statusByMatch.set(matchId, { latestSeq: lastSeq, warnSeq: 0, warnToastId: null });
  }
  return lastSeq;
}

/**
 * Shows that this attempt is unconfirmed or was refused. It replaces the
 * match's earlier warning in the same render, so the reader never sees two.
 * An attempt that is no longer the newest shows nothing: a newer one speaks for
 * the match.
 */
export function showScoreReportProblem(matchId: string, seq: number, content: ToastContent) {
  const status = statusByMatch.get(matchId);
  if (status?.latestSeq !== seq) return;
  if (status.warnToastId) removeToast(status.warnToastId);
  status.warnToastId = toast(content).id;
  status.warnSeq = seq;
}

/**
 * Shows that this attempt arrived, and marks the match as sent for the reader
 * who sent it. It removes the match's warning first, in the same render, unless
 * that warning came from a newer attempt.
 */
export function showScoreReportSent(
  matchId: string,
  seq: number,
  content: ToastContent,
  readerId: string | undefined
) {
  const status = statusByMatch.get(matchId);
  if (status?.warnToastId && seq >= status.warnSeq) {
    removeToast(status.warnToastId);
    status.warnToastId = null;
    status.warnSeq = 0;
  }
  toast(content);
  sentByReader.set(readerId, new Set(sentByReader.get(readerId)).add(matchId));
  sentListeners.forEach((listener) => listener());
}

// The id sent with a match's report. It is held until a report with it is
// saved, so a second tap after a lost reply sends the same id.
const requestIdByMatch = new Map<string, string>();

/** The id to send with this match's next report: the held one, or a new one. */
export function reportRequestId(matchId: string): string {
  const id = requestIdByMatch.get(matchId) ?? crypto.randomUUID();
  requestIdByMatch.set(matchId, id);
  return id;
}

/** A report with this id was saved. Drops it, unless a newer id is held by now. */
export function settleReportRequestId(matchId: string, id: string): void {
  if (requestIdByMatch.get(matchId) === id) requestIdByMatch.delete(matchId);
}

/** Test only: forgets every match's attempts, held ids and sent mark. */
export function __resetScoreReportStatusForTests(): void {
  lastSeq = 0;
  statusByMatch.clear();
  requestIdByMatch.clear();
  sentByReader.clear();
}
