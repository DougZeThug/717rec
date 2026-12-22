import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import {
  TimeslotMatchRowMobile,
  TimeslotTeamCell,
} from '@/components/schedule/timeslot-grouping/TimeslotGroupBits';
import { TeamTimeslot } from '@/types';

const base: TeamTimeslot = {
  id: '1',
  timeslot: '7:00 PM',
  team_id: 't1',
  match_date: '2026-05-01',
  created_at: '2026-05-01',
  is_back_to_back: false,
  is_double_header: false,
  pair_slot: null,
  match_sequence: 1,
  teams: { id: 't1', name: '', divisionName: 'Rec' },
};

describe('TimeslotMatchRowMobile', () => {
  it('does not create a team link when team name is missing', () => {
    render(<TimeslotMatchRowMobile teamTimeslot={base} />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  // The logo sits beside the name in the same link. A screen reader used to
  // hear "Rail Riders Rail Riders Rec".
  it('says the team name once in the card link', () => {
    render(
      <MemoryRouter>
        <TimeslotMatchRowMobile
          teamTimeslot={{ ...base, teams: { id: 't1', name: 'Rail Riders', divisionName: 'Rec' } }}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('link')).toHaveAccessibleName('Rail Riders Rec');
    expect(screen.queryByRole('img', { name: 'Rail Riders' })).not.toBeInTheDocument();
  });

  it('shows double-header badge on mobile rows', () => {
    const ts: TeamTimeslot = {
      ...base,
      is_double_header: true,
      teams: { id: 't1', name: 'Team One', divisionName: 'Rec' },
    };
    const dhInfo = new Map([['t1', ['7:00 PM', '9:00 PM']]]);
    render(
      <MemoryRouter>
        <TimeslotMatchRowMobile teamTimeslot={ts} doubleHeaderInfo={dhInfo} />
      </MemoryRouter>
    );
    expect(screen.getByText(/DH 7:00 PM\/9:00 PM/)).toBeInTheDocument();
  });

  it('shows a triple-header badge when a team has three start times', () => {
    const ts: TeamTimeslot = {
      ...base,
      is_double_header: true,
      teams: { id: 't1', name: 'Team One', divisionName: 'Rec' },
    };
    const thInfo = new Map([['t1', ['6:30 PM', '7:30 PM', '8:30 PM']]]);
    render(
      <MemoryRouter>
        <TimeslotMatchRowMobile teamTimeslot={ts} doubleHeaderInfo={thInfo} />
      </MemoryRouter>
    );
    expect(screen.getByText(/TH 6:30 PM\/7:30 PM\/8:30 PM/)).toBeInTheDocument();
  });
});

describe('TimeslotTeamCell', () => {
  const named: TeamTimeslot = {
    ...base,
    teams: { id: 't1', name: 'Team One', divisionName: 'Rec' },
  };

  const renderCell = (startTimes?: string[]) =>
    render(
      <MemoryRouter>
        <TimeslotTeamCell
          teamTimeslot={{ ...named, is_double_header: Boolean(startTimes) }}
          doubleHeaderInfo={new Map(startTimes ? [['t1', startTimes]] : [])}
        />
      </MemoryRouter>
    );

  it('uses the paper ink colour, not the old navy', () => {
    renderCell();
    const link = screen.getByText('Team One', { selector: 'a' });
    expect(link).toHaveClass('text-foreground');
    expect(link).not.toHaveClass('text-cornhole-navy');
  });

  // The logo and the name used to be two links to one page, with dead space
  // around them.
  it('is one link that fills the box, and shows where the keyboard is', () => {
    renderCell(['7:00 PM', '8:30 PM']);

    const link = screen.getByRole('link');
    expect(link).toHaveAccessibleName('Team One');
    expect(link).toHaveAttribute('href', '/teams/team-one');
    expect(link).toHaveClass('after:absolute', 'after:inset-0');
    expect(link).toHaveClass('focus-visible:after:outline-2', 'focus-visible:after:outline-ring');
    // The box is what the link fills: nothing between them is positioned.
    expect(link.closest('.relative')).toHaveClass('min-h-11', 'hover:bg-accent');
  });

  it('keeps the orange of a bye under the pointer', () => {
    render(
      <MemoryRouter>
        <TimeslotTeamCell teamTimeslot={named} isByeWeek doubleHeaderInfo={new Map()} />
      </MemoryRouter>
    );

    const box = screen.getByRole('link').closest('.relative');
    expect(box).toHaveClass('hover:bg-orange-100/50');
    expect(box).not.toHaveClass('hover:bg-accent');
  });

  it('is no link, and does not look like one, for a team with no name', () => {
    render(
      <MemoryRouter>
        <TimeslotTeamCell teamTimeslot={base} doubleHeaderInfo={new Map()} />
      </MemoryRouter>
    );

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    const box = screen.getByText('Unknown Team').closest('.relative');
    expect(box).not.toHaveClass('hover:bg-accent');
  });

  it('writes out a triple header, and nothing for one match', () => {
    const { unmount } = renderCell(['6:30 PM', '7:30 PM', '8:30 PM']);
    expect(screen.getByText('Triple Header (6:30 PM & 7:30 PM & 8:30 PM)')).toBeInTheDocument();
    unmount();

    renderCell();
    expect(screen.queryByText(/Header/)).not.toBeInTheDocument();
  });

  // In a narrow box the badge wraps, and "8:30" stood on one line, "PM)" on the next.
  it('never splits a start time over two lines', () => {
    renderCell(['7:00 PM', '8:30 PM']);

    expect(screen.getByText(/^Double Header/).textContent).toBe(
      'Double Header (7:00\u00A0PM & 8:30\u00A0PM)'
    );
  });
});
