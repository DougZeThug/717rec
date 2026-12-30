import type { SeasonLeaders } from '@/utils/history/checkedSeasonRows';

import { SeasonData } from './useSeasonAccordionViewModel';

export interface Season {
  id: string;
  name: string;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  playoffs_active?: boolean | null;
}

/** The leader of each figure; null while a corrected record could hold it. */
export type Highlights = SeasonLeaders<SeasonData>;
