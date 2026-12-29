import { supabase } from '@/integrations/supabase/client';
import type { RecapFactsV1 } from '@/types/recapEdition';
import type { CardEdition, CardSeason, SeasonCardSource } from '@/types/seasonCard';
import { handleDatabaseError } from '@/utils/errorHandler';
import { assertValidUuid } from '@/utils/validation';

import {
  fetchBrackets,
  fetchField,
  MATCH_COLUMNS,
  PLAYOFF_COLUMNS,
  STAT_COLUMNS,
  toCardMatches,
  toCardSeasons,
} from './cardRows';

/** The team's newest finished season, whichever that is on the day of the visit. */
export const LAST_SEASON = 'last';

/**
 * The published recaps of one season, newest week first, with the approved line
 * about the team and the names as printed. A draft or an unpublished recap is
 * never read: the card must not quote what the league took back.
 */
const fetchEditions = async (seasonId: string, teamId: string): Promise<CardEdition[]> => {
  const { data: editions, error } = await supabase
    .from('recap_editions')
    .select('season_slug, week_number, published_version_id')
    .eq('season_id', seasonId)
    .eq('status', 'published')
    .order('week_number', { ascending: false });
  if (error) handleDatabaseError(error, 'Failed to fetch the published recaps of the season');

  const versionIds = (editions ?? []).flatMap((row) => row.published_version_id ?? []);
  if (versionIds.length === 0) return [];
  const { data: versions, error: versionError } = await supabase
    .from('recap_edition_versions')
    .select('id, facts, blurbs')
    .in('id', versionIds);
  if (versionError) handleDatabaseError(versionError, 'Failed to fetch the recap contents');

  const byId = new Map((versions ?? []).map((version) => [version.id, version]));
  return (editions ?? []).flatMap((row): CardEdition[] => {
    const version = byId.get(row.published_version_id ?? '');
    if (!version) return [];
    const facts = version.facts as unknown as RecapFactsV1;
    const lines = (version.blurbs ?? {}) as Record<string, string | undefined>;
    const printed = [
      ...facts.divisions.flatMap((division) => division.standings),
      ...(facts.powerRankings ?? []),
    ];
    return [
      {
        seasonSlug: row.season_slug,
        weekNumber: row.week_number,
        weekStartIso: facts.weekStartIso,
        weekEndIso: facts.weekEndIso,
        line: lines[teamId]?.trim() || null,
        names: Object.fromEntries(printed.map((team) => [team.teamId, team.teamName])),
      },
    ];
  });
};

/**
 * Everything one team's season card is worked out from: the team's stored
 * seasons, its completed matches (a season can sit in both match tables while it
 * is being archived), the season's champions and its published recaps. Public
 * rows only: no player, no note and no match without a result.
 *
 * @param season a season id, or LAST_SEASON for the newest finished one
 * @throws {DatabaseError} When a read fails: half a season would print a wrong record
 */
export const fetchSeasonCardSource = async (
  teamId: string,
  season: string
): Promise<SeasonCardSource> => {
  assertValidUuid(teamId, 'teamId');
  const isTeam = `team1_id.eq.${teamId},team2_id.eq.${teamId}`;

  const [stats, current, archived, playoffs] = await Promise.all([
    supabase.from('team_season_stats').select(STAT_COLUMNS).eq('team_id', teamId),
    supabase.from('matches').select(MATCH_COLUMNS).or(isTeam).eq('iscompleted', true),
    supabase.from('matches_archive').select(MATCH_COLUMNS).or(isTeam).eq('iscompleted', true),
    supabase
      .from('playoff_matches')
      .select(PLAYOFF_COLUMNS)
      .or(isTeam)
      .not('winner_id', 'is', null),
  ]);
  for (const { error } of [stats, current, archived, playoffs]) {
    if (error) handleDatabaseError(error, 'Failed to fetch the season card');
  }

  const seasons = toCardSeasons(stats.data ?? []);
  const matches = toCardMatches(teamId, {
    // The same row can be in both tables for a moment: the last one of an id stays.
    regular: [...(archived.data ?? []), ...(current.data ?? [])],
    playoffs: playoffs.data ?? [],
  });

  const played = (picked: CardSeason) => picked.matchWins + picked.matchLosses > 0;
  const chosen =
    (season === LAST_SEASON
      ? seasons.find((entry) => entry.isOver && played(entry))
      : seasons.find((entry) => entry.id === season)) ?? null;
  const base = { seasons, season: chosen, matches };
  if (!chosen?.isOver) {
    return { ...base, brackets: {}, champions: {}, droppedOut: [], editions: [] };
  }

  const ofSeason = (playoffs.data ?? []).filter((row) => row.brackets?.season_id === chosen.id);
  const [field, editions, brackets] = await Promise.all([
    fetchField(chosen.id),
    fetchEditions(chosen.id, teamId),
    fetchBrackets(ofSeason),
  ]);
  return { ...base, ...field, brackets, editions };
};
