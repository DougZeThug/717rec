import type { RankingSortField } from '@/utils/rankingUtils';

import type { SortDirection } from './types';

/** How the page names the column the standings are ranked by. */
export const SORT_LABELS: Record<RankingSortField, string> = {
  powerScore: 'Power Score',
  winPercentage: 'Win %',
  sos: 'SOS',
  wins: 'Wins',
  gamesWon: 'Games won',
  gameWinPercentage: 'Game %',
  streak: 'Streak',
  teamName: 'Team name',
};

/** The columns the phone's "Ranked by" picker always offers. */
export const PHONE_SORTS: readonly RankingSortField[] = [
  'powerScore',
  'winPercentage',
  'sos',
  'wins',
];

/** The direction in words: "highest first", or "A to Z" for the team name. */
export const sortDirectionWords = (field: string, direction: SortDirection): string => {
  if (field === 'teamName') return direction === 'asc' ? 'A to Z' : 'Z to A';
  return direction === 'desc' ? 'highest first' : 'lowest first';
};
