// Types for career calculation utilities
import type { CareerCheck, CareerReview, SeasonRecords } from '@/types/career';

interface DivisionRecord {
  wins: number;
  losses: number;
}

export interface DivisionRecords {
  competitive: DivisionRecord;
  intermediate: DivisionRecord;
  recreational: DivisionRecord;
}

interface PlayoffConsistency {
  seasonsPlayed: number;
  seasonsInPlayoffs: number;
  playoffRate: number;
}

export interface TeamTotals {
  career_match_wins: number;
  career_match_losses: number;
  career_game_wins: number;
  career_game_losses: number;
  career_playoff_wins: number;
  career_playoff_losses: number;
  championships: number;
  runner_ups: number;
  playoff_finishes: PlayoffFinish[];
  career_power_score: number;
  career_sweep_rate: number;
  career_sweeps: number;
  career_clutch_wins: number;
  career_clutch_game3s: number;
  career_clutch_win_pct: number;
  career_sos: number;
  division_records: DivisionRecords;
  playoff_consistency: PlayoffConsistency;
  /** The figures above that nobody can say now. Missing: none (src/utils/career/careerCheck.ts). */
  in_review?: CareerReview;
  /** The season records that the totals add up. */
  season_records: SeasonRecords;
  /** What the league's results say about them, when that corrected the totals. */
  check?: CareerCheck;
}

// Input types for calculation functions
export interface SeasonStats {
  match_wins: number | null;
  match_losses: number | null;
  game_wins: number | null;
  game_losses: number | null;
  champion: boolean | null;
  runner_up: boolean | null;
  playoff_rank: number | null;
  sos: number | null;
  division_name: string | null;
  power_score?: number | null;
  /**
   * start_date orders the Playoff History list (newest first). is_archived says
   * the season is closed, so an empty place is a gap and not "still playing".
   * is_active and playoffs_active say that its results can still move.
   */
  seasons?: {
    name: string;
    start_date?: string | null;
    is_archived?: boolean | null;
    is_active?: boolean | null;
    playoffs_active?: boolean | null;
  } | null;
  season_id?: string | null;
}

export interface MatchData {
  winner_id: string | null;
  loser_id: string | null;
  team1_game_wins: number | null;
  team2_game_wins: number | null;
  team1_id: string | null;
  team2_id: string | null;
  season_id: string | null;
  team1?: { id: string; divisions: { name: string } | null } | null;
  team2?: { id: string; divisions: { name: string } | null } | null;
}

export interface ArchivedMatchData {
  winner_id: string | null;
  loser_id: string | null;
  team1_game_wins: number | null;
  team2_game_wins: number | null;
  team1_id: string | null;
  team2_id: string | null;
  season_id: string | null;
}

export interface PlayoffMatchData {
  winner_id: string | null;
  loser_id: string | null;
  team1_score: number | null;
  team2_score: number | null;
  team1_id: string | null;
  team2_id: string | null;
  bracket_id: string | null;
  round?: number | null;
  position?: number | null;
  match_type?: string | null;
}

export interface CareerMatchStatsResult {
  career_match_wins: number;
  career_match_losses: number;
  career_game_wins: number;
  career_game_losses: number;
}

export interface SweepRateResult {
  career_sweeps: number;
  career_sweep_rate: number;
}

export interface PlayoffStatsResult {
  career_playoff_wins: number;
  career_playoff_losses: number;
  competitive_playoff_wins: number;
}

export interface PlayoffFinish {
  /** The stored place. Null: the team played in the playoffs, but no place is stored. */
  rank: number | null;
  season_name: string;
  division_name: string;
  /** The season's start date (YYYY-MM-DD). Used only to show the list newest first. */
  season_start_date?: string | null;
  /** Playoff matches won and lost that season, byes left out. Missing: no match on record. */
  wins?: number;
  losses?: number;
  /** The season, for the link to its bracket. Display only. */
  season_id?: string | null;
  /**
   * The stored title and runner-up flags of that season row. The finish word
   * reads them first, so the list agrees with the Championships and
   * Runner-ups counts. Display only: the career Power Score reads the
   * division names, not these.
   */
  champion?: boolean | null;
  runner_up?: boolean | null;
}

export type DivisionTier = 'competitive' | 'intermediate' | 'recreational';
