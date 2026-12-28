/** What the season card of one team is worked out from. All of it is public. */

/** One season of the team, as stored. */
export interface CardSeason {
  id: string;
  name: string;
  startDate: string | null;
  /** The season and its playoffs are both closed. */
  isOver: boolean;
  /** The team's division that season. Null: unknown, or it dropped out. */
  divisionName: string | null;
  /** Stored totals, playoffs included. */
  matchWins: number;
  matchLosses: number;
  playoffRank: number | null;
  isChampion: boolean;
  isRunnerUp: boolean;
}

/** One completed match of the team, from its own side. */
export interface CardMatch {
  id: string;
  seasonId: string | null;
  opponentId: string | null;
  /** 'T': completed with no winner. */
  result: 'W' | 'L' | 'T';
  /** Games won and lost, or null when the score was not stored. */
  games: [number, number] | null;
  /** The stored start time. A playoff match has none. */
  date: string | null;
  /** Null for a regular-season match. */
  playoff: { group: string | null; round: number | null; isFinal: boolean } | null;
}

/** One published weekly recap, frozen when it was published. */
export interface CardEdition {
  seasonSlug: string;
  weekNumber: number;
  weekStartIso: string;
  weekEndIso: string;
  /** The approved line about this team, or null. */
  line: string | null;
  /** Team names as they were printed that week, by team id. */
  names: Record<string, string>;
}

export interface SeasonCardSource {
  /** Every stored season of the team, newest first. */
  seasons: CardSeason[];
  /** Every completed match of the team, all seasons, in no order. */
  matches: CardMatch[];
  /** The season the card is about, or null when the team has no such season. */
  season: CardSeason | null;
  /** Champions of that season: team id to division name. */
  champions: Record<string, string | null>;
  /** Teams that dropped out of that season: never named on a card. */
  droppedOut: string[];
  /** Published recaps of that season, newest week first. */
  editions: CardEdition[];
}
