import React from 'react';
import { Link } from 'react-router';

import { historySeasonHref } from '@/utils/historyLinks';

/**
 * Said when a finished bracket's drawing still shows unplayed matches. The
 * data attribute lets BracketDetail drop the height it keeps for a drawing.
 */
export const IncompleteDrawingNote: React.FC<{
  seasonId?: string | null;
  /** The drawing is left out, so the note stands in its place. */
  replacesDrawing: boolean;
}> = ({ seasonId, replacesDrawing }) => (
  <p
    data-drawing-left-out={replacesDrawing ? '' : undefined}
    className="px-4 py-6 text-center text-sm text-muted-foreground"
  >
    The drawing of this bracket is not complete.
    {seasonId && (
      <>
        {' '}
        <Link
          to={historySeasonHref(seasonId)}
          className="hit-area-44 rounded-sm font-semibold text-foreground underline underline-offset-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          Results in History
        </Link>
      </>
    )}
  </p>
);
