/** The saved winners of a weekly event, read for print. */

export interface Winner {
  place: number;
  names: string;
}

export interface WeekWinners {
  week: number;
  winners: Winner[];
}

/** A week as it prints: names trimmed, blank ones dropped, no week number when it is not one. */
export interface PrintedWeek {
  key: number;
  label: string;
  order: number;
  /** First places as saved. One without a name is still a first place. */
  firsts: number;
  winners: Winner[];
}

/**
 * The saved weeks, newest first. Of two entries with the same number, the later
 * one is newer. A week with no readable number counts as the oldest.
 */
export const newestFirst = (pastWinners: WeekWinners[]): PrintedWeek[] =>
  pastWinners
    .map(({ week, winners }, key) => {
      // The league's form saves an emptied week field as 0.
      const numbered = Number.isFinite(week) && week > 0;
      return {
        key,
        label: numbered ? `Week ${week}` : '',
        order: numbered ? week : -Infinity,
        firsts: (winners ?? []).filter(({ place }) => place === 1).length,
        winners: (winners ?? [])
          .map(({ place, names }) => ({ place, names: names?.trim() }))
          .filter(({ names }) => names),
      };
    })
    .sort((a, b) => b.order - a.order || b.key - a.key);

/** Two people, as the league types them: "Max & Sam", "Max and Sam", "Max/Sam". */
const IS_PAIR = /\s(?:&|and|\+)\s|[&/+]/iu;

/**
 * "Max & Sam take Week 3.", or null when the newest week does not prove it: no
 * number, no first place yet, or two first places. The names are printed as they
 * were saved. They link to nobody: a name alone does not say who a player is.
 */
export const resultHeadline = (pastWinners: WeekWinners[]): string | null => {
  const [newest] = newestFirst(pastWinners);
  const first = newest?.winners.find(({ place }) => place === 1);
  if (!newest?.label || newest.firsts !== 1 || !first) return null;
  const { names } = first;
  return IS_PAIR.test(names)
    ? `${names} take ${newest.label}.`
    : `${newest.label} goes to ${names}.`;
};
