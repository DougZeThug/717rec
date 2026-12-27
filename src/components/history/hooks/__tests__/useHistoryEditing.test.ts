import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EditableTeam, useHistoryEditing } from '../useHistoryEditing';

const team = (
  team_id: string,
  division_name: string,
  playoff_rank: number | null,
  match_wins = 0
): EditableTeam => ({
  team_id,
  season_id: 'season-1',
  team_name: team_id.toUpperCase(),
  team_logo_url: null,
  team_image_url: null,
  division_name,
  playoff_rank,
  match_wins,
  match_losses: 0,
  game_wins: 0,
  game_losses: 0,
  sos: null,
  power_score: null,
  champion: false,
  runner_up: false,
});

const initialTeams = [
  team('a', 'Competitive', 1),
  team('b', 'Competitive', 2),
  team('c', 'Recreational', 1),
];

afterEach(() => vi.resetAllMocks());

describe('useHistoryEditing', () => {
  it('starts clean and sorts teams by playoff rank', () => {
    const { result } = renderHook(() =>
      useHistoryEditing({ initialTeams: [...initialTeams].reverse(), seasonId: 'season-1' })
    );

    expect(result.current.hasChanges).toBe(false);
    expect(result.current.divisions).toEqual(['Competitive', 'Recreational']);
    expect(result.current.getTeamsByDivision('competitive').map((item) => item.team_id)).toEqual([
      'a',
      'b',
    ]);
  });

  it('reorders teams within a division and reports only changed rows', () => {
    const { result } = renderHook(() => useHistoryEditing({ initialTeams, seasonId: 'season-1' }));

    act(() => result.current.reorderTeamInDivision('Competitive', 0, 1));

    expect(result.current.getTeamsByDivision('Competitive').map((item) => item.team_id)).toEqual([
      'b',
      'a',
    ]);
    expect(result.current.getChanges()).toHaveLength(2);
    expect(result.current.hasChanges).toBe(true);
  });

  it('moves a team and makes ranks consecutive in both divisions', () => {
    const { result } = renderHook(() => useHistoryEditing({ initialTeams, seasonId: 'season-1' }));

    act(() => result.current.moveTeam('b', 'Recreational', 0));

    expect(result.current.getTeamsByDivision('Competitive')).toEqual([
      expect.objectContaining({ team_id: 'a', playoff_rank: 1 }),
    ]);
    expect(result.current.getTeamsByDivision('Recreational')).toEqual([
      expect.objectContaining({ team_id: 'b', playoff_rank: 1 }),
      expect.objectContaining({ team_id: 'c', playoff_rank: 2 }),
    ]);
  });

  it('keeps the order of teams that were not moved when a team joins their division', () => {
    // The moved team sits between the other two in the source array. An
    // inconsistent sort used to swap 'x' and 'y' here, so their saved ranks
    // changed even though nobody moved them.
    const teams = [
      team('y', 'Competitive', 2),
      team('m', 'Recreational', 1),
      team('x', 'Competitive', 1),
    ];
    const { result } = renderHook(() =>
      useHistoryEditing({ initialTeams: teams, seasonId: 'season-1' })
    );

    act(() => result.current.moveTeam('m', 'Competitive', 2));

    expect(result.current.getTeamsByDivision('Competitive')).toEqual([
      expect.objectContaining({ team_id: 'x', playoff_rank: 1 }),
      expect.objectContaining({ team_id: 'y', playoff_rank: 2 }),
      expect.objectContaining({ team_id: 'm', playoff_rank: 3 }),
    ]);
    expect(result.current.getChanges().map((item) => item.team_id)).toEqual(['m']);
  });

  it('places the moved team at the end when the drop index is past the last team', () => {
    const { result } = renderHook(() => useHistoryEditing({ initialTeams, seasonId: 'season-1' }));

    act(() => result.current.moveTeam('c', 'Competitive', 99));

    expect(result.current.getTeamsByDivision('Competitive').map((item) => item.team_id)).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(result.current.getTeamsByDivision('Competitive')[2].playoff_rank).toBe(3);
  });

  describe('shared places', () => {
    // A real bracket shape: the two losers of a round share a place.
    const tiedDivision = [
      { ...team('c1', 'Competitive', 1), champion: true },
      { ...team('c2', 'Competitive', 2), runner_up: true },
      team('c3', 'Competitive', 3),
      team('c4', 'Competitive', 4),
      team('c5a', 'Competitive', 5),
      team('c5b', 'Competitive', 5),
      team('c7a', 'Competitive', 7),
      team('c7b', 'Competitive', 7),
    ];
    const smallDivision = [
      team('r1', 'Recreational', 1),
      team('r2', 'Recreational', 2),
      team('r3', 'Recreational', 3),
      team('r4', 'Recreational', 4),
      team('r5', 'Recreational', 5),
    ];
    const setup = (teams: EditableTeam[]) =>
      renderHook(() => useHistoryEditing({ initialTeams: teams, seasonId: 'season-1' })).result;
    const places = (result: ReturnType<typeof setup>, division: string) =>
      result.current
        .getTeamsByDivision(division)
        .map((item) => `${item.team_id}:${item.playoff_rank ?? '-'}`);

    it('keeps the ties of the division when two other teams swap', () => {
      const result = setup(tiedDivision);

      act(() => result.current.reorderTeamInDivision('Competitive', 2, 3));

      expect(places(result, 'Competitive')).toEqual([
        'c1:1',
        'c2:2',
        'c4:3',
        'c3:4',
        'c5a:5',
        'c5b:5',
        'c7a:7',
        'c7b:7',
      ]);
      // Only the two teams that swapped are saved.
      expect(result.current.getChanges().map((item) => item.team_id)).toEqual(['c3', 'c4']);
    });

    it('keeps the ties of the division a team leaves', () => {
      const result = setup([...tiedDivision, ...smallDivision]);

      act(() => result.current.moveTeam('c4', 'Recreational', 0));

      expect(places(result, 'Competitive')).toEqual([
        'c1:1',
        'c2:2',
        'c3:3',
        'c5a:4',
        'c5b:4',
        'c7a:6',
        'c7b:6',
      ]);
    });

    it('keeps the ties of the division a team joins', () => {
      const result = setup([...tiedDivision, ...smallDivision]);

      act(() => result.current.moveTeam('r1', 'Competitive', 4));

      expect(places(result, 'Competitive')).toEqual([
        'c1:1',
        'c2:2',
        'c3:3',
        'c4:4',
        'r1:5',
        'c5a:6',
        'c5b:6',
        'c7a:8',
        'c7b:8',
      ]);
    });

    it.each([
      { index: 4, expected: ['r4:4', 'c5a:5', 'r5:6'] },
      { index: 5, expected: ['r4:4', 'r5:5', 'c5a:6'] },
    ])('does not tie a moved #5 with the #5 already there (drop at $index)', (drop) => {
      const result = setup([...tiedDivision, ...smallDivision]);

      act(() => result.current.moveTeam('c5a', 'Recreational', drop.index));

      expect(places(result, 'Recreational')).toEqual(['r1:1', 'r2:2', 'r3:3', ...drop.expected]);
      // The other half of the old tie is alone now.
      expect(places(result, 'Competitive').slice(4)).toEqual(['c5b:5', 'c7a:6', 'c7b:6']);
    });

    it('joins a team from another division dropped between two tied teams', () => {
      const result = setup([...tiedDivision, ...smallDivision]);

      act(() => result.current.moveTeam('r1', 'Competitive', 5));

      expect(places(result, 'Competitive').sort()).toEqual([
        'c1:1',
        'c2:2',
        'c3:3',
        'c4:4',
        'c5a:5',
        'c5b:5',
        'c7a:8',
        'c7b:8',
        'r1:5',
      ]);
    });

    it('joins a team of the same division dropped between two tied teams', () => {
      const result = setup(tiedDivision);

      // Drop the last team on the second #5: it lands between the two.
      act(() => result.current.reorderTeamInDivision('Competitive', 7, 5));

      expect(places(result, 'Competitive').sort()).toEqual([
        'c1:1',
        'c2:2',
        'c3:3',
        'c4:4',
        'c5a:5',
        'c5b:5',
        'c7a:8',
        'c7b:5',
      ]);
    });

    it.each([
      [4, 5],
      [5, 4],
    ])('changes nothing when a team moves inside its own tie (%i to %i)', (from, to) => {
      const result = setup(tiedDivision);

      act(() => result.current.reorderTeamInDivision('Competitive', from, to));

      expect(result.current.teams).toEqual(tiedDivision);
      expect(result.current.hasChanges).toBe(false);
    });

    it('splits a tie when one of its teams is dropped on a better place', () => {
      const result = setup(tiedDivision);

      act(() => result.current.reorderTeamInDivision('Competitive', 5, 3));

      expect(places(result, 'Competitive').slice(3)).toEqual([
        'c5b:4',
        'c4:5',
        'c5a:6',
        'c7a:7',
        'c7b:7',
      ]);
    });

    it('keeps the champion and runner-up flags on every move', () => {
      const result = setup([...tiedDivision, ...smallDivision]);

      act(() => result.current.moveTeam('c1', 'Recreational', 2));
      act(() => result.current.reorderTeamInDivision('Competitive', 0, 2));

      const flagged = result.current.teams.filter((item) => item.champion || item.runner_up);
      expect(flagged).toEqual([
        expect.objectContaining({ team_id: 'c1', champion: true, runner_up: false }),
        expect.objectContaining({ team_id: 'c2', champion: false, runner_up: true }),
      ]);
    });
  });

  describe('teams with no place', () => {
    const teams = [
      team('a', 'Competitive', 1),
      team('b', 'Competitive', 2),
      team('none', 'Competitive', null, 9),
      team('other', 'Competitive', null, 4),
      team('c', 'Recreational', 1),
    ];

    it('gives a moved team without a place none, and changes no other place', () => {
      const { result } = renderHook(() =>
        useHistoryEditing({ initialTeams: teams, seasonId: 'season-1' })
      );

      act(() => result.current.moveTeam('none', 'Recreational', 0));

      expect(result.current.getChanges()).toEqual([
        expect.objectContaining({
          team_id: 'none',
          division_name: 'Recreational',
          playoff_rank: null,
        }),
      ]);
    });

    it('changes nothing when a team without a place is dropped on the first place', () => {
      const { result } = renderHook(() =>
        useHistoryEditing({ initialTeams: teams, seasonId: 'season-1' })
      );

      act(() => result.current.reorderTeamInDivision('Competitive', 2, 0));

      expect(result.current.teams).toEqual(teams);
    });

    it('leaves teams without a place alone when another team moves past them', () => {
      const { result } = renderHook(() =>
        useHistoryEditing({ initialTeams: teams, seasonId: 'season-1' })
      );

      act(() => result.current.reorderTeamInDivision('Competitive', 0, 3));

      expect(result.current.getTeamsByDivision('Competitive')).toEqual([
        expect.objectContaining({ team_id: 'b', playoff_rank: 1 }),
        expect.objectContaining({ team_id: 'a', playoff_rank: 2 }),
        expect.objectContaining({ team_id: 'none', playoff_rank: null }),
        expect.objectContaining({ team_id: 'other', playoff_rank: null }),
      ]);
    });
  });

  describe('Hidden divisions', () => {
    const teams = [
      team('a', 'Competitive', 1),
      team('b', 'Competitive', 2),
      team('c', 'Competitive', 3),
      team('h4', 'Hidden', 4),
      team('h7', 'Hidden', 7),
    ];
    const setup = () =>
      renderHook(() => useHistoryEditing({ initialTeams: teams, seasonId: 'season-1' })).result;

    it('keeps the stored places on a move into Hidden', () => {
      const result = setup();

      act(() => result.current.moveTeam('b', 'Hidden', 0));

      expect(result.current.getTeamsByDivision('Hidden')).toEqual([
        expect.objectContaining({ team_id: 'b', playoff_rank: 2 }),
        expect.objectContaining({ team_id: 'h4', playoff_rank: 4 }),
        expect.objectContaining({ team_id: 'h7', playoff_rank: 7 }),
      ]);
      // The division it left closes up.
      expect(result.current.getTeamsByDivision('Competitive')).toEqual([
        expect.objectContaining({ team_id: 'a', playoff_rank: 1 }),
        expect.objectContaining({ team_id: 'c', playoff_rank: 2 }),
      ]);
    });

    it('keeps the stored places on a move within Hidden', () => {
      const result = setup();

      act(() => result.current.reorderTeamInDivision('Hidden', 0, 1));

      expect(result.current.teams).toEqual(teams);
    });

    it('does not renumber Hidden when a team leaves it', () => {
      const result = setup();

      act(() => result.current.moveTeam('h4', 'Competitive', 3));

      expect(result.current.getChanges()).toEqual([
        expect.objectContaining({
          team_id: 'h4',
          division_name: 'Competitive',
          playoff_rank: 4,
        }),
      ]);
      expect(result.current.getTeamsByDivision('Hidden')).toEqual([
        expect.objectContaining({ team_id: 'h7', playoff_rank: 7 }),
      ]);
    });
  });

  it('adds, renames, and removes only empty divisions', () => {
    const { result } = renderHook(() => useHistoryEditing({ initialTeams, seasonId: 'season-1' }));

    act(() => result.current.addDivision('Intermediate'));
    act(() => result.current.addDivision('intermediate'));
    expect(result.current.divisions).toContain('Intermediate');
    expect(result.current.hasChanges).toBe(true);

    act(() => result.current.renameDivision('Intermediate', 'Intermediate 1'));
    expect(result.current.divisions).toContain('Intermediate 1');
    act(() => expect(result.current.removeDivision('Intermediate 1')).toBe(true));
    act(() => expect(result.current.removeDivision('Competitive')).toBe(false));
  });

  it('renames a populated division and reset discards all local changes', () => {
    const { result } = renderHook(() => useHistoryEditing({ initialTeams, seasonId: 'season-1' }));

    act(() => result.current.renameDivision('Competitive', 'Elite'));
    expect(result.current.getTeamsByDivision('Elite')).toHaveLength(2);
    act(() => result.current.resetChanges());
    expect(result.current.getTeamsByDivision('Competitive')).toHaveLength(2);
    expect(result.current.hasChanges).toBe(false);
  });

  it('takes fresh source data for every team that has no edit', () => {
    const { result, rerender } = renderHook(
      ({ teams }) => useHistoryEditing({ initialTeams: teams, seasonId: 'season-1' }),
      { initialProps: { teams: initialTeams } }
    );

    const refreshed = [team('a', 'Competitive', 2), team('b', 'Competitive', 1)];
    rerender({ teams: refreshed });

    expect(result.current.teams).toEqual(refreshed);
    expect(result.current.hasChanges).toBe(false);
  });

  // The save stored "b" and not "a": only "a" is still a change.
  it('keeps the edits a failed save did not store', () => {
    const { result, rerender } = renderHook(
      ({ teams }) => useHistoryEditing({ initialTeams: teams, seasonId: 'season-1' }),
      { initialProps: { teams: initialTeams } }
    );
    act(() => result.current.reorderTeamInDivision('Competitive', 0, 1));
    expect(result.current.getChanges()).toHaveLength(2);

    const halfSaved = [
      team('a', 'Competitive', 1),
      team('b', 'Competitive', 1),
      team('c', 'Recreational', 1),
    ];
    rerender({ teams: halfSaved });

    expect(result.current.getChanges()).toEqual([team('a', 'Competitive', 2)]);

    // The next refresh keeps it too, until the league holds it.
    rerender({ teams: [...halfSaved] });
    expect(result.current.getChanges()).toEqual([team('a', 'Competitive', 2)]);
    rerender({ teams: [team('a', 'Competitive', 2), ...halfSaved.slice(1)] });
    expect(result.current.hasChanges).toBe(false);
  });

  it('keeps an added empty division over a refresh', () => {
    const { result, rerender } = renderHook(
      ({ teams }) => useHistoryEditing({ initialTeams: teams, seasonId: 'season-1' }),
      { initialProps: { teams: initialTeams } }
    );
    act(() => result.current.addDivision('Elite'));
    rerender({ teams: [...initialTeams] });
    expect(result.current.divisions).toContain('Elite');
  });

  describe('a save that stored one half of a swap', () => {
    const setup = () => {
      const view = renderHook(
        ({ teams }) => useHistoryEditing({ initialTeams: teams, seasonId: 'season-1' }),
        { initialProps: { teams: initialTeams } }
      );
      act(() => view.result.current.reorderTeamInDivision('Competitive', 0, 1));
      // "b" is stored in place 1. The write of "a" fails.
      act(() => view.result.current.startSave());
      act(() => view.result.current.finishSave(['a', 'b']));
      return view;
    };
    const halfSaved = [
      team('a', 'Competitive', 1),
      team('b', 'Competitive', 1),
      team('c', 'Recreational', 1),
    ];
    const places = (teams: EditableTeam[]) =>
      teams.map((item) => `${item.team_id}:${item.playoff_rank}`);

    it('sends both teams again', () => {
      const { result, rerender } = setup();
      rerender({ teams: halfSaved });

      expect(result.current.hasFailedSaves).toBe(true);
      expect(places(result.current.getChanges())).toEqual(['a:2', 'b:1']);
    });

    // Without the refresh too: the read after the save can fail with it.
    it.each([
      ['after the refresh', true],
      ['when the refresh failed', false],
    ])('goes back to the order before it with Reset, %s', (_when, isRefreshed) => {
      const { result, rerender } = setup();
      if (isRefreshed) rerender({ teams: halfSaved });

      act(() => result.current.resetChanges());

      // Not the half-saved 1 and 1, and still there to save.
      expect(places(result.current.getChanges())).toEqual(['a:1', 'b:2']);
      expect(result.current.hasChanges).toBe(true);
    });

    it('goes back to the first order when a second try fails too', () => {
      const { result, rerender } = setup();
      rerender({ teams: halfSaved });
      act(() => result.current.startSave());
      act(() => result.current.finishSave(['a', 'b']));

      act(() => result.current.resetChanges());

      expect(places(result.current.getChanges())).toEqual(['a:1', 'b:2']);
    });

    it('leaves a team outside the save as the fresh data has it, with Reset', () => {
      const { result, rerender } = setup();
      // Another admin moved "c" while the save ran.
      rerender({ teams: [...halfSaved.slice(0, 2), team('c', 'Recreational', 3)] });

      act(() => result.current.resetChanges());

      expect(places(result.current.teams)).toEqual(['a:1', 'b:2', 'c:3']);
      expect(places(result.current.getChanges())).toEqual(['a:1', 'b:2']);
    });

    it('goes back to the fresh value of a team that joined the second try', () => {
      const { result, rerender } = setup();
      rerender({ teams: [...halfSaved.slice(0, 2), team('c', 'Recreational', 3)] });
      act(() => result.current.renameDivision('Recreational', 'Social'));
      act(() => result.current.startSave());
      act(() => result.current.finishSave(['a', 'b', 'c']));

      act(() => result.current.resetChanges());

      expect(places(result.current.teams)).toEqual(['a:1', 'b:2', 'c:3']);
      expect(result.current.teams[2].division_name).toBe('Recreational');
    });

    it('is settled by a save that works', () => {
      const { result, rerender } = setup();
      act(() => result.current.startSave());
      act(() => result.current.finishSave([]));
      rerender({
        teams: [
          team('a', 'Competitive', 2),
          team('b', 'Competitive', 1),
          team('c', 'Recreational', 1),
        ],
      });

      expect(result.current.hasFailedSaves).toBe(false);
      expect(result.current.hasChanges).toBe(false);
      act(() => result.current.resetChanges());
      expect(places(result.current.teams)).toEqual(['a:2', 'b:1', 'c:1']);
    });
  });

  // Two real #5 places are not damage: Reset and Save must not split them.
  it('keeps a real shared place through a failed save and Reset', () => {
    const tied = [
      team('a', 'Competitive', 5),
      team('b', 'Competitive', 5),
      team('d', 'Competitive', 7),
    ];
    const { result } = renderHook(() =>
      useHistoryEditing({ initialTeams: tied, seasonId: 'season-1' })
    );
    act(() => result.current.moveTeam('d', 'Recreational', 0));
    act(() => result.current.startSave());
    act(() => result.current.finishSave(['d']));
    act(() => result.current.resetChanges());

    expect(result.current.teams).toEqual(tied);
  });
});
