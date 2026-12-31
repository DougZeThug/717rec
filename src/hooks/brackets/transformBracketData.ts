import { bracketLog } from '@/utils/logger';

interface RawMatch {
  id: number;
  opponent1_id: number | null;
  opponent2_id: number | null;
  opponent1_result: string | null;
  opponent2_result: string | null;
  opponent1_score: number | null;
  opponent2_score: number | null;
  status: number;
  group_id: number;
  round_id: number;
  number: number;
}

interface RawParticipant {
  id: number;
  name: string;
  position: number;
  team_id: string | null;
  tournament_id: string;
}

interface RawGroup {
  id: number;
  number: number;
  stage_id: number;
}

interface RawRound {
  id: number;
  group_id: number;
  number: number;
}

interface TeamDetail {
  id: string;
  name: string;
  image_url?: string;
}

/** Map group.number to matchType string. */
const getMatchType = (groupNumber: number): string => {
  switch (groupNumber) {
    case 1:
      return 'winners';
    case 2:
      return 'losers';
    case 3:
      return 'finals';
    default:
      return 'winners';
  }
};

/** Map numeric status to string. */
const getStatusName = (status: number): string => {
  if (status === 4) return 'completed';
  if (status === 3) return 'running';
  if (status === 2) return 'ready';
  return 'pending';
};

interface TransformBracketsManagerDataInput {
  bracket: {
    id: string;
    title: string;
    format: string | null;
    state: string | null;
    division_id?: string | null;
    season_id?: string | null;
    /** The winning team, set once the bracket is decided. */
    wb_champion_id?: string | null;
    divisions: { display_division: string; name: string } | null;
  };
  stageId: number;
  participants: RawParticipant[];
  groups: RawGroup[];
  rounds: RawRound[];
  matches: RawMatch[];
  teamDetails: TeamDetail[];
}

export interface SimpleBracketData {
  id: string;
  name: string;
  title: string;
  format: string;
  state: string;
  /** Display name of the division, for showing to the user. */
  division: string;
  /** The division's database id, needed to edit or re-file the bracket. */
  divisionId: string | null;
  /** The season this bracket belongs to, so a link to it can select that season. */
  seasonId?: string | null;
  challonge_tournament_id?: number | null;
  /** brackets.wb_champion_id — the winning team, once the bracket is decided. */
  champion?: string | null;
  uses_brackets_manager?: boolean;
  matches: Array<{
    id: string;
    /** The round's place inside its half of the bracket (`round.number`), not `round_id`. */
    round: number;
    position: number;
    team1Id: string | null;
    team2Id: string | null;
    team1Name?: string;
    team2Name?: string;
    team1Logo?: string;
    team2Logo?: string;
    winnerId: string | null;
    team1Score: number | null;
    team2Score: number | null;
    matchType: string;
    status: string;
    nextWinMatchId?: string | null;
    nextLoseMatchId?: string | null;
    team1Seed?: number | null;
    team2Seed?: number | null;
  }>;
  teams: Array<{
    id: string;
    name: string;
    logo_url?: string;
  }>;
  participants?: Array<{
    position: number;
    team_id: string;
    name: string;
    logo_url?: string;
    image_url?: string;
  }>;
  stageId?: number;
}

/**
 * Pure function that transforms raw brackets-manager SQL data into
 * the SimpleBracketData format used by the UI.
 */
export const transformBracketsManagerData = ({
  bracket,
  stageId,
  participants,
  groups,
  rounds,
  matches,
  teamDetails,
}: TransformBracketsManagerDataInput): SimpleBracketData => {
  // Build group_id to group.number mapping
  const groupIdToNumberMap = new Map<number, number>();
  groups.forEach((group) => {
    groupIdToNumberMap.set(group.id, group.number);
  });
  bracketLog('Groups mapped:', groupIdToNumberMap.size);

  // round.id is a global counter that never resets; round.number is the round's
  // place inside its own half of the bracket, and restarts at 1 for the winners,
  // the losers and the grand final. A match points at the id, so the number a
  // reader expects has to be looked up rather than derived from round_id.
  const roundNumberById = new Map<number, number>();
  rounds.forEach((round) => {
    roundNumberById.set(round.id, round.number);
  });
  bracketLog('Rounds mapped:', roundNumberById.size);

  // Resolve participants to teams by team_id (rename-safe): participant id →
  // team_id, then team_id → canonical team detail. Names are display-only and
  // come from the teams table. A team whose row is gone keeps the name that the
  // bracket stored.
  const participantById = new Map(participants.map((p) => [p.id, p]));

  const teamLookup = new Map<string, TeamDetail>();
  teamDetails.forEach((team) => {
    teamLookup.set(team.id, team);
  });

  bracketLog('Teams fetched:', teamDetails.length);

  const resolveTeam = (participantId: number | null): TeamDetail | null => {
    if (!participantId) return null;
    const participant = participantById.get(participantId);
    if (!participant?.team_id) return null;
    const { team_id: id, name } = participant;
    return teamLookup.get(id) ?? { id, name };
  };

  // Transform matches
  const transformedMatches = matches.map((match) => {
    const team1 = resolveTeam(match.opponent1_id);
    const team2 = resolveTeam(match.opponent2_id);

    let winnerId: string | null = null;
    if (match.opponent1_result === 'win' && team1) winnerId = team1.id;
    else if (match.opponent2_result === 'win' && team2) winnerId = team2.id;

    const groupNumber = groupIdToNumberMap.get(match.group_id) || 1;

    return {
      id: `match-${match.id}`,
      round: roundNumberById.get(match.round_id) ?? 1,
      position: match.number,
      team1Id: team1?.id || null,
      team2Id: team2?.id || null,
      team1Name: team1?.name,
      team2Name: team2?.name,
      team1Logo: team1?.image_url,
      team2Logo: team2?.image_url,
      winnerId,
      team1Score: match.opponent1_score ?? null,
      team2Score: match.opponent2_score ?? null,
      matchType: getMatchType(groupNumber),
      status: getStatusName(match.status),
      nextWinMatchId: null,
      nextLoseMatchId: null,
      team1Seed: null,
      team2Seed: null,
    };
  });

  bracketLog('Matches transformed:', transformedMatches.length);

  // Transform participants — canonical team name preferred for display,
  // participant snapshot name as fallback for unlinked/legacy rows.
  const transformedParticipants = participants.map((p) => {
    const team = p.team_id ? teamLookup.get(p.team_id) : null;
    return {
      position: p.position,
      team_id: p.team_id || '',
      name: team?.name ?? p.name,
      image_url: team?.image_url,
    };
  });

  return {
    id: bracket.id,
    name: bracket.title,
    title: bracket.title,
    format: bracket.format || 'Single Elimination',
    state: bracket.state || 'pending',
    division: bracket.divisions?.display_division || bracket.divisions?.name || 'Unknown',
    divisionId: bracket.division_id ?? null,
    seasonId: bracket.season_id ?? null,
    champion: bracket.wb_champion_id ?? null,
    uses_brackets_manager: true,
    matches: transformedMatches,
    teams: Array.from(teamLookup.values()),
    participants: transformedParticipants,
    stageId,
  };
};
