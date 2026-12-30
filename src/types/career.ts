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
  /** Only the career table's own read: the season records it was made from (seasonRecordsKey). */
  seasonRecords?: string;
}
