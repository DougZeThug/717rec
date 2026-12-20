import { useMutation, useQueryClient } from '@tanstack/react-query';

import { batchInvalidateQueries } from '@/hooks/matches/utils/queryCacheUtils';
import { SeasonLifecycleService } from '@/services/seasons/SeasonLifecycleService';

interface CreateSeasonData {
  name: string;
  start_date: string;
  end_date?: string | null;
}

interface UpdateSeasonData extends CreateSeasonData {
  id: string;
}

interface ArchiveSeasonData {
  id: string;
}

// Season-wide operations (activate / archive / partial-archive / finalize)
// touch matches, team stats, rankings, standings, playoff brackets and career
// data, so every related cache is invalidated. Shared here so the five broad
// mutations stay in sync instead of repeating the same list.
const SEASON_WIDE_QUERY_KEYS = [
  'seasons',
  'matches',
  'teams',
  // Per-team reads scoped to the active season (v_team_details, or the active
  // season looked up directly). A prefix match, so 'team-details' covers every
  // ['team-details', teamId].
  'team-power-scores',
  'team-details',
  'season-opponent-history',
  // The team page's last-season cards: archiving or finalizing a season
  // writes the stats rows they read, and changes which season counts as "last".
  'team-season-results',
  // Home-page recap and movers read the active season and cache for 5 minutes.
  // A prefix match, so 'weekly-power-score-trends' covers every direction/limit.
  'weekly-recap',
  'weekly-power-score-trends',
  'careerRankings',
  'bracket-data',
];

export const useSeasonMutations = () => {
  const queryClient = useQueryClient();

  const createSeason = useMutation({
    mutationFn: SeasonLifecycleService.createSeason,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['seasons'] });
    },
  });

  const updateSeason = useMutation({
    mutationFn: ({ id, ...data }: UpdateSeasonData) =>
      SeasonLifecycleService.updateSeason(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['seasons'] });
    },
  });

  // Switches the "Confirm your team" card on the home page on and off. The
  // confirmation query has its own key, so invalidate that as well.
  const setSeasonConfirmationOpen = useMutation({
    mutationFn: ({ id, open }: { id: string; open: boolean }) =>
      SeasonLifecycleService.setSeasonConfirmationOpen(id, open),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['seasons'] });
      queryClient.invalidateQueries({ queryKey: ['seasons', 'confirmation'] });
    },
  });

  // Activating changes which season the league counts as current, and every
  // power score, ranking and standing is derived from that. Refreshing only the
  // season list left the rest holding the previous season's numbers for as long
  // as they stayed fresh — the playoffs page showed them as the new season's
  // projected seeds.
  const activateSeason = useMutation({
    mutationFn: SeasonLifecycleService.activateSeason,
    onSuccess: () => {
      batchInvalidateQueries(queryClient, SEASON_WIDE_QUERY_KEYS);
    },
  });

  // Same side-effect surface as archiveSeason — partial-archive archives
  // regular-season matches and resets team counters, so all match/stats caches
  // need invalidation too.
  const activateSeasonWithPartialArchive = useMutation({
    mutationFn: SeasonLifecycleService.activateSeasonWithPartialArchive,
    onSuccess: () => {
      batchInvalidateQueries(queryClient, SEASON_WIDE_QUERY_KEYS);
    },
  });

  const finalizePlayoffs = useMutation({
    mutationFn: SeasonLifecycleService.finalizePlayoffs,
    onSuccess: () => {
      batchInvalidateQueries(queryClient, SEASON_WIDE_QUERY_KEYS);
    },
  });

  const archiveSeason = useMutation({
    mutationFn: ({ id }: ArchiveSeasonData) => SeasonLifecycleService.archiveSeason(id),
    onSuccess: () => {
      // Broad invalidation since archival touches matches, stats, rankings, etc.
      batchInvalidateQueries(queryClient, SEASON_WIDE_QUERY_KEYS);
    },
  });

  const partialArchiveSeason = useMutation({
    mutationFn: ({ id }: ArchiveSeasonData) => SeasonLifecycleService.partialArchiveSeason(id),
    onSuccess: () => {
      batchInvalidateQueries(queryClient, SEASON_WIDE_QUERY_KEYS);
    },
  });

  return {
    createSeason,
    updateSeason,
    setSeasonConfirmationOpen,
    activateSeason,
    activateSeasonWithPartialArchive,
    finalizePlayoffs,
    archiveSeason,
    partialArchiveSeason,
  };
};
