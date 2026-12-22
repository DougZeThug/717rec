import { createContext, useContext } from 'react';

/**
 * Why the Streak cell holds its placeholder, or `false` to show the streak.
 * The Standings matches have not arrived: they are still `'loading'`, or the
 * read `'failed'` with nothing loaded. Only the desktop Streak column reads
 * them: rank, order, tie-breaks, divisions, Power Score, W-L and badges all
 * come from the teams read (useTeamRankings), so the rows show without
 * waiting. Until the matches arrive the Streak cell holds a placeholder, not
 * "N/A", which would read as "no completed match". Off the Standings page
 * there is no provider, so the cell shows the streak as before.
 */
export type StreakPending = false | 'loading' | 'failed';

export const StreakPendingContext = createContext<StreakPending>(false);

/** Whether the Streak cell should hold its placeholder, and why. */
export const useStreakPending = (): StreakPending => useContext(StreakPendingContext);
