import { describe, expect, it } from 'vitest';

import type { Team } from '@/types';
import {
  buildTeamSeo,
  toPercent,
  toTeamCanonicalPath,
} from '@/utils/teamDetailsUtils/teamSeoUtils';

const makeTeam = (overrides: Partial<Team> = {}): Team =>
  ({
    id: 'team-1',
    name: 'Bag Boys',
    divisionName: 'East',
    wins: 7,
    losses: 3,
    players: ['Alex', 'Sam'],
    logoUrl: 'https://cdn.example.com/logo.png',
    imageUrl: 'https://cdn.example.com/team.png',
    ...overrides,
  }) as Team;

describe('a team in the Hidden division', () => {
  it('is described without that word', () => {
    const seo = buildTeamSeo(makeTeam({ divisionName: 'Hidden' }), '/teams/bag-boys');

    expect(JSON.stringify(seo)).not.toMatch(/hidden/i);
    expect(JSON.stringify(seo)).toContain('Bag Boys');
  });
});

describe('toPercent', () => {
  it('scales a fraction', () => {
    expect(toPercent(0.75)).toBe(75);
  });

  it.each([[undefined], [null], [0], [Number.NaN]])('treats %s as zero', (value) => {
    expect(toPercent(value as number | null | undefined)).toBe(0);
  });
});

describe('toTeamCanonicalPath', () => {
  const bagBoys = { id: 'team-1', name: 'Bag Boys' };

  it('builds the readable address from the team name', () => {
    expect(toTeamCanonicalPath(bagBoys, [bagBoys])).toBe('/teams/bag-boys');
  });

  it('strips the punctuation a url cannot carry', () => {
    const braggin = { id: 'team-2', name: "Baggin' & Braggin'" };
    expect(toTeamCanonicalPath(braggin, [braggin])).toBe('/teams/baggin-braggin');
  });

  // teams.name has no unique constraint, and toTeamSlug is lossy on top of
  // that, so two teams can reduce to one address. It reaches whichever one
  // useResolveTeamSlug finds first; the other must not claim it, or it would
  // publish a canonical pointing at somebody else's page.
  it('gives the readable address to the team that address reaches', () => {
    const first = { id: 'team-1', name: 'Bag Boys' };
    const second = { id: 'team-2', name: 'Bag Boys' };
    const all = [first, second];

    expect(toTeamCanonicalPath(first, all)).toBe('/teams/bag-boys');
    expect(toTeamCanonicalPath(second, all)).toBe('/teams/team-2');
    expect(toTeamCanonicalPath(first, all)).not.toBe(toTeamCanonicalPath(second, all));
  });

  it('does the same for names that only collide once slugified', () => {
    const first = { id: 'team-1', name: "Baggin' & Braggin'" };
    const second = { id: 'team-2', name: 'Baggin Braggin' };
    const all = [first, second];

    expect(toTeamCanonicalPath(first, all)).toBe('/teams/baggin-braggin');
    expect(toTeamCanonicalPath(second, all)).toBe('/teams/team-2');
  });

  // "It leads here" is not a claim you can make before you can see the others.
  it.each([
    ['the list has not loaded', undefined],
    ['the list is null', null],
  ])('falls back to the row id while %s', (_label, all) => {
    expect(toTeamCanonicalPath(bagBoys, all as null | undefined)).toBe('/teams/team-1');
  });

  // Would otherwise emit "/teams/", which is the teams list, not this team.
  it('falls back to the row id when the name reduces to nothing', () => {
    const punctuation = { id: 'team-3', name: "'&'" };
    expect(toTeamCanonicalPath(punctuation, [punctuation])).toBe('/teams/team-3');
  });

  it('falls back to the row id when the team is missing from the list', () => {
    expect(toTeamCanonicalPath(bagBoys, [{ id: 'other', name: 'Rail Riders' }])).toBe(
      '/teams/team-1'
    );
  });
});

describe('buildTeamSeo', () => {
  it('builds the canonical url from the page path', () => {
    expect(buildTeamSeo(makeTeam(), '/teams/bag-boys').url).toBe(
      'https://717rec.app/teams/bag-boys'
    );
  });

  it('describes a team by division and record', () => {
    expect(buildTeamSeo(makeTeam(), '/teams/bag-boys').description).toBe(
      'Bag Boys — 717REC cornhole team, East division, 7-3 record. Roster, stats, and match history.'
    );
  });

  it('leaves the division out of the description when there is none', () => {
    expect(buildTeamSeo(makeTeam({ divisionName: null }), '/teams/x').description).toBe(
      'Bag Boys — 717REC cornhole team, 7-3 record. Roster, stats, and match history.'
    );
  });

  it('reads a missing record as 0-0', () => {
    expect(
      buildTeamSeo(makeTeam({ wins: undefined, losses: undefined }), '/teams/x').description
    ).toContain('0-0 record');
  });

  describe('structured data', () => {
    it('names the team, its sport and its league', () => {
      expect(buildTeamSeo(makeTeam(), '/teams/bag-boys').jsonLd).toMatchObject({
        '@context': 'https://schema.org',
        '@type': 'SportsTeam',
        name: 'Bag Boys',
        sport: 'Cornhole',
        url: 'https://717rec.app/teams/bag-boys',
        memberOf: [
          { '@type': 'SportsOrganization', name: '717REC', url: 'https://717rec.app/' },
          { '@type': 'SportsOrganization', name: 'East' },
        ],
        athlete: [
          { '@type': 'Person', name: 'Alex' },
          { '@type': 'Person', name: 'Sam' },
        ],
      });
    });

    it('prefers the logo over the team image', () => {
      expect(buildTeamSeo(makeTeam(), '/teams/x').jsonLd.logo).toBe(
        'https://cdn.example.com/logo.png'
      );
    });

    it('falls back to the image when the logo is not an absolute url', () => {
      // Schema.org needs an absolute URL, so an upload path is no use.
      const team = makeTeam({ logoUrl: '/uploads/logo.png' });
      expect(buildTeamSeo(team, '/teams/x').jsonLd.logo).toBe('https://cdn.example.com/team.png');
    });

    it.each([
      ['neither is absolute', { logoUrl: '/uploads/a.png', imageUrl: '/uploads/b.png' }],
      ['both are missing', { logoUrl: null, imageUrl: null }],
    ])('omits logo entirely when %s', (_label, overrides) => {
      const { jsonLd } = buildTeamSeo(makeTeam(overrides as Partial<Team>), '/teams/x');
      expect(jsonLd).not.toHaveProperty('logo');
    });

    it('omits roster when there is none', () => {
      const { jsonLd } = buildTeamSeo(makeTeam({ players: [] }), '/teams/x');
      expect(jsonLd).not.toHaveProperty('athlete');
    });

    // The division is a second organisation the team belongs to, not a child of
    // it, so with no division the list holds the league alone.
    it('lists only the league when the team has no division', () => {
      const { jsonLd } = buildTeamSeo(makeTeam({ divisionName: null }), '/teams/x');
      expect(jsonLd.memberOf).toEqual([
        { '@type': 'SportsOrganization', name: '717REC', url: 'https://717rec.app/' },
      ]);
      expect(jsonLd).not.toHaveProperty('subOrganization');
    });
  });
});
