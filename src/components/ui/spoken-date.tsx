import React from 'react';

interface SpokenDateProps {
  /** The printed dateline, such as "THU 12.10.26". */
  printed: string;
  /** The same date in words, such as "Thursday, December 10, 2026". */
  spoken?: string | null;
}

/**
 * A printed dateline that screen readers hear as words, not as digits.
 * Without a spoken form it prints the dateline as plain text.
 */
export const SpokenDate: React.FC<SpokenDateProps> = ({ printed, spoken }) =>
  spoken ? (
    <>
      <span aria-hidden="true">{printed}</span>
      <span className="sr-only">{spoken}</span>
    </>
  ) : (
    printed
  );
