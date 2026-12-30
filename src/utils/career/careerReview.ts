/** How a page reads a career figure that can be under review (see careerCheck.ts). */
import type { CareerFigure, CareerRanking, FigureRange } from '@/types/career';

type Reviewed = Pick<CareerRanking, 'inReview'>;

/** The words in the place of a figure that nobody can say now. */
export const UNDER_REVIEW = 'Under review';

/** True when the page must print "Under review" and not the figure. */
export const isInReview = (row: Reviewed | null | undefined, figure: string): boolean =>
  row?.inReview?.[figure as CareerFigure] !== undefined;

/**
 * A count of titles or second places while a corrected final leaves one of them open:
 * "7 or 8". With none that is sure it is under review, and never a zero.
 */
export const countText = (
  row: Reviewed | null | undefined,
  figure: 'championships' | 'runnerUps',
  count: number
): string => {
  const range = row?.inReview?.[figure];
  if (!range) return `${count}`;
  if (range.low <= 0) return UNDER_REVIEW;
  return `${range.low} ${range.high - range.low === 1 ? 'or' : 'to'} ${range.high}`;
};

/** What the figure can be: one number, unless it is under review. */
export const rangeOf = (row: CareerRanking, figure: CareerFigure): FigureRange =>
  row.inReview?.[figure] ?? { low: row[figure], high: row[figure] };

/**
 * False when nobody can say which place `row` has among `all`: its own figure is under
 * review, or another team's can be on either side of it (or level with it). A team
 * under review keeps its place in the count, and nobody moves up into it.
 */
export const hasCertainPlace = (
  row: CareerRanking,
  all: readonly CareerRanking[],
  figure: CareerFigure
): boolean => {
  if (isInReview(row, figure)) return false;
  const value = row[figure];
  return !all.some((other) => {
    if (!isInReview(other, figure)) return false;
    const { low, high } = rangeOf(other, figure);
    return low <= value && value <= high;
  });
};

const hasFigure = (figure: string, row: CareerRanking): figure is CareerFigure =>
  typeof row[figure as keyof CareerRanking] === 'number';

/** One row of a career list, with its number in the order. */
export interface PlacedRanking {
  ranking: CareerRanking;
  place: number | null;
}

/**
 * The rows of a career list in their order, each with its number. The teams whose figure
 * is under review come last and have no number (null), and neither has a team that one
 * of them can be ahead of or behind.
 */
export const placeRows = (
  rankings: readonly CareerRanking[],
  field: string,
  direction: 'asc' | 'desc'
): PlacedRanking[] => {
  const valueOf = (row: CareerRanking) => (hasFigure(field, row) ? row[field] : 0);
  // Titles and second places keep a number while one of them is under review.
  const isCount = field === 'championships' || field === 'runnerUps';
  const isLast = (row: CareerRanking) => !isCount && isInReview(row, field);
  const sign = direction === 'asc' ? 1 : -1;
  const sorted = [...rankings].sort(
    (a, b) => Number(isLast(a)) - Number(isLast(b)) || sign * (valueOf(a) - valueOf(b))
  );
  const last = sorted.filter(isLast);
  return sorted.map((ranking, index) => {
    const figure = field as CareerFigure;
    if (!hasCertainPlace(ranking, rankings, figure)) return { ranking, place: null };
    const value = valueOf(ranking);
    const ahead = last.filter((row) => sign * (rangeOf(row, figure).low - value) < 0).length;
    return { ranking, place: index + 1 + ahead };
  });
};
