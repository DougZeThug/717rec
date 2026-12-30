import { describe, expect, it } from 'vitest';

import { searchTeams } from '../searchTeams';
import { TEAM_NAMES } from './teamNames';

const TEAMS = TEAM_NAMES.map((name) => ({ name }));

const namesFor = (text: string) => searchTeams(TEAMS, text).found.map(({ name }) => name);

describe('searchTeams', () => {
  it.each(TEAM_NAMES)('puts %s first for its own name, however it is typed', (name) => {
    const straight = name.replace(/[“”]/gu, '"').replace(/’/gu, "'");
    for (const text of [
      name,
      straight,
      name.toUpperCase(),
      name.replace(/[“”’.]/gu, ''),
      name.replace(/&/gu, 'and'),
      name.replace(/[-.]/gu, ' '),
    ]) {
      expect(namesFor(text)[0]).toBe(name);
    }
  });

  it('puts the exact name over a longer name that starts the same', () => {
    const teams = ['Hole Burners Two', 'The Hole Burners', 'Hole Burners'].map((name) => ({
      name,
    }));
    expect(searchTeams(teams, 'hole burners').found[0].name).toBe('Hole Burners');
  });

  it.each([
    ['pepp', 'Pepperoni Cheesers'],
    ['cheesers', 'Pepperoni Cheesers'],
    ['ENCHILADA', 'Hole Enchilada Dogs'],
    ['cuzzos cl', 'Cuzzo’s Clinic'],
    ["cuzzo's", 'Cuzzo’s Clinic'],
    ['toss d b', 'Toss D.Bag'],
    ['"t" bag', '“T” Baggers'],
    ['holes and taking', 'Burning Holes & Taking Souls'],
  ])('finds a team by a part of its name: %s', (text, name) => {
    expect(namesFor(text)[0]).toBe(name);
  });

  it('finds every team that holds a word', () => {
    expect(namesFor('hole')).toEqual(
      expect.arrayContaining(TEAM_NAMES.filter((name) => /hole/iu.test(name)))
    );
  });

  it('finds nothing for a name that is not there, or for marks alone', () => {
    expect(searchTeams(TEAMS, 'Zoo Pals')).toEqual({ found: [], best: 0 });
    expect(namesFor('“?”')).toEqual([]);
  });

  it('keeps a name in another alphabet apart from the rest', () => {
    const teams = [{ name: 'Кукуруза' }, { name: '★★' }];
    expect(searchTeams(teams, 'кукуруза').found).toEqual([teams[0]]);
    expect(searchTeams(teams, '★★').found).toEqual([teams[1]]);
  });
});
