import { createContext, useContext } from 'react';

import type { Team } from '@/types';
import type { TeamSeasonResult } from '@/types/teamAdvancedStats';
import { hasCurrentResults, isTiesOnly } from '@/utils/teamDetailsUtils/lastSeason';

/** What the Teams page knows of each team's last season (useLastSeasonByTeam). */
export interface LastSeasonLookup {
  /** Each team's last season by team id. Undefined until the read answers. */
  byTeam: ReadonlyMap<string, TeamSeasonResult> | undefined;
  /** The teams whose stored record the results deny, with the right one or null. */
  corrections?: ReadonlyMap<string, { wins: number; losses: number } | null>;
  /** The read failed and gave nothing. */
  failed: boolean;
}

/** In the place of a figure from before a result was corrected. */
const UNDER_REVIEW = 'Under review';

/** Null outside the Teams page: the cards then show this season only. */
export const LastSeasonContext = createContext<LastSeasonLookup | null>(null);

/** A card's record slot: a small label over a value. A null value is still loading. */
export interface LastSeasonRecord {
  kicker: string;
  value: string | null;
  /** True for a won-lost record (set in figures), false for words. */
  numeric: boolean;
  /** Last season's Power Score as shown, or null when there is none to show. */
  power: string | null;
}

/**
 * The record a Teams page card shows for a team with no result this season, or
 * null for a team that has one (the card is unchanged). Never 0-0 for a record
 * that is missing: last season ("Fall 2026" over 12–4), "Ties only", a new team,
 * a read still loading, or a read that failed.
 */
export const useLastSeasonRecord = (
  team: Pick<Team, 'id' | 'power_score' | 'wins' | 'losses'>
): LastSeasonRecord | null => {
  const lookup = useContext(LastSeasonContext);
  if (!lookup || hasCurrentResults(team)) return null;

  if (lookup.byTeam) {
    const last = lookup.byTeam.get(team.id);
    if (!last) {
      return { kicker: 'New team', value: 'No games yet', numeric: false, power: null };
    }
    if (isTiesOnly(last)) {
      return { kicker: last.seasonName, value: 'Ties only', numeric: false, power: null };
    }
    const correction = lookup.corrections?.get(team.id);
    if (correction !== undefined) {
      return {
        kicker: last.seasonName,
        value: correction ? `${correction.wins}–${correction.losses}` : UNDER_REVIEW,
        numeric: correction !== null,
        power: UNDER_REVIEW,
      };
    }
    return {
      kicker: last.seasonName,
      value: `${last.matchWins}–${last.matchLosses}`,
      numeric: true,
      power: last.powerScore?.toFixed(1) ?? null,
    };
  }
  const value = lookup.failed ? 'Unavailable' : null;
  return { kicker: 'Record', value, numeric: false, power: null };
};
