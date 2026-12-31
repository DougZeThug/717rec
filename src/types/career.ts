// Career stats related types

/** The lowest and the highest that a figure can be. */
export interface FigureRange {
  low: number;
  high: number;
}

/** The career figures that a result corrected after its season closed can put in doubt. */
export type CareerFigure =
  | 'careerMatchWins'
  | 'careerWinPercentage'
  | 'careerGameWins'
  | 'careerGameWinPercentage'
  | 'careerSweepRate'
  | 'careerSos'
  | 'careerPowerScore'
  | 'championships'
  | 'runnerUps';

/**
 * The figures of one team that nobody can say now, each with what it can be. A page
 * prints "Under review" for them and gives them no rank. Titles and second places are
 * the exception: their number stays, and counts only the ones that the results do not
 * deny. One rule for every page: src/utils/career/careerCheck.ts.
 */
export type CareerReview = Partial<Record<CareerFigure, FigureRange>>;

/** A team's stored season records in a few words, by season (seasonRecords in careerCheck.ts). */
export type SeasonRecords = Record<string, string>;

/** What the stored sums of one team are off by. `low` and `high` are the same when it is known. */
export interface CareerCheck {
  wins: FigureRange;
  losses: FigureRange;
  gameWins: FigureRange;
  gameLosses: FigureRange;
  titles: FigureRange;
  runnerUps: FigureRange;
  /** Each season's Power Score times its matches, and the points for titles. */
  seasonScores: FigureRange;
  bonus: FigureRange;
  isRecordKnown: boolean;
  areGamesKnown: boolean;
  isScoreKnown: boolean;
  /** Matches that are on one side only: in the record, or in the results. */
  doubtfulMatches: number;
  /** The seasons whose stored title or second place the results deny. */
  deniedSeasons: Set<string>;
  /** The team's stored records of the closed seasons that the check was made from. */
  records: SeasonRecords;
}

export interface CareerRanking {
  teamId: string;
  teamName: string;
  logoUrl?: string | null;
  imageUrl?: string | null;
  divisionName?: string | null; // Carried on every career row; the CSV export reads it

  // Career match stats
  careerMatchWins: number;
  careerMatchLosses: number;
  careerWinPercentage: number;

  // Career game stats
  careerGameWins: number;
  careerGameLosses: number;
  careerGameWinPercentage: number;

  // Career playoff stats
  careerPlayoffWins: number;
  careerPlayoffLosses: number;
  careerPlayoffWinPercentage: number;

  // Achievements
  championships: number;
  runnerUps: number;

  // Career sweep/clutch stats
  careerSweepRate: number;
  careerClutchWinPct: number;
  careerClutchGame3s: number;

  // Career power score and meta stats
  careerPowerScore: number;
  careerSos: number;
  playoffFinishes: number;

  /** Missing: nothing is under review. */
  inReview?: CareerReview;
  /** The season records that the figures add up. */
  seasonRecords?: SeasonRecords;
  /** What the league's results say about them. Missing: they deny nothing, or nobody asked. */
  check?: CareerCheck;
}
