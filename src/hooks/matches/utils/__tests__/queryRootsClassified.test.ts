import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { MATCH_RELATED_QUERY_ROOTS } from '../queryCacheUtils';

/**
 * Guard: every query root in the app is classified.
 *
 * A screen that shows data derived from match results must be in
 * MATCH_RELATED_QUERY_ROOTS, or it stays stale after a score is saved or
 * corrected. Every other root goes in NOT_MATCH_DERIVED below, with a short
 * reason. This test reads every non-test file in src/ and collects the literal
 * first element of each `queryKey: ['…'` in a query definition (cache
 * operations such as invalidateQueries are skipped). Keys built from a constant
 * or a key factory are not seen by this scan.
 */

const NOT_MATCH_DERIVED: Record<string, string> = {
  // Weekly snapshots: they change when the weekly job runs, not on a score save.
  'previous-rankings': 'weekly ranking snapshot',
  'weekly-power-score-trends': 'weekly Power Score snapshot',
  // League setup and settings
  seasons: 'season list and dates',
  'seasons-for-selector': 'hero card season picker',
  divisions: 'division list',
  'divisions-for-selector': 'hero card division picker',
  divisionWeights: 'division weight settings',
  'power-score-weights': 'Power Score weight settings',
  'challonge-fallback': 'Challonge fallback settings and links',
  'season-participation': 'team confirmation for a season',
  'season-participations': 'all team confirmations for a season',
  // Schedule slots (when and where), not results
  timeslots: 'timeslot assignments for a night',
  'timeslot-dates': 'nights that have timeslots',
  'match-timeslots': 'timeslot assignments for matches',
  // Teams, players and membership
  'available-teams': 'teams a player can ask to join',
  'team-membership': "a player's team membership",
  'team-requests': 'team join requests',
  'pending-memberships': 'membership requests waiting for approval',
  'pending-membership-count': 'count of membership requests waiting for approval',
  'team-players': 'team rosters for live corrections',
  // Hero cards (home page content)
  'hero-cards': 'hero card content',
  champions: 'names and logos of the teams a hero card shows',
  'teams-for-champions': 'team names for the hero card editor',
  'teams-for-selector': 'team names for the hero card picker',
  // Blind draw
  'blind-draw-settings': 'blind draw settings',
  'blind-draw-signups': 'blind draw signups',
  'blind-draw-signup-count': 'blind draw signup count',
  // Live scoring
  'live-scored-match-ids': 'which matches have live-scored games, not their results',
  'live-progress': 'live games of matches with no official result, read again on every visit',
  // Admin
  'ops-health': 'site traffic and job health',
  // Playoff brackets: the bracket tools refresh these themselves after a bracket change.
  brackets: 'bracket list',
  'bracket-info': 'bracket row (title, format, state)',
  'bracket-participants': 'bracket participants and seeds',
  'brackets-manager-match': 'one playoff match for the score editor',
  'playoffs-brackets-overview': 'bracket overview for a season',
  'final-standings': 'playoff finish order, written only when a bracket completes',
  'team-playoff-brackets':
    'which brackets a team played in: set when the bracket is built, not by a score',
  'seed-validation': 'checks that division seed numbers have no gaps or repeats',
  'edit-teams-eligibility': 'Edit teams button state',
  'edit-teams-options': 'Edit teams screen data',
  'edit-teams-preview': 'Edit teams preview',
  'loser-swap-eligibility': 'losers-bracket swap button state',
  'loser-rearrange-board': 'losers-bracket rearrange board',
};

const SRC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

// A `queryKey:` right after one of these calls names an existing query; it
// does not define one.
const CACHE_OPERATION =
  /(?:(?:invalidate|refetch|remove|cancel|reset)Queries|isFetching|findAll|find|getQueriesData|setQueriesData)\s*\(\s*\{\s*$/;

const listSourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      return name === '__tests__' || full === path.join(SRC_DIR, 'test')
        ? []
        : listSourceFiles(full);
    }
    return /\.(ts|tsx)$/.test(name) && !/\.(test|spec)\.(ts|tsx)$/.test(name) ? [full] : [];
  });

const collectQueryRoots = (): Set<string> => {
  const roots = new Set<string>();
  for (const file of listSourceFiles(SRC_DIR)) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/queryKey:\s*\[\s*'([^']+)'/g)) {
      const before = text.slice(Math.max(0, match.index - 200), match.index);
      if (!CACHE_OPERATION.test(before)) roots.add(match[1]);
    }
  }
  return roots;
};

describe('query roots', () => {
  const roots = collectQueryRoots();
  const matchRelated = new Set<string>(MATCH_RELATED_QUERY_ROOTS);

  it('finds the query roots (the scan works)', () => {
    expect(roots.has('matches')).toBe(true);
    expect(roots.has('seasons')).toBe(true);
  });

  it('classifies every query root as match-derived or not', () => {
    const unclassified = [...roots]
      .filter((root) => !matchRelated.has(root) && !(root in NOT_MATCH_DERIVED))
      .sort();

    expect(
      unclassified,
      'Add each new query root to MATCH_RELATED_QUERY_ROOTS in src/hooks/matches/utils/queryCacheUtils.ts if a match result changes its data, or to NOT_MATCH_DERIVED in this test with a short reason if it does not.'
    ).toEqual([]);
  });

  it('lists no root in both places', () => {
    expect(Object.keys(NOT_MATCH_DERIVED).filter((root) => matchRelated.has(root))).toEqual([]);
  });

  it('lists no stale root in NOT_MATCH_DERIVED', () => {
    expect(
      Object.keys(NOT_MATCH_DERIVED).filter((root) => !roots.has(root)),
      'Remove roots that no query uses any more from NOT_MATCH_DERIVED.'
    ).toEqual([]);
  });
});
