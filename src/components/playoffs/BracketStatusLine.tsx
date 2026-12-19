import React from 'react';

import { BRACKET_STATES } from '@/constants/brackets';

interface BracketStatusLineProps {
  /** The bracket's stored state: pending, in_progress or completed. */
  state: string | null | undefined;
  /** The bracket's season is the one being played (active or in playoffs). */
  seasonInPlay: boolean;
  /** The realtime channel is open, so the drawing redraws on a new score. */
  liveUpdates: boolean;
}

type Status = { label: string; detail?: string; live: boolean };

/**
 * What the line says, with the same rule as the list's View button: completed
 * is final; unfinished in the season being played is live (in progress) or
 * upcoming (not started); unfinished in any other season says nothing about
 * play, because the record may just be stale.
 */
const readStatus = (
  state: BracketStatusLineProps['state'],
  seasonInPlay: boolean,
  liveUpdates: boolean
): Status | null => {
  // No stored state: nothing to say.
  if (!state) return null;
  if (state === BRACKET_STATES.COMPLETED) return { label: 'Final results', live: false };
  if (!seasonInPlay) return null;
  if (state === BRACKET_STATES.IN_PROGRESS) {
    return {
      label: 'Live',
      detail: liveUpdates ? 'updates as scores come in' : undefined,
      live: true,
    };
  }
  return { label: 'Upcoming', detail: 'not started', live: false };
};

/**
 * One line above the bracket that says where it stands: "Final results",
 * "Live · updates as scores come in" or "Upcoming · not started". It replaces
 * the floating "Live updates enabled" pill, which sat in a corner over the
 * bracket and on a phone was only a dot. A neutral bracket (unfinished in a
 * past season) gets no line.
 */
const BracketStatusLine: React.FC<BracketStatusLineProps> = ({
  state,
  seasonInPlay,
  liveUpdates,
}) => {
  const status = readStatus(state, seasonInPlay, liveUpdates);
  if (!status) return null;

  return (
    <p data-testid="bracket-status" className="flex items-center gap-1.5 text-xs">
      {status.live && (
        <span
          aria-hidden="true"
          className={
            liveUpdates
              ? 'size-2 rounded-full bg-green-500 animate-pulse'
              : 'size-2 rounded-full bg-green-500'
          }
        />
      )}
      <span className="paper-mono text-foreground">{status.label}</span>
      {status.detail && <span className="text-muted-foreground">· {status.detail}</span>}
    </p>
  );
};

export default BracketStatusLine;
