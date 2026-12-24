import { useQuery } from '@tanstack/react-query';

import { fetchBracketsManagerMatchData } from '@/services/brackets/BracketReadService';
import { isByeSlot } from '@/services/brackets/manager/SupabaseSqlStorage/matchTransforms';

interface BracketsManagerMatchData {
  id: number;
  stage_id: number;
  group_id: number;
  round_id: number;
  number: number;
  status: number;
  /** One side is a bye. False when that side still waits for a team. */
  isBye: boolean;
  opponent1: {
    id: number;
    name: string;
    team_id: string | null;
    score: number | null;
    result: string | null;
  } | null;
  opponent2: {
    id: number;
    name: string;
    team_id: string | null;
    score: number | null;
    result: string | null;
  } | null;
  games: Array<{
    id: number;
    number: number;
    opponent1_score: number | null;
    opponent2_score: number | null;
    status: number;
  }>;
}

/** Query one brackets-manager match, reshaped with opponents and games; idle when id is null. */
export const useBracketsManagerMatch = (matchId: number | null) => {
  return useQuery({
    queryKey: ['brackets-manager-match', matchId],
    queryFn: async () => {
      if (!matchId) return null;

      const data = await fetchBracketsManagerMatchData(matchId);
      const { matchData, gamesData, opponent1Data, opponent2Data } = data;
      const slot1 = { id: matchData.opponent1_id, result: matchData.opponent1_result };
      const slot2 = { id: matchData.opponent2_id, result: matchData.opponent2_result };
      const isOver = matchData.status === 4 || matchData.status === 5; // completed, archived

      const result: BracketsManagerMatchData = {
        id: matchData.id,
        stage_id: matchData.stage_id,
        group_id: matchData.group_id,
        round_id: matchData.round_id,
        number: matchData.number,
        status: matchData.status,
        isBye: isByeSlot(slot1, slot2, isOver) || isByeSlot(slot2, slot1, isOver),
        opponent1: opponent1Data
          ? {
              id: opponent1Data.id,
              name: opponent1Data.name ?? '',
              team_id: opponent1Data.team_id ?? null,
              score: matchData.opponent1_score,
              result: matchData.opponent1_result,
            }
          : null,
        opponent2: opponent2Data
          ? {
              id: opponent2Data.id,
              name: opponent2Data.name ?? '',
              team_id: opponent2Data.team_id ?? null,
              score: matchData.opponent2_score,
              result: matchData.opponent2_result,
            }
          : null,
        games: gamesData,
      };

      return result;
    },
    enabled: Boolean(matchId),
  });
};
