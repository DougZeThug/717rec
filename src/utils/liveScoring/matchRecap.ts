import type { Tables } from '@/integrations/supabase/types';
type MatchRoundRow = Tables<'match_rounds'>;

import { computePlayerStatLines, type PlayerStatLine } from './matchPlayerStats';
import { percentage } from './pprCalc';

export type TeamSide = 1 | 2;

/** Minimum rounds a player must have thrown to qualify as "Top Performer". */
const TOP_PERFORMER_MIN_ROUNDS = 2;
/** Minimum bag-tracked bags a player must have to qualify for the lowest off-board rate. */
const LOWEST_OFF_BOARD_MIN_BAGS = 4;

export interface RecapPlayer {
  playerId: string;
  name: string;
  roundsThrown: number;
  ppr: number | null;
  bagsIn: number;
  bagsOn: number;
  bagsOff: number;
  totalBags: number;
  holePct: number | null;
  boardPct: number | null;
  offPct: number | null;
}

interface RecapTeam {
  side: TeamSide;
  name: string;
  bagTotals: { in: number; on: number; off: number; total: number };
  players: RecapPlayer[];
}

interface RecapClosestGame {
  gameNumber: number;
  team1Score: number;
  team2Score: number;
  /** Read from the stored winner id, never from a team name: two teams can share one. */
  winnerSide: TeamSide | null;
  margin: number;
}

interface RecapTopPerformer {
  playerId: string;
  name: string;
  ppr: number;
  holePct: number | null;
}

interface RecapLowestOffBoard {
  playerId: string;
  name: string;
  offPct: number;
}

export interface MatchRecap {
  topPerformer: RecapTopPerformer | null;
  lowestOffBoard: RecapLowestOffBoard | null;
  closestGame: RecapClosestGame | null;
  teams: RecapTeam[];
}

/** Minimal shape needed to pick the closest game — matches LiveGameDerived. */
interface GameForRecap {
  game: { id: string; game_number: number; winner_team_id: string | null };
  totals: { team1: number; team2: number };
}

export interface ComputeMatchRecapInput {
  rounds: MatchRoundRow[];
  games: GameForRecap[];
  playerNames: Record<string, string>;
  /** Map of player_id -> which side (1 or 2) they play for. */
  playerTeamMap: Record<string, TeamSide>;
  team1Id: string | null;
  team2Id: string | null;
  team1Name: string;
  team2Name: string;
}

/** Attach a display name and derived hole/board/off percentages to a raw player stat line. */
function toRecapPlayer(line: PlayerStatLine, name: string): RecapPlayer {
  return {
    playerId: line.playerId,
    name,
    roundsThrown: line.roundsThrown,
    ppr: line.ppr,
    bagsIn: line.bagsIn,
    bagsOn: line.bagsOn,
    bagsOff: line.bagsOff,
    totalBags: line.totalBags,
    holePct: percentage(line.bagsIn, line.totalBags),
    boardPct: percentage(line.bagsOn, line.totalBags),
    offPct: percentage(line.bagsOff, line.totalBags),
  };
}

/** Pick the eligible player with the highest points-per-round, or null if none qualify. */
function pickTopPerformer(players: RecapPlayer[]): RecapTopPerformer | null {
  const eligible = players.filter(
    (p) => p.roundsThrown >= TOP_PERFORMER_MIN_ROUNDS && p.ppr !== null
  );
  if (eligible.length === 0) return null;
  const best = [...eligible].sort((a, b) => {
    /** Descending PPR gap; positive means b outranks a (null PPR counts as 0). */
    const pprDelta = (b.ppr ?? 0) - (a.ppr ?? 0);
    if (pprDelta !== 0) return pprDelta;
    // Tie-break: higher hole rate wins; nulls last.
    return (b.holePct ?? -1) - (a.holePct ?? -1);
  })[0];
  return {
    playerId: best.playerId,
    name: best.name,
    ppr: best.ppr as number,
    holePct: best.holePct,
  };
}

/** Pick the eligible player with the lowest off-board percentage, or null if none qualify. */
function pickLowestOffBoard(players: RecapPlayer[]): RecapLowestOffBoard | null {
  const eligible = players.filter(
    (p) => p.totalBags >= LOWEST_OFF_BOARD_MIN_BAGS && p.offPct !== null
  );
  if (eligible.length === 0) return null;
  const best = [...eligible].sort((a, b) => (a.offPct ?? 100) - (b.offPct ?? 100))[0];
  return {
    playerId: best.playerId,
    name: best.name,
    offPct: best.offPct as number,
  };
}

/** Which side a stored winner id names, or null when it is missing or names neither team. */
export function sideOfWinner(
  winnerId: string | null,
  team1Id: string | null,
  team2Id: string | null
): TeamSide | null {
  if (winnerId === null) return null;
  if (winnerId === team1Id) return 1;
  return winnerId === team2Id ? 2 : null;
}

/** Pick the game with the smallest margin (equal margins go to the later game). */
function pickClosestGame(
  games: GameForRecap[],
  team1Id: string | null,
  team2Id: string | null
): RecapClosestGame | null {
  if (games.length === 0) return null;
  // Closest margin wins; ties broken by later game number (more decisive spot).
  const sorted = [...games].sort((a, b) => {
    const marginA = Math.abs(a.totals.team1 - a.totals.team2);
    const marginB = Math.abs(b.totals.team1 - b.totals.team2);
    if (marginA !== marginB) return marginA - marginB;
    return b.game.game_number - a.game.game_number;
  });
  const { game, totals } = sorted[0];
  return {
    gameNumber: game.game_number,
    team1Score: totals.team1,
    team2Score: totals.team2,
    winnerSide: sideOfWinner(game.winner_team_id, team1Id, team2Id),
    margin: Math.abs(totals.team1 - totals.team2),
  };
}

/** A result printed beside the winner's name: that side's number first, "2–1". */
export function winnerFirstScore(
  score: { team1: number; team2: number },
  winnerSide: TeamSide | null
): string {
  return winnerSide === 2 ? `${score.team2}–${score.team1}` : `${score.team1}–${score.team2}`;
}

/** "Tossers won 21–17": one sentence for a game that was just won, wherever it is said. */
export function wonGameSentence(
  names: { team1: string; team2: string },
  totals: { team1: number; team2: number },
  winnerSide: TeamSide
): string {
  const name = winnerSide === 1 ? names.team1 : names.team2;
  return `${name} won ${winnerFirstScore(totals, winnerSide)}`;
}

/**
 * The game's result in words, the winning side's score first: "Tossers won
 * 21–17". When the stored winner is missing, or does not have the higher score,
 * each score stands beside its own team instead of naming a winner.
 */
export function closestGameResult(
  game: RecapClosestGame,
  team1Name: string,
  team2Name: string
): string {
  const { team1Score, team2Score, winnerSide } = game;
  if (winnerSide === 1 && team1Score > team2Score) {
    return `${team1Name} won ${team1Score}–${team2Score}`;
  }
  if (winnerSide === 2 && team2Score > team1Score) {
    return `${team2Name} won ${team2Score}–${team1Score}`;
  }
  if (winnerSide === null && team1Score === team2Score) return `tied ${team1Score}–${team2Score}`;
  return `${team1Name} ${team1Score}, ${team2Name} ${team2Score}`;
}

/** Sum a team's in/on/off bag counts across all rounds, skipping rounds with untracked bags. */
function teamBagTotals(
  rounds: MatchRoundRow[],
  side: TeamSide
): { in: number; on: number; off: number; total: number } {
  let bagsIn = 0;
  let bagsOn = 0;
  let bagsOff = 0;
  for (const r of rounds) {
    const roundBagsIn = side === 1 ? r.team1_bags_in : r.team2_bags_in;
    const roundBagsOn = side === 1 ? r.team1_bags_on : r.team2_bags_on;
    const roundBagsOff = side === 1 ? r.team1_bags_off : r.team2_bags_off;
    if (roundBagsIn == null || roundBagsOn == null || roundBagsOff == null) continue;
    bagsIn += roundBagsIn;
    bagsOn += roundBagsOn;
    bagsOff += roundBagsOff;
  }
  return { in: bagsIn, on: bagsOn, off: bagsOff, total: bagsIn + bagsOn + bagsOff };
}

/** Build the full post-match recap: per-team bag totals and rosters, closest game, and player picks. */
export function computeMatchRecap(input: ComputeMatchRecapInput): MatchRecap {
  const { rounds, games, playerNames, playerTeamMap, team1Id, team2Id, team1Name, team2Name } =
    input;

  const lines = computePlayerStatLines(rounds).map((line) =>
    toRecapPlayer(line, playerNames[line.playerId] ?? 'Former player')
  );

  /** Players on the given side, busiest throwers (then highest PPR) first. */
  const forSide = (side: TeamSide) =>
    lines
      .filter((p) => playerTeamMap[p.playerId] === side)
      .sort((a, b) => b.roundsThrown - a.roundsThrown || (b.ppr ?? 0) - (a.ppr ?? 0));

  const teams: RecapTeam[] = [
    {
      side: 1,
      name: team1Name,
      bagTotals: teamBagTotals(rounds, 1),
      players: forSide(1),
    },
    {
      side: 2,
      name: team2Name,
      bagTotals: teamBagTotals(rounds, 2),
      players: forSide(2),
    },
  ];

  return {
    topPerformer: pickTopPerformer(lines),
    lowestOffBoard: pickLowestOffBoard(lines),
    closestGame: pickClosestGame(games, team1Id, team2Id),
    teams,
  };
}

/**
 * Build a player_id -> team side map from a list of game_players rows.
 * Used by callers that have the raw bundle.
 */
export function buildPlayerTeamMap(
  gamePlayers: ReadonlyArray<{ player_id: string; team_id: string }>,
  team1Id: string | null
): Record<string, TeamSide> {
  const map: Record<string, TeamSide> = {};
  for (const gp of gamePlayers) {
    if (map[gp.player_id]) continue;
    map[gp.player_id] = gp.team_id === team1Id ? 1 : 2;
  }
  return map;
}
