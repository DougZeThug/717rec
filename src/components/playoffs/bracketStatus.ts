import { BRACKET_STATES } from '@/constants/brackets';

type BracketStatusKind = 'final' | 'live' | 'upcoming';

interface BracketStatus {
  kind: BracketStatusKind;
  label: string;
  /** Live only: the realtime channel is open. */
  detail?: string;
}

/**
 * Where a bracket stands. One rule for the list button and the line above an
 * open bracket: completed is final; unfinished in the season being played is
 * live (in progress) or upcoming (not started); unfinished in any other season
 * says nothing about play, because the record may just be stale.
 */
export const readBracketStatus = (
  state: string | null | undefined,
  seasonInPlay: boolean,
  liveUpdates = false
): BracketStatus | null => {
  // No stored state: nothing to say.
  if (!state) return null;
  if (state === BRACKET_STATES.COMPLETED) return { kind: 'final', label: 'Final results' };
  if (!seasonInPlay) return null;
  if (state === BRACKET_STATES.IN_PROGRESS) {
    return {
      kind: 'live',
      label: 'Live',
      detail: liveUpdates ? 'updates as scores come in' : undefined,
    };
  }
  return { kind: 'upcoming', label: 'Upcoming', detail: 'not started' };
};

const VIEW_LABELS: Record<BracketStatusKind, string> = {
  final: 'View Final Results',
  live: 'View Live Bracket',
  upcoming: 'View Upcoming Bracket',
};

/** The list button's wording for each status. No status: a plain "View Bracket". */
export const bracketViewLabel = (status: BracketStatus | null): string =>
  status ? VIEW_LABELS[status.kind] : 'View Bracket';
