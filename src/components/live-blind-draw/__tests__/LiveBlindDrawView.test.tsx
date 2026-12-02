import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../ScoreholioFrame', () => ({
  ScoreholioFrame: ({ title }: { title: string }) => <div>frame {title}</div>,
}));
vi.mock('../LiveCourtScores', () => ({ LiveCourtScores: () => <div>native</div> }));

import { LiveBlindDrawView } from '../LiveBlindDrawView';

describe('LiveBlindDrawView', () => {
  it('shows dashboard, bracket and court tabs, opening on the dashboard', () => {
    render(
      <LiveBlindDrawView
        settings={{
          title: 'Draw',
          dashboardUrl: 'https://app.scoreholio.com/d',
          bracketUrl: 'https://app.scoreholio.com/b',
          courtUrls: ['https://app.scoreholio.com/c1'],
        }}
      />
    );
    expect(screen.getByRole('tab', { name: 'Dashboard' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByRole('tab', { name: 'Bracket' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Court scores' })).toBeInTheDocument();
  });

  it('shows court widgets alone without tabs', () => {
    render(
      <LiveBlindDrawView
        settings={{
          title: 'Draw',
          dashboardUrl: null,
          bracketUrl: null,
          courtUrls: ['https://app.scoreholio.com/c1', 'https://app.scoreholio.com/c2'],
        }}
      />
    );
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByText('frame Court 2 live score')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open in scoreholio/i })).toHaveAttribute(
      'href',
      'https://app.scoreholio.com/c1'
    );
  });
});
