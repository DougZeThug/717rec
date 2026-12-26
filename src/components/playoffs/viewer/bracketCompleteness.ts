import type { BracketGroupRow, ViewerMatch } from '@/services/brackets/viewer/types';

/** brackets-manager gives the grand final, and its reset, a group of their own. */
export const FINAL_GROUP_NUMBER = 3;

type MatchSides = Pick<ViewerMatch, 'opponent1' | 'opponent2'>;

/** A result on one side is enough: the other side may not have been stored. */
export const hasStoredResult = ({ opponent1, opponent2 }: MatchSides): boolean =>
  Boolean(opponent1?.result) || Boolean(opponent2?.result);

const hasTwoTeams = ({ opponent1, opponent2 }: MatchSides): boolean =>
  opponent1?.id != null && opponent2?.id != null;

/**
 * A finished bracket whose drawing still shows two teams waiting to play. Its
 * results are saved elsewhere, so the drawing is wrong, not the season.
 *
 * The final group does not count: a finished bracket often has a grand final
 * reset that nobody needed. A match in an unknown group does not count either.
 */
export const isFinishedWithUnplayedMatches = (
  bracketState: string | null | undefined,
  matches: readonly ViewerMatch[],
  groups: readonly BracketGroupRow[] | undefined
): boolean => {
  if (bracketState !== 'completed') return false;
  const groupNumbers = new Map((groups ?? []).map((group) => [group.id, group.number]));

  return matches.some((match) => {
    const groupNumber = groupNumbers.get(match.group_id);
    if (groupNumber === undefined || groupNumber === FINAL_GROUP_NUMBER) return false;
    return hasTwoTeams(match) && !hasStoredResult(match);
  });
};
