import { formatOrdinal } from '@/utils/percentileUtils';

import { PLACE_UNDER_REVIEW } from './playoffPlace';
import type { PlayoffFinish } from './types';

/**
 * The word for a playoff finish. The stored title and runner-up flags win,
 * so the list says "Champion" exactly as often as the Championships count
 * (which counts the flag). Otherwise the stored place: "3rd place". A team that
 * played but has no stored place reads "Place under review".
 *
 * The flags win even over a place that disagrees with them (one live row,
 * Summer 2 2025 Intermediate 1, has the title flag on a 3rd place): the
 * count and the list must not tell two stories.
 */
export const playoffFinishLabel = (finish: PlayoffFinish): string => {
  if (finish.champion) return 'Champion';
  if (finish.runner_up) return 'Runner-up';
  if (finish.rank === null) return PLACE_UNDER_REVIEW;
  return `${formatOrdinal(finish.rank)} place`;
};
