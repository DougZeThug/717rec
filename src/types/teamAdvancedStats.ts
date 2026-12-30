export interface DivisionSeasonRecord {
  wins: number;
  losses: number;
  gameWins: number;
  gameLosses: number;
}

export interface SeasonBreakdown {
  seasonId: string;
  seasonName: string;
  divisionName: string;
  // Match stats
  matchWins: number;
  matchLosses: number;
  winPct: number;
  // Game stats
  gameWins: number;
  gameLosses: number;
  gameWinPct: number;
  // Advanced metrics
  sos: number | null;
  powerScore: number | null;
  /**
   * Set when a result was corrected after the season closed: the Power Score is old
   * then, and not given. The wins and losses, and the games, are the ones the results
   * give, or under review where they do not give them.
   */
  correction?: { hasRecord: boolean; hasGames: boolean } | null;
  // Playoff stats
  playoffWins: number;
  playoffLosses: number;
  playoffRank: number | null;
  /** Another team of the same division and season has the same place. */
  isTiedPlace: boolean;
  /** The season is closed and the team played in its playoffs, but no place is stored. */
  isPlaceUnderReview: boolean;
  /** The Playoffs page with the team's bracket open, or null when there is not exactly one. */
  bracketHref: string | null;
  isChampion: boolean;
  isRunnerUp: boolean;
  isTop3: boolean;
  // Match quality
  sweeps: number;
  sweepRate: number;
  closeWins: number; // 2-1 wins
  closeLosses: number; // 1-2 losses
  clutchFactor: number | null; // closeWins / (closeWins + closeLosses)
  // Division records for that season
  divisionRecords: {
    competitive: DivisionSeasonRecord;
    intermediate: DivisionSeasonRecord;
    recreational: DivisionSeasonRecord;
  };
}

/**
 * One season's stored result: the part of a SeasonBreakdown that the team
 * page's last-season cards show, read without the breakdown's match reads.
 */
export type TeamSeasonResult = Pick<
  SeasonBreakdown,
  | 'seasonId'
  | 'seasonName'
  | 'divisionName'
  | 'matchWins'
  | 'matchLosses'
  | 'gameWins'
  | 'gameLosses'
  | 'powerScore'
  | 'playoffRank'
  | 'isChampion'
  | 'isRunnerUp'
>;

/** One team's stored result for one season, from the league-wide read. */
export type LeagueSeasonResult = TeamSeasonResult & {
  teamId: string;
  /** The season's start date (YYYY-MM-DD); null only if the season is unknown. */
  seasonStartDate: string | null;
  /** The season and its playoffs are both closed: its record does not change any more. */
  isOver: boolean;
};

export interface TeamAdvancedStats {
  seasons: SeasonBreakdown[];
  // Aggregated trends
  bestSeason: SeasonBreakdown | null;
  worstSeason: SeasonBreakdown | null;
  /** Null while no season has a Power Score to count. */
  averagePowerScore: number | null;
  powerScoreTrend: 'improving' | 'declining' | 'stable';
  /** How many rated seasons the trend compares; null with fewer than two. */
  powerScoreTrendCounts: { recent: number; previous: number } | null;
  // Best/worst division performance
  bestDivisionTier: 'competitive' | 'intermediate' | 'recreational' | null;
  worstDivisionTier: 'competitive' | 'intermediate' | 'recreational' | null;
}
