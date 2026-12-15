import { describe, expect, it } from 'vitest';

import { teamSectionsOpen } from '../teamSectionsOpen';

describe('teamSectionsOpen', () => {
  it('opens Match History when the team has played this season', () => {
    expect(teamSectionsOpen({ matchesFailed: false, playedCount: 3, linkedSection: null })).toEqual(
      { matchesOpen: true, careerOpen: false }
    );
  });

  it('opens Career instead when the team has played no match this season', () => {
    expect(teamSectionsOpen({ matchesFailed: false, playedCount: 0, linkedSection: null })).toEqual(
      { matchesOpen: false, careerOpen: true }
    );
  });

  it('keeps the usual order when the matches failed to load', () => {
    expect(teamSectionsOpen({ matchesFailed: true, playedCount: 0, linkedSection: null })).toEqual({
      matchesOpen: true,
      careerOpen: false,
    });
  });

  it('opens the section a link names', () => {
    expect(
      teamSectionsOpen({ matchesFailed: false, playedCount: 0, linkedSection: 'matches' })
    ).toEqual({ matchesOpen: true, careerOpen: false });
    expect(
      teamSectionsOpen({ matchesFailed: false, playedCount: 5, linkedSection: 'career' })
    ).toEqual({ matchesOpen: true, careerOpen: true });
  });
});
