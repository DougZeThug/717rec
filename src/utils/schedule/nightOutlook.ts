/** Where the league is: a season runs, its playoffs are on, or neither. */
export type SeasonPhase = 'season' | 'playoffs' | 'between' | 'unknown';

/**
 * What a night with no match row means:
 * - `toCome`: its match-ups are posted later.
 * - `slotsOnly`: it is over, and it only ever had timeslots.
 * - `bracket`: a playoff night. Its opponents are in the bracket.
 * - `notHere`: a night of an earlier season. The Schedule does not hold its matches.
 * - `unknown`: the page could not read which season runs.
 */
export type NightOutlook = 'toCome' | 'slotsOnly' | 'bracket' | 'notHere' | 'unknown';

/**
 * The one place that puts the night and the season together. Nights are league
 * days as 'yyyy-MM-dd' keys. `activeStart` is the first day of the active
 * season, also when that day is still ahead.
 */
export const nightOutlook = (
  nightKey: string,
  phase: SeasonPhase,
  activeStart: string | null,
  today: string
): NightOutlook => {
  if (activeStart && nightKey >= activeStart) return nightKey >= today ? 'toCome' : 'slotsOnly';
  if (phase === 'unknown') return 'unknown';
  if (nightKey < today) return 'notHere';
  if (phase === 'playoffs') return 'bracket';
  // Tonight, between seasons: the playoffs were finalized this evening.
  return phase === 'between' && nightKey > today ? 'toCome' : 'notHere';
};
