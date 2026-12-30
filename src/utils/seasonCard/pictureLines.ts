/**
 * Which results the saved picture draws. The page lists them all; the picture
 * has room for five lines, so a longer run is told in part, in the order of play.
 */
import type { ResultRow } from './presentCard';
import { list } from './words';

/** More lines than this would run off the picture. */
const MAX_LINES = 5;
/** Two lines of small text. With longer names the scores stand alone. */
const MAX_SUMMARY = 110;

/** Two or more results in a row that share one line. */
export interface SummaryLine {
  id: string;
  summary: string;
  rows: ResultRow[];
}

const summarize = (rows: ResultRow[]): SummaryLine => {
  const [{ id, verb }] = rows;
  const isOneKind = rows.every((row) => row.verb === verb);
  const count = isOneKind
    ? `${rows.length} more ${verb === 'Won' ? 'wins' : 'results'}: `
    : `${rows.length} more: `;
  const say = (withName: boolean) =>
    count +
    list(
      rows.map((row) =>
        [
          !(isOneKind && verb === 'Won') && row.verb.toLowerCase(),
          withName && row.opponentName,
          row.score,
        ]
          .filter(Boolean)
          .join(' ')
      )
    );
  const named = say(true);
  return { id, summary: named.length > MAX_SUMMARY ? say(false) : named, rows };
};

/** The rows of `kept`, and one line for each stretch between them. */
const drawLines = (rows: ResultRow[], kept: ReadonlySet<ResultRow>) => {
  const lines: Array<ResultRow | SummaryLine> = [];
  let gap: ResultRow[] = [];
  const closeGap = () => {
    // One result takes one line either way.
    if (gap.length > 0) lines.push(gap.length === 1 ? gap[0] : summarize(gap));
    gap = [];
  };
  for (const row of rows) {
    if (kept.has(row)) {
      closeGap();
      lines.push(row);
    } else gap.push(row);
  }
  closeGap();
  return lines;
};

/**
 * The lines of the picture. The end stays first of all, then a win with a prize
 * and the match that decided the story, then those the words are about (the loss
 * and its rematch), then the results in order, as long as there is room. What
 * stands between them is one line with every score, so no result goes missing.
 */
export const pictureLines = (rows: ResultRow[]): Array<ResultRow | SummaryLine> => {
  if (rows.length <= MAX_LINES) return rows;
  const byWeight = [
    ...rows.slice(-1),
    ...rows.filter((row) => row.prize || row.isDecider),
    ...rows.filter((row) => row.isKey),
    ...rows,
  ];
  let kept: ReadonlySet<ResultRow> = new Set();
  for (const row of byWeight) {
    const more = new Set([...kept, row]);
    if (drawLines(rows, more).length <= MAX_LINES) kept = more;
  }
  return drawLines(rows, kept);
};
