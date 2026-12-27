import React from 'react';

import type { TicketFocus } from '@/utils/ticketFocus';

import type { MatchWithOpponent } from './myMatchesTypes';

/** Asks which match to resume when more than one is being scored. Else nothing. */
export const ResumeQuestion: React.FC<{ rows: MatchWithOpponent[]; focus: TicketFocus }> = ({
  rows,
  focus,
}) => {
  const names = rows
    .filter(({ match }) => focus.conflictIds.includes(match.id))
    .map(({ opponent }) => opponent.name);
  if (names.length === 0) return null;
  return (
    <p className="border-t border-paper-ink px-3 py-2 text-sm dark:border-paper-cream/60">
      {names.length} matches are being scored: {names.join(' and ')}. Which one do you want to
      resume?
    </p>
  );
};
