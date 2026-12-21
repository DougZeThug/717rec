import { QUERY_STALE_TIMES } from '@/config/cache';
import { applyDropoutDivisions } from '@/constants/dropoutDivisions';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages } from '@/services/shared/pagination';
import { pickRealDivisions, type RealDivisionRow } from '@/utils/divisions/realDivisionOverrides';
import { handleDatabaseError } from '@/utils/errorHandler';
import { warnLog } from '@/utils/logger';

interface HiddenTeamSeasonRow {
  team_id: string;
  season_id: string;
}

interface DivisionNameRow {
  id: string;
  name: string;
  display_division: string | null;
}

const teamSeasonKey = (teamId: string, seasonId: string): string => `${teamId}_${seasonId}`;

/** Every team-season whose stored division says Hidden. */
const fetchHiddenTeamSeasons = (): Promise<HiddenTeamSeasonRow[]> =>
  fetchAllPages<HiddenTeamSeasonRow>(
    (from, to) =>
      supabase
        .from('team_season_stats')
        .select('team_id, season_id')
        .ilike('division_name', '%hidden%')
        .order('season_id', { ascending: true })
        .order('team_id', { ascending: true })
        .range(from, to),
    'Failed to fetch Hidden team seasons'
  );

/** What the Power Score decided for each game played against these teams. */
const fetchOpponentDivisionRows = (opponentIds: string[]): Promise<RealDivisionRow[]> =>
  fetchAllPages<RealDivisionRow>(
    (from, to) =>
      supabase
        .from('v_power_score_team_matches_rated')
        .select('opponent_id, season_id, opp_division_id, resolved_by, match_date')
        .in('opponent_id', opponentIds)
        .order('match_id', { ascending: true })
        .order('source', { ascending: true })
        .order('team_id', { ascending: true })
        .range(from, to),
    'Failed to fetch the Power Score division of dropped-out teams'
  );

/**
 * Division id -> display name, for every division. The display name wins; the
 * name is the fallback. The table is small (10 rows in Dec 2026), so it is read
 * whole, at the same time as the Hidden seasons, rather than by id after the
 * two reads below: that saved one round trip on the Standings first row.
 */
const fetchDivisionNames = async (): Promise<Map<string, string>> => {
  const { data, error } = await supabase
    .from('divisions')
    .select('id, name, display_division')
    .order('id', { ascending: true });
  if (error) handleDatabaseError(error, 'Failed to fetch division names');

  const names = new Map<string, string>();
  for (const division of (data ?? []) as DivisionNameRow[]) {
    names.set(division.id, division.display_division?.trim() || division.name);
  }
  return names;
};

/**
 * The Power Score already works out an opponent's real division for each game
 * (snapshot, archive, bracket, division history, current division). Read that
 * answer for every team-season that is Hidden now.
 */
const lookUpRealDivisions = async (): Promise<Map<string, string>> => {
  const divisionNames = fetchDivisionNames();
  // Not awaited until it is needed. If the walk ends early, a failure of this
  // read must not surface as an unhandled rejection.
  divisionNames.catch(() => undefined);
  const hidden = await fetchHiddenTeamSeasons();
  if (hidden.length === 0) return new Map();

  const hiddenKeys = new Set(hidden.map((row) => teamSeasonKey(row.team_id, row.season_id)));
  const opponentIds = [...new Set(hidden.map((row) => row.team_id))];
  const viewRows = await fetchOpponentDivisionRows(opponentIds);

  // The view holds every season of those teams. Keep the seasons they were Hidden in.
  const hiddenRows = viewRows.filter(
    (row) =>
      row.opponent_id &&
      row.season_id &&
      hiddenKeys.has(teamSeasonKey(row.opponent_id, row.season_id))
  );
  const divisionIds = [
    ...new Set(
      hiddenRows.map((row) => row.opp_division_id).filter((id): id is string => Boolean(id))
    ),
  ];
  if (divisionIds.length === 0) return new Map();

  return pickRealDivisions(hiddenRows, await divisionNames);
};

// The Team page asks for this up to three times at once (per-team career, the
// career rankings, the season breakdown). One read serves them all, and a
// SUCCESSFUL answer is kept for 5 minutes. A failed read is never kept, so the
// next call asks again. Public data, the same for every role, so it is safe to
// keep across a sign-out.
const LOOKUP_CACHE_TTL = QUERY_STALE_TIMES.STANDARD; // 5 minutes
let cachedLookup: { lookup: Map<string, string>; fetchedAt: number } | null = null;
let lookupInFlight: Promise<Map<string, string>> | null = null;

const lookUpRealDivisionsShared = (): Promise<Map<string, string>> => {
  if (cachedLookup && Date.now() - cachedLookup.fetchedAt < LOOKUP_CACHE_TTL) {
    return Promise.resolve(cachedLookup.lookup);
  }
  lookupInFlight ??= lookUpRealDivisions()
    .then((lookup) => {
      cachedLookup = { lookup, fetchedAt: Date.now() };
      return lookup;
    })
    .finally(() => {
      lookupInFlight = null;
    });
  return lookupInFlight;
};

/** Forgets the kept answer and any read in progress. For tests. */
export const clearRealDivisionOverridesCache = (): void => {
  cachedLookup = null;
  lookupInFlight = null;
};

/**
 * "teamId_seasonId" -> real division name, for teams that are Hidden now. Read
 * only. Callers pass the result to `applyRealDivisions`, which uses a name only
 * where the stored division is missing or Hidden.
 *
 * Two sources: the Power Score lookup above (it covers a team that drops out
 * from now on), then Doug's list (`DROPOUT_DIVISIONS`), which WINS over it.
 *
 * Unlike most services this one does NOT throw. It only improves a division
 * split on a display page, and the same fetch feeds the career rankings and the
 * admin sandbox, so a failed lookup must not break them. On any error it logs a
 * warning and answers with Doug's list alone.
 *
 * Every call returns a NEW map, so a caller cannot change the kept answer.
 */
export const fetchRealDivisionOverrides = async (): Promise<Map<string, string>> => {
  let lookup = new Map<string, string>();
  try {
    lookup = await lookUpRealDivisionsShared();
  } catch (error) {
    warnLog('Could not look up the real division of dropped-out teams:', error);
  }
  return applyDropoutDivisions(lookup);
};
