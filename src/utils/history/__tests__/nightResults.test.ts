import { describe, expect, it } from 'vitest';

import { type NightMatch, readNightResults } from '../nightResults';

const teams = new Map([
  ['a', 'Offdogs'],
  ['b', "Cuzzo's Clinic"],
]);
const listed = new Set(['a', 'b']);

const match = (over: Partial<NightMatch> = {}): NightMatch => ({
  id: 'm1',
  date: '2026-10-15T23:30:00+00:00',
  team1_id: 'b',
  team2_id: 'a',
  winner_id: 'a',
  team1_game_wins: 1,
  team2_game_wins: 2,
  ...over,
});
const lineOf = (over: Partial<NightMatch>) =>
  readNightResults([match(over)], teams, listed)[0]?.lines[0];

describe('readNightResults', () => {
  it('puts the winner and its games first, under the league start time', () => {
    expect(readNightResults([match()], teams, listed)).toEqual([
      {
        time: '7:30',
        lines: [
          {
            id: 'm1',
            first: 'Offdogs',
            verb: 'beat',
            second: "Cuzzo's Clinic",
            score: '2–1',
            href: '/compare?team1=a&team2=b&matches=all&match=m1',
          },
        ],
      },
    ]);
    expect(lineOf({ winner_id: 'b', team1_game_wins: 2, team2_game_wins: 0 })).toMatchObject({
      first: "Cuzzo's Clinic",
      second: 'Offdogs',
      score: '2–0',
    });
  });

  it('groups by start time, in the order of the matches', () => {
    const slots = readNightResults(
      [match(), match({ id: 'm2' }), match({ id: 'm3', date: '2026-10-16T01:00:00+00:00' })],
      teams,
      listed
    );
    expect(slots.map(({ time, lines }) => [time, lines.length])).toEqual([
      ['7:30', 2],
      ['9:00', 1],
    ]);
  });

  it('prints FINAL when the games are missing or do not agree with the winner', () => {
    expect(lineOf({ team1_game_wins: null, team2_game_wins: null })?.score).toBe('FINAL');
    expect(lineOf({ winner_id: 'b' })).toMatchObject({ first: "Cuzzo's Clinic", score: 'FINAL' });
  });

  it('knows a tie, and a stored winner that is neither side', () => {
    expect(lineOf({ winner_id: null, team1_game_wins: 1, team2_game_wins: 1 })).toMatchObject({
      verb: 'tied',
      score: '1–1',
    });
    expect(lineOf({ winner_id: 'z' })).toMatchObject({ verb: 'played', score: 'FINAL' });
  });

  it('never names a team the page does not show', () => {
    expect(lineOf({ team1_id: 'hidden' })).toMatchObject({
      first: 'Offdogs',
      second: 'another team',
    });
    expect(lineOf({ team2_id: 'hidden', winner_id: 'hidden' })).toMatchObject({
      first: 'Another team',
      second: "Cuzzo's Clinic",
    });
    expect(readNightResults([match({ team1_id: 'h1', team2_id: null })], teams, listed)).toEqual(
      []
    );
  });

  it('links each match of a doubleheader to itself, the winner first', () => {
    const [slot] = readNightResults(
      [match({ id: 'aaaaaaaa-1' }), match({ id: 'bbbbbbbb-2', winner_id: 'b' })],
      teams,
      listed
    );
    expect(slot.lines.map(({ href }) => href)).toEqual([
      '/compare?team1=a&team2=b&matches=all&match=aaaaaaaa-1',
      '/compare?team1=b&team2=a&matches=all&match=bbbbbbbb-2',
    ]);
  });

  it('has no link when Compare cannot show both teams', () => {
    expect(lineOf({ team1_id: 'hidden' })?.href).toBeNull();
    // The season shows both, but one team is Hidden today.
    expect(readNightResults([match()], teams, new Set(['a']))[0].lines[0].href).toBeNull();
  });
});
