import type { BracketState } from '@/constants/brackets';

// Core domain types ---------------------------------------------
export interface PlayoffBracket {
  id: string;
  name?: string;
  division?: string;
  divisionId?: string;
  format: string;
  matches?: PlayoffMatch[];
  champion?: string;
  state: BracketState;
  created_at?: string;
  challonge_tournament_id?: number;
  uses_brackets_manager?: boolean;
  /** The bracket's season. Missing when the bracket row has none. */
  seasonId?: string;
  /** The team stored as the winners-bracket champion. Not proof of a title on its own. */
  wbChampion?: { id: string; name: string; logoUrl: string | null };
  participants?: Array<{
    position: number;
    team_id: string;
    name: string;
    logo_url?: string;
    image_url?: string;
  }>;
}

export interface PlayoffMatch {
  id: string;
  round: number;
  position: number;
  team1Id: string | null;
  team2Id: string | null;
  winnerId: string | null;
  loserId?: string | null;
  team1Score?: number | null;
  team2Score?: number | null;
  team1GameWins?: number | null;
  team2GameWins?: number | null;
  matchType: PlayoffMatchType;
  bestOf: number;
  games?: PlayoffGame[];
  team1Seed?: number | null;
  team2Seed?: number | null;
  nextWinMatchId?: string | null;
  nextLoseMatchId?: string | null;
  bracket_id: string;
  status?: PlayoffMatchStatus;
}

/**
 * playoff_matches.status values, synced from brackets-manager match statuses:
 * 'archived' = finished AND superseded by downstream rounds (bm status 5).
 * A match is over when its status is 'completed' OR 'archived' — check both
 * rather than comparing to 'completed' alone.
 */
type PlayoffMatchStatus = 'pending' | 'in_progress' | 'completed' | 'archived';

interface PlayoffGame {
  id: string;
  matchId?: string;
  gameNumber?: number;
  team1Score: number;
  team2Score: number;
  winnerId?: string;
  winner?: string;
}

export interface PlayoffTeam {
  divisionName?: string | null;
  id: string;
  name: string;
  logo_url?: string | null;
  image_url?: string | null;
  division_id?: string;
  created_at?: string;
  wins?: number;
  losses?: number;
  game_wins?: number;
  game_losses?: number;
  seed?: number;
  players?: string[];
}

type PlayoffMatchType = 'winners' | 'losers' | 'finals' | 'play-in' | 'play-in-2';

// Legacy type aliases for backward compatibility
export type Team = PlayoffTeam;
