import { format, isValid, parseISO } from 'date-fns';

import { formatDatelineDate, formatLocalSpokenDay } from '@/utils/dateline';

// Class fragments for a match row. The base classes stay inline in the JSX via cn().
export interface RowStyleFragments {
  iconColor: string;
  dateColor: string;
  bulletColor: string;
  myLogoRing: string;
  teamNameColor: string;
  scoreNeutral: string;
  scoreDashColor: string;
  vsColor: string;
  opponentLogoRing: string;
  chevronColor: string;
}

export const DEFAULT_ROW_STYLES: RowStyleFragments = {
  iconColor: 'text-muted-foreground',
  dateColor: 'text-muted-foreground',
  bulletColor: 'text-muted-foreground/50',
  myLogoRing: 'ring-2 ring-primary/20 group-hover:ring-primary/40',
  teamNameColor: 'text-foreground',
  scoreNeutral: 'text-foreground',
  scoreDashColor: 'text-muted-foreground',
  vsColor: 'text-muted-foreground',
  opponentLogoRing: 'ring-2 ring-muted/30 group-hover:ring-muted/50',
  chevronColor: 'text-muted-foreground/50 group-hover:text-primary',
};

// Color for one side's score: green if winning, red if losing, neutral if tied.
export const scoreColor = (self: number, other: number, neutral: string): string =>
  self > other ? 'text-green-500' : self < other ? 'text-red-500' : neutral;

// Human-readable date/time parts for a match, or sensible fallbacks.
export const matchDateParts = (dateStr: string | undefined) => {
  const matchDate = dateStr ? parseISO(dateStr) : null;
  const isValidDate = matchDate && isValid(matchDate);
  return {
    formattedDate: isValidDate ? formatDatelineDate(matchDate) : 'Date TBD',
    spokenDate: isValidDate ? formatLocalSpokenDay(matchDate) : null,
    formattedTime: isValidDate ? format(matchDate, 'h:mm a') : null,
  };
};
