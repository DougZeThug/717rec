import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { Match, TeamTimeslot } from '@/types';

import { useScheduleFiltering } from '../useScheduleFiltering';

const membership = vi.hoisted(() => vi.fn((): unknown => null));

vi.mock('@/hooks/useDivisions', () => ({
  useDivisions: () => ({
    divisions: [
      { id: 'd1', name: 'Competitive', display_division: 'Competitive', division_weight: 3 },
    ],
  }),
}));
vi.mock('@/hooks/useTeamMembership', () => ({
  useTeamMembership: () => ({ activeMembership: membership() }),
}));

const makeMatch = (id: string, team1: string, team2: string, location?: string) =>
  ({
    id,
    team1Details: { name: team1 },
    team2Details: { name: team2 },
    location,
  }) as unknown as Match;

const MATCHES = [
  makeMatch('m1', 'Fake Team Alpha', 'Fake Team Bravo', 'Court 1'),
  makeMatch('m2', 'Fake Team Charlie', 'Fake Team Delta', 'Court 2'),
  makeMatch('m3', 'Fake Team Echo', 'Fake Team Alpha', 'Court 3'),
];

const search = (searchTerm: string, matches = MATCHES) =>
  renderHook(() =>
    useScheduleFiltering({
      division: 'all',
      team: 'all',
      matches,
      searchTerm,
      groupedTimeslots: {},
    })
  ).result.current.filteredMatches.map((match) => match.id);

describe('useScheduleFiltering search', () => {
  it('finds matches by either team name, ignoring case', () => {
    expect(search('ALPHA')).toEqual(['m1', 'm3']);
    expect(search('delta')).toEqual(['m2']);
  });

  it('does not find a match by its stored place, which no card shows', () => {
    expect(search('court 2')).toEqual([]);
  });

  it('finds a team that has Court in its name', () => {
    const courtly = makeMatch('m4', 'Court Jesters', 'Fake Team Golf', 'Court 9');
    expect(search('court', [...MATCHES, courtly])).toEqual(['m4']);
  });

  it('finds the same matches with a space at the end as without one', () => {
    // A phone keyboard often adds a space after a word.
    expect(search('alpha ')).toEqual(search('alpha'));
    expect(search('alpha ')).toEqual(['m1', 'm3']);
  });

  it('finds the same matches with a space at the start as without one', () => {
    expect(search(' alpha')).toEqual(['m1', 'm3']);
    expect(search('  alpha  ')).toEqual(['m1', 'm3']);
  });

  it('counts a space inside the text', () => {
    expect(search('team alpha')).toEqual(['m1', 'm3']);
    expect(search('team  alpha')).toEqual([]);
  });

  it('treats spaces alone as no search at all', () => {
    expect(search('   ')).toEqual(['m1', 'm2', 'm3']);
    expect(search('')).toEqual(['m1', 'm2', 'm3']);
  });

  it('still finds nothing for text that matches nothing, with or without a trailing space', () => {
    expect(search('zzzz')).toEqual([]);
    expect(search('zzzz ')).toEqual([]);
  });
});

describe('useScheduleFiltering search on Timeslots', () => {
  const slot = (id: string, name: string) =>
    ({ id, team_id: id, teams: { id, name, divisionName: null } }) as unknown as TeamTimeslot;
  const groupedTimeslots = {
    '6:30 PM': [slot('t1', 'Fake Team Alpha'), slot('t2', 'Fake Team Bravo')],
    '7:00 PM': [slot('t3', 'Fake Team Charlie')],
  };
  const times = (searchTerm: string) =>
    Object.keys(
      renderHook(() =>
        useScheduleFiltering({
          division: 'all',
          team: 'all',
          matches: MATCHES,
          searchTerm,
          groupedTimeslots,
        })
      ).result.current.visibleTimeslots
    );

  it('keeps the times with a team of that name', () => {
    expect(times(' ALPHA ')).toEqual(['6:30 PM']);
    expect(times('zzzz')).toEqual([]);
    expect(times('  ')).toEqual(['6:30 PM', '7:00 PM']);
  });
});

// What the page says is on must be what really narrows the lists: an old link
// can name a division the league no longer has, or My team for a visitor.
describe('useScheduleFiltering chips', () => {
  const chips = (division: string, team: 'all' | 'mine') =>
    renderHook(() =>
      useScheduleFiltering({
        division,
        team,
        matches: MATCHES,
        searchTerm: '',
        groupedTimeslots: {},
      })
    ).result.current;

  it('reports the division only when the league has it', () => {
    expect(chips('competitive', 'all').selectedDivision?.label).toBe('Competitive');
    expect(chips('hyperbolic', 'all').selectedDivision).toBeNull();
    expect(chips('all', 'all').selectedDivision).toBeNull();
  });

  it('reports My team only for a member with an approved team', () => {
    expect(chips('all', 'mine').isMyTeamOn).toBe(false);

    membership.mockReturnValue({ team_id: 't1', is_approved: false });
    expect(chips('all', 'mine').isMyTeamOn).toBe(false);

    membership.mockReturnValue({ team_id: 't1', is_approved: true });
    expect(chips('all', 'mine').isMyTeamOn).toBe(true);
    expect(chips('all', 'all').isMyTeamOn).toBe(false);
  });
});
