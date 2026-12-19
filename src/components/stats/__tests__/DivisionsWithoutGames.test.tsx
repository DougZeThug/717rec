import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { DivisionsWithoutGames } from '../DivisionsWithoutGames';

const divisions = [{ name: 'Competitive', teams: 10 }];

const renderBlock = (props: Partial<React.ComponentProps<typeof DivisionsWithoutGames>>) =>
  render(
    <MemoryRouter>
      <DivisionsWithoutGames status="No games yet" divisions={divisions} {...props} />
    </MemoryRouter>
  );

// Standings, cold load (2026-12-18): the history link appeared once the
// season arrived and pushed Career Statistics down (layout shift).
describe('DivisionsWithoutGames, the history link line', () => {
  it('keeps the line empty, and hidden, while the season loads', () => {
    renderBlock({ reserveHistoryLink: true });

    const space = screen.getByTestId('history-link-space');
    expect(space).toHaveAttribute('aria-hidden', 'true');
    // The link's own height (min-h-11) and top margin, so nothing moves.
    expect(space).toHaveClass('min-h-11', 'mt-1');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('puts the link in that line in the off-season', () => {
    renderBlock({ showHistoryLink: true, reserveHistoryLink: false });

    expect(screen.getByRole('link', { name: /Last season/ })).toHaveClass('min-h-11', 'mt-1');
    expect(screen.queryByTestId('history-link-space')).not.toBeInTheDocument();
  });

  it('keeps no line once the season is known and the link is not shown', () => {
    renderBlock({});

    expect(screen.queryByTestId('history-link-space')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
