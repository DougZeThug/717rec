import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import type { StakesSplit } from '@/utils/history/stakesSplit';

import StakesSplitLead from '../StakesSplitLead';

const side = (teamId: string, teamName: string, regular: number, playoffs: number) => ({
  team: { teamId, teamName, hasPage: true, logoUrl: null },
  regular,
  playoffs,
});

const show = (meeting: StakesSplit['meeting']) =>
  render(
    <StakesSplitLead
      split={{
        headline: '7 wins each. Quarry Owls won 3 of the 4 playoff matches.',
        matches: 14,
        meetings: 14,
        regularLeader: side('t1', 'Harbor Hawks', 6, 1),
        playoffLeader: side('t2', 'Quarry Owls', 4, 3),
        meeting,
      }}
    />,
    { wrapper: MemoryRouter }
  );

describe('StakesSplitLead', () => {
  it.each<[string, StakesSplit['meeting']]>([
    ['Week 8 · Head to head, all seasons', { kind: 'week', week: 8 }],
    ['These playoffs · Head to head, all seasons', { kind: 'playoffs' }],
    [
      // 9 PM on October 22 in the league is October 23 in UTC.
      'From the archive · Last met October 22, 2026',
      { kind: 'archive', lastMet: { date: '2026-10-23T01:00:00Z' } },
    ],
    [
      'From the archive · Last met Fall 2026 playoffs',
      { kind: 'archive', lastMet: { playoffSeason: 'Fall 2026' } },
    ],
    ['From the archive', { kind: 'archive', lastMet: null }],
  ])('says where the story comes from: %s', (line, meeting) => {
    show(meeting);
    expect(screen.getByText(line)).toBeVisible();
  });

  it('labels the wins and the tie visually and aloud, and links to all eleven results', () => {
    render(
      <StakesSplitLead
        split={{
          headline:
            'Quarry Owls won 7 of 10 decided matches. Harbor Hawks won all 3 decided regular-season matches.',
          matches: 10,
          meetings: 11,
          regularLeader: side('t1', 'Harbor Hawks', 3, 0),
          playoffLeader: side('t2', 'Quarry Owls', 0, 7),
          meeting: { kind: 'playoffs' },
        }}
      />,
      { wrapper: MemoryRouter }
    );
    expect(screen.getByText('Regular season wins · 1 tie')).toBeVisible();
    expect(
      screen.getByText('Regular season wins · 1 tie: Harbor Hawks 3, Quarry Owls 0.')
    ).toHaveClass('sr-only');
    expect(screen.getByText('Playoffs: Harbor Hawks 0, Quarry Owls 7.')).toHaveClass('sr-only');
    expect(screen.getByRole('link', { name: 'See the 11 matches' })).toHaveAttribute(
      'href',
      '/compare?team1=t1&team2=t2&matches=all'
    );
  });

  // Its result is in before the week is finished: new, not from the archive.
  it('says "Tonight" about a match that is already over tonight', () => {
    vi.useFakeTimers({ now: new Date('2026-10-23T02:00:00Z'), toFake: ['Date'] });
    onTestFinished(() => void vi.useRealTimers());
    show({ kind: 'archive', lastMet: { date: '2026-10-22T23:30:00Z' } });
    expect(screen.getByText('Tonight · Head to head, all seasons')).toBeVisible();
  });
});
