import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../ScoreholioFrame', () => ({
  ScoreholioFrame: ({ title }: { title: string }) => <div>frame {title}</div>,
}));
vi.mock('../LiveCourtScores', () => ({
  LiveCourtScores: ({ gameId, courts }: { gameId: string; courts: number[] }) => (
    <div>
      native {gameId} {courts.join(',')}
    </div>
  ),
}));

import { LiveBlindDrawView } from '../LiveBlindDrawView';

// Radix tabs switch on mouse down, not click.
const openTab = (name: string) =>
  fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0 });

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
    expect(screen.getByRole('tab', { name: 'Dashboard' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('frame Draw — Dashboard')).toBeInTheDocument();

    openTab('Bracket');
    expect(screen.getByText('frame Draw — Bracket')).toBeInTheDocument();

    openTab('Court scores');
    expect(screen.getByText('frame Court 1 live score')).toBeInTheDocument();
  });

  it('opens on Live scores when the overlay key, tournament and courts are set', () => {
    render(
      <LiveBlindDrawView
        overlayKey="sh_ovl_x"
        settings={{
          title: 'Draw',
          dashboardUrl: 'https://app.scoreholio.com/d',
          bracketUrl: null,
          courtUrls: [],
          overlayGameId: 'g1',
          overlayCourts: [1, 2],
        }}
      />
    );
    expect(screen.getByRole('tab', { name: 'Live scores' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByText('native g1 1,2')).toBeInTheDocument();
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
