import { createContext, useContext } from 'react';

/**
 * True while the Standings matches have not arrived (still loading, or the
 * read failed with nothing loaded). Only the desktop Streak column reads them:
 * rank, order, tie-breaks, divisions, Power Score, W-L and badges all come from
 * the teams read (useTeamRankings), so the rows show without waiting. Until the
 * matches arrive the Streak cell holds a placeholder, not "N/A", which would
 * read as "no completed match". Off the Standings page there is no provider,
 * so the cell shows the streak as before.
 */
export const StreakPendingContext = createContext(false);

/** Whether the Streak cell should hold its placeholder. */
export const useStreakPending = (): boolean => useContext(StreakPendingContext);
