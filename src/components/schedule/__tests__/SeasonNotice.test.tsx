import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import SeasonNotice from '../SeasonNotice';

const renderNotice = (props: Partial<React.ComponentProps<typeof SeasonNotice>>) =>
  render(
    <MemoryRouter>
      <SeasonNotice phase="between" nextStart="2027-01-07" nothingAhead {...props} />
    </MemoryRouter>
  );

describe('SeasonNotice', () => {
  // Also with posted playoff nights ahead: their opponents are in the bracket.
  it.each([true, false])('sends the reader to the bracket in the playoffs (%s)', (nothingAhead) => {
    renderNotice({ phase: 'playoffs', nothingAhead });

    expect(screen.getByRole('heading', { name: 'Playoffs are on' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'The regular season is over. Playoff match-ups and results are on the Playoffs page.'
      )
    ).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Go to Playoffs' });
    expect(link).toHaveAttribute('href', '/playoffs');
    expect(link).toHaveClass('min-h-11');
  });

  it('names the first day of the next season between seasons', () => {
    renderNotice({});

    expect(screen.getByRole('heading', { name: 'Between seasons' })).toBeInTheDocument();
    expect(screen.getByText('The next season starts Thursday, January 7.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See past seasons' })).toHaveAttribute(
      'href',
      '/history'
    );
  });

  it('leaves the date out when nobody has set it', () => {
    renderNotice({ nextStart: null });

    expect(screen.getByRole('heading', { name: 'Between seasons' })).toBeInTheDocument();
    expect(screen.queryByText(/next season/)).not.toBeInTheDocument();
  });

  it.each([
    ['in a season', { phase: 'season' }],
    ['when the page does not know', { phase: 'unknown' }],
    ['between seasons with a night ahead', { nothingAhead: false }],
  ] as const)('draws nothing %s', (_name, props) => {
    expect(renderNotice(props).container).toBeEmptyDOMElement();
  });
});
