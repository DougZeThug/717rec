import { WeeklyPowerScoreTrend } from '@/types/powerScoreSnapshot';
import type { TeamStreakInfo, WeeklyUpset } from '@/types/weeklyRecap';

export interface UpsetRowProps {
  upset: WeeklyUpset;
}

export interface StreakRowProps {
  team: TeamStreakInfo;
}

export interface MoverRowProps {
  trend: WeeklyPowerScoreTrend;
  direction: 'up' | 'down';
}
