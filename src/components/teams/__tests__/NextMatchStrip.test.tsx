import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Match } from '@/types';

import NextMatchStrip from '../NextMatchStrip';

const makeMatch = (date: string) =>
  ({
    id: 'match-9',
    team1Id: 'team-1',
    team2Id: 'team-2',
    date,
    team1Details: { name: 'Three Amigos', image_url: null, logo_url: null },
    team2Details: { name: 'Baggin Rights', image_url: null, logo_url: null },
  }) as unknown as Match;

const renderStrip = (date: string) =>
  render(
    <MemoryRouter>
      <NextMatchStrip match={makeMatch(date)} teamId="team-1" />
    </MemoryRouter>
  );

// The team page prints the next match in league time (America/New_York), not
// the device clock, and links to that league night on the schedule.
// Node reads process.env.TZ again whenever it changes.
describe.each(['America/New_York', 'America/Los_Angeles', 'UTC', 'Asia/Tokyo'])(
  'NextMatchStrip on a device in %s',
  (zone) => {
    const originalTz = process.env.TZ;
    beforeAll(() => {
      process.env.TZ = zone;
    });
    afterAll(() => {
      process.env.TZ = originalTz;
    });

    it.each([
      // 9 PM Thu 17 Dec is stored as 02:00 UTC on Friday.
      [
        '2026-12-18T02:00:00.000Z',
        'THU 12.17.26',
        'Thursday, December 17, 2026',
        '9:00 PM',
        '2026-12-17',
      ],
      [
        '2026-12-17T23:30:00.000Z',
        'THU 12.17.26',
        'Thursday, December 17, 2026',
        '6:30 PM',
        '2026-12-17',
      ],
      // The first Thursdays after the clocks change (EST, then EDT).
      [
        '2026-11-06T02:00:00.000Z',
        'THU 11.05.26',
        'Thursday, November 5, 2026',
        '9:00 PM',
        '2026-11-05',
      ],
      [
        '2026-03-13T01:00:00.000Z',
        'THU 03.12.26',
        'Thursday, March 12, 2026',
        '9:00 PM',
        '2026-03-12',
      ],
    ])('prints %s as %s at %s and links the night', (date, printed, spoken, time, night) => {
      renderStrip(date);

      expect(screen.getByText(printed)).toBeInTheDocument();
      expect(screen.getByText(spoken)).toHaveClass('sr-only');
      expect(screen.getByText(time)).toBeInTheDocument();
      expect(screen.getByRole('link')).toHaveAttribute(
        'href',
        `/schedule?date=${night}#match-match-9`
      );
    });
  }
);

// The opponent's logo sits beside "vs {name}" in the same link, so it is not
// named too: a screen reader used to hear "Next match 717 vs 717 …".
describe('NextMatchStrip link name', () => {
  it('says the opponent once', () => {
    renderStrip('2026-12-17T23:30:00.000Z');

    expect(screen.getByRole('link')).toHaveAccessibleName(
      /^Next match vs Baggin Rights Thursday, December 17, 2026/u
    );
    expect(screen.queryByRole('img', { name: 'Baggin Rights' })).not.toBeInTheDocument();
  });
});
