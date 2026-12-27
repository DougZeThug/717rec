import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { RoundStatusLine } from '../RoundStatusLine';

type Props = React.ComponentProps<typeof RoundStatusLine>;

const base: Props = {
  saved: null,
  refusedRound: null,
  isOnline: true,
  heldCount: 0,
  roundNumber: 5,
  hasScores: false,
  isSubmitting: false,
  hasFailed: false,
};
const saved = { round: 4, at: 1 };

describe('RoundStatusLine', () => {
  it.each<[string, Partial<Props>, string]>([
    ['nothing tapped', {}, ''],
    ['a draft', { hasScores: true }, 'Round 5 is on this phone only. Not saved yet.'],
    ['on its way', { hasScores: true, isSubmitting: true }, 'Sending the round to the league…'],
    [
      'refused',
      { hasScores: true, hasFailed: true },
      'Round 5 did not save. Your scores are still here. Press Save Round again.',
    ],
    ['held, then refused', { refusedRound: 5 }, 'Round 5 did not save. Enter it again.'],
    ['saved', { saved }, 'Round 4 saved to the league.'],
    [
      'no signal',
      { isOnline: false },
      'No signal. Press Save Round anyway: it sends when the signal is back. Keep this page open.',
    ],
    [
      'held',
      { isOnline: false, heldCount: 2 },
      'No signal. 2 rounds held, not sent. Keep this page open.',
    ],
    ['back online', { heldCount: 1 }, 'Sending 1 round held on this phone…'],
  ])('%s', (_name, props, text) => {
    render(<RoundStatusLine {...base} {...props} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      new RegExp(`^${text.replace(/[.]/g, '\\.')}$`)
    );
  });

  it('does not call an undone round saved', () => {
    render(<RoundStatusLine {...base} saved={saved} roundNumber={4} />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
