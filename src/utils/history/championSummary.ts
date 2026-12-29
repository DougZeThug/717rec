import type { CardBracket, CardMatch, CardSeason } from '@/types/seasonCard';
import { isHiddenDivisionName } from '@/utils/divisions/realDivisionOverrides';
import { buildSeasonCard } from '@/utils/seasonCard/buildSeasonCard';
import { toCardMatch } from '@/utils/seasonCard/toCardMatch';

import {
  isDecided,
  type RecordBookSource,
  type RecordPlayoffMatch,
  type RecordRegularMatch,
} from './recordBook';

/** Use the same team-side result and score checks as the card, including ties. */
const asMatch = (
  teamId: string,
  row: RecordRegularMatch | RecordPlayoffMatch,
  seasonId: string,
  playoff: CardMatch['playoff']
) =>
  toCardMatch(
    teamId,
    { id: row.id, team1_id: row.team1Id, team2_id: row.team2Id, winner_id: row.winnerId },
    row.games ?? [null, null],
    { seasonId, date: 'date' in row ? row.date : null, playoff }
  );

/** Only double-elimination finals can prove a reset. Never infer a seed from rank. */
const results = (source: RecordBookSource, seasonId: string, teamId: string) => {
  const mine = (row: RecordRegularMatch | RecordPlayoffMatch) =>
    row.team1Id === teamId || row.team2Id === teamId;
  const regular = new Map<string, CardMatch>();
  for (const row of source.regularMatches) {
    if (row.seasonId === seasonId && mine(row) && !regular.has(row.id)) {
      regular.set(row.id, asMatch(teamId, row, seasonId, null));
    }
  }
  const matches = [...regular.values()];
  const brackets: Record<string, CardBracket> = {};
  for (const bracket of source.brackets) {
    if (bracket.seasonId !== seasonId || !bracket.isDouble) continue;
    const rounds: Record<string, number[]> = {};
    for (const row of source.playoffMatches) {
      if (row.bracketId !== bracket.id) continue;
      if (row.matchType && row.round !== null) {
        const group = rounds[row.matchType] ?? [];
        if (!group.includes(row.round))
          rounds[row.matchType] = [...group, row.round].sort((a, b) => a - b);
      }
      if (!isDecided(row)) continue;
      const isFinal = row.matchType === 'finals';
      if (mine(row))
        matches.push(
          asMatch(teamId, row, seasonId, {
            bracketId: bracket.id,
            group: row.matchType,
            round: row.round,
            position: row.position ?? 0,
            isFinal,
          })
        );
    }
    brackets[bracket.id] = { drawable: bracket.drawable === true, seeds: bracket.seeds, rounds };
  }
  return { matches, brackets };
};

/**
 * Adapt the already cached Record Book to the card's verification rules. We
 * print only the short public fact, with no pilot, profile or recap requests.
 * Undefined means use the ordinary title count. Null means a disputed honor.
 */
export const championSummary = (
  source: RecordBookSource,
  seasonId: string,
  teamId: string
): string | undefined | null => {
  const seasons: CardSeason[] = [];
  for (const season of source.seasons) {
    const row = source.seasonStats.find(
      (stat) => stat.teamId === teamId && stat.seasonId === season.id
    );
    if (!row || season.isActive || season.playoffsActive) continue;
    seasons.push({
      id: season.id,
      name: season.name,
      startDate: season.startDate,
      isOver: true,
      matchWins: row.matchWins,
      matchLosses: row.matchLosses,
      divisionName: isHiddenDivisionName(row.divisionName) ? null : row.divisionName,
      isChampion: row.champion,
      isRunnerUp: row.runnerUp === true,
      playoffRank: row.playoffRank ?? null,
    });
  }
  const season = seasons.find((row) => row.id === seasonId);
  if (!season?.divisionName) return undefined;
  if (season.isRunnerUp || (season.playoffRank ?? 1) !== 1) return null;
  const field = source.seasonStats.filter((row) => row.seasonId === seasonId);
  const { matches, brackets } = results(source, seasonId, teamId);
  if (!matches.some((row) => row.playoff?.isFinal)) return undefined;
  const result = buildSeasonCard(
    {
      seasons,
      season,
      brackets,
      matches,
      editions: [],
      champions: Object.fromEntries(
        field
          .filter((row) => row.champion && (row.playoffRank ?? 1) === 1)
          .map((row) => [row.teamId, row.divisionName])
      ),
      droppedOut: field
        .filter((row) => isHiddenDivisionName(row.divisionName))
        .map((row) => row.teamId),
    },
    teamId,
    source.teams.map((team) => ({ ...team, logoUrl: team.logoUrl ?? null, isListed: false }))
  );
  if (result.kind !== 'card') return undefined;
  if (result.card.finish !== 'Champion') return null;
  return result.card.options.find((option) => option.summary)?.summary;
};
