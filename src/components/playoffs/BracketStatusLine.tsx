import React from 'react';

import { readBracketStatus } from './bracketStatus';

interface BracketStatusLineProps {
  /** The bracket's stored state: pending, in_progress or completed. */
  state: string | null | undefined;
  /** The bracket's season is the one being played (active or in playoffs). */
  seasonInPlay: boolean;
  /** The realtime channel is open, so the drawing redraws on a new score. */
  liveUpdates: boolean;
}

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
  // Same rule as the list's View button (bracketStatus.ts).
  const status = readBracketStatus(state, seasonInPlay, liveUpdates);
  if (!status) return null;

  const text = (
    <>
      <span className="paper-mono text-foreground">{status.label}</span>
      {status.detail && <span className="text-muted-foreground">· {status.detail}</span>}
    </>
  );

  return (
    <p data-testid="bracket-status" className="flex items-center gap-1.5 text-xs">
      {status.kind === 'live' && (
        <span
          aria-hidden="true"
          className={
            liveUpdates
              ? 'size-2 rounded-full bg-green-500 animate-pulse'
              : 'size-2 rounded-full bg-green-500'
          }
        />
      )}
      {/* A live bracket's text is a polite live region, as the old pill was:
          a screen reader hears it when the connection drops or comes back.
          It stays mounted while the bracket is live, so the change is read. */}
      {status.kind === 'live' ? (
        <span role="status" className="flex items-center gap-1.5">
          {text}
        </span>
      ) : (
        text
      )}
    </p>
  );
};

export default BracketStatusLine;
