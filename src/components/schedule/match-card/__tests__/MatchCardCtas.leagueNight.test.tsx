import { render, screen } from '@testing-library/react';
import React from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';

vi.mock('@/components/transitions/TransitionLink', () => ({
  TransitionLink: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

vi.mock('@/components/live-scoring/MatchRecapDialog', () => ({
  MatchRecapDialog: () => <div data-testid="recap-dialog" />,
}));

import { MatchCardCtas } from '../MatchCardCtas';

// "Watch live" shows on the league night: the match's date in league time
// (America/New_York), whatever zone the phone is in. Node reads process.env.TZ
// again whenever it changes.
const ZONES = ['America/New_York', 'America/Los_Angeles', 'UTC', 'Asia/Tokyo'];

// 9 PM Eastern, Thursday 17 Dec 2026, stored as 02:00Z on Friday.
const NINE_PM_THURSDAY = '2026-12-18T02:00:00.000Z';

const match: Match = {
  id: 'match-1',
  team1Id: 't1',
  team2Id: 't2',
  date: NINE_PM_THURSDAY,
  iscompleted: false,
};

// 6:30 PM Eastern the same night, stored as 23:30Z on Thursday.
const EARLY_SLOT = { ...match, id: 'match-2', date: '2026-12-17T23:30:00.000Z' };

const renderCtas = (shown: Match = match) =>
  render(
    <MatchCardCtas match={shown} isCompleted={false} canScore={false} team1Name="A" team2Name="B" />
  );

describe.each(ZONES)('Watch live on a device in %s', (zone) => {
  const originalTz = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = zone;
  });
  afterAll(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const at = (iso: string) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(iso));
  };

  it('shows at 8:30 PM Eastern on the night (Friday already in Tokyo and UTC)', () => {
    at('2026-12-18T01:30:00.000Z');
    renderCtas();
    expect(screen.getByText('Watch live')).toBeInTheDocument();
  });

  it('shows at noon Eastern on the day (2 AM Friday in Tokyo)', () => {
    at('2026-12-17T17:00:00.000Z');
    renderCtas();
    expect(screen.getByText('Watch live')).toBeInTheDocument();
  });

  // The game is stored on Thursday UTC and "now" is Friday UTC, but both are
  // Thursday night in Eastern.
  it('shows for the 6:30 PM game at 9:30 PM Eastern', () => {
    at('2026-12-18T02:30:00.000Z');
    renderCtas(EARLY_SLOT);
    expect(screen.getByText('Watch live')).toBeInTheDocument();
  });

  it('does not show at 10 PM Wednesday Eastern (already Thursday in Tokyo)', () => {
    at('2026-12-17T03:00:00.000Z');
    renderCtas();
    expect(screen.queryByText('Watch live')).not.toBeInTheDocument();
  });

  it('does not show after midnight Eastern, once the night is over', () => {
    at('2026-12-18T05:30:00.000Z');
    renderCtas();
    expect(screen.queryByText('Watch live')).not.toBeInTheDocument();
  });
});
