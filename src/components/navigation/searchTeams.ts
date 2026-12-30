import { defaultFilter } from 'cmdk';

/** A name as letters and numbers only: `“T” Baggers` is "tbaggers", "Tom & Tom" is "tomandtom". */
const plain = (text: string): string =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replaceAll('&', 'and')
    .replace(/[^\p{L}\p{N}]/gu, '');

/** Above any score of cmdk, which ends at 1. */
const EXACT = 2;

/**
 * The teams that match the text, best first, and the score of the best one.
 * The whole name wins, whatever its case, quotes, dots and spaces.
 */
export const searchTeams = <T extends { name: string }>(
  teams: readonly T[],
  text: string
): { found: T[]; best: number } => {
  const wanted = plain(text);
  const scoreOf = (name: string): number => {
    const own = plain(name);
    if (wanted && own === wanted) return EXACT;
    return Math.max(defaultFilter(name, text), wanted ? defaultFilter(own, wanted) : 0);
  };
  const scored = teams
    .map((team) => ({ team, score: scoreOf(team.name) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);
  return { found: scored.map(({ team }) => team), best: scored[0]?.score ?? 0 };
};
