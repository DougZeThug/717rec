import { createContext } from 'react';

import type { CardFinishCorrection } from '@/types/seasonCard';

/** Null while a linked card checks its final. Ordinary profiles have no correction. */
export const FinishReview = createContext<CardFinishCorrection | null | undefined>(undefined);

export interface CardReview {
  requested: string;
  correction?: CardFinishCorrection;
}

/** Mask a denied placing only in this profile. Never change the shared query rows. */
export const correctedSeason = <T extends { seasonId: string }>(
  season: T,
  correction: CardFinishCorrection
): T =>
  season.seasonId === correction.seasonId
    ? {
        ...season,
        playoffRank: correction.runnerUp ? 2 : null,
        isChampion: false,
        isRunnerUp: correction.runnerUp,
        isTop3: correction.runnerUp,
        isPlaceUnderReview: !correction.runnerUp,
        isTiedPlace: false,
      }
    : season;
