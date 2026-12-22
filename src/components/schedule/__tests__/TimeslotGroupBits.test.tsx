import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import {
  TimeslotMatchRow,
  TimeslotMatchRowMobile,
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

describe('TimeslotMatchRow team link colour', () => {
  const named: TeamTimeslot = {
    ...base,
    teams: { id: 't1', name: 'Team One', divisionName: 'Rec' },
  };

  const renderRow = () =>
    render(
      <MemoryRouter>
        <TimeslotMatchRow teamTimeslot={named} teamIndex={0} doubleHeaderInfo={new Map()} />
      </MemoryRouter>
    );

  it('uses the paper ink colour, not the old navy', () => {
    renderRow();
    // The name link. The logo beside it is a link to the same team, also
    // named by the team (not by its initials).
    const link = screen.getByText('Team One', { selector: 'a' });
    expect(link).toHaveClass('text-foreground');
    expect(link).not.toHaveClass('text-cornhole-navy');
  });
});
