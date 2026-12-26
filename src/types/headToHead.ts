export interface HeadToHeadRecord {
  team_id: string;
  opponent_id: string;
  opponent_name: string;
  opponent_image_url?: string;
  matches_played: number;
  wins: number;
  losses: number;
  game_wins: number;
  game_losses: number;
  win_pct: number;
  last_played_at: string | null;
}

export interface HeadToHeadResponse {
  team_id: string;
  opponent_id: string;
  matches_played: number;
  wins: number;
  losses: number;
  game_wins: number;
  game_losses: number;
  win_pct: number;
  last_played_at: string | null;
}

/** Where a playoff match was played. */
export interface PlayoffMatchInfo {
  /** Null when the match has no bracket or its bracket has no season. */
  seasonName: string | null;
  /** 'winners', 'losers', 'finals', 'play-in' or 'play-in-2'. */
  matchType: string;
  round: number;
}

export interface OpponentHistory {
  matches: Array<{
    id: string;
    date: string;
    team1_id: string;
    team2_id: string;
    team1_name: string;
    team2_name: string;
    team1_score: number;
    team2_score: number;
    team1_game_wins: number;
    team2_game_wins: number;
    /**
     * The winning team's id, or null when the match completed with no winner.
     * Use this, not winner_name, to decide a result: team names are not unique.
     */
    winner_id: string | null;
    /** Null when the match completed with no winner (a tie). Display only. */
    winner_name: string | null;
    location?: string;
    /** Null: a regular season match. Left out: the playoff read failed, so we do not know. */
    playoff?: PlayoffMatchInfo | null;
  }>;
  summary: HeadToHeadRecord;
}
