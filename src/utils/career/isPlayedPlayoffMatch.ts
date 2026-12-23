import type { PlayoffMatchData } from './types';

/**
 * True when two teams met. A bye is stored as a playoff match with a winner
 * and one empty team slot: nobody played it, so it is not a win to show.
 */
export const isPlayedPlayoffMatch = (
  match: Pick<PlayoffMatchData, 'team1_id' | 'team2_id'>
): boolean => Boolean(match.team1_id && match.team2_id);
