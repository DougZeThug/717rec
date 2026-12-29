export interface SeasonPowerScoreData {
  seasonId: string;
  seasonName: string;
  powerScore: number | null;
  playoffRank: number | null;
  divisionName: string | null;
  isChampion: boolean;
  isRunnerUp: boolean;
  isTop3: boolean;
}
