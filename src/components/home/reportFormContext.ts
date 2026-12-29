import { createContext } from 'react';

import { createFormLoader } from '@/components/shared/formLoader';
import type { PendingMatch } from '@/hooks/usePendingScoresMatches';

// The score form (form library, schema checks, phone drawer) loads when a
// player first opens it, not with the page. A touch or focus on the button
// starts the download early.
export const scoreForm = createFormLoader(() =>
  import('./ScoreSubmissionModal').then((m) => m.ScoreSubmissionModal)
);

/** What the score report form was opened for. */
export interface ReportFormTarget {
  match: PendingMatch;
  isCorrection: boolean;
  /** Opened from the member's own card. */
  asMember: boolean;
  /** "Team A vs Team B", for spoken words. */
  matchName: string;
}

/** Which match the page's score report form is open for, and how to open it. */
export const ReportFormContext = createContext<{
  openId: string | null;
  openForm: (target: ReportFormTarget) => void;
}>({ openId: null, openForm: () => undefined });
