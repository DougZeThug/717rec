import { MIN_MATCHES } from './rivalryUtils';

/** The all-time record between two teams, from one team's side. */
export interface SeriesRecord {
  /** Meetings this team won. */
  myWins: number;
  /** Meetings the opponent won. */
  theirWins: number;
}

export interface SeriesLine {
  /** What the ticket prints, e.g. "Series: you lead 4–2 (decided matches)". */
  printed: string;
  /** What a screen reader hears instead: no dash to read as "minus". */
  spoken: string;
}

const wins = (count: number): string => `${count} ${count === 1 ? 'win' : 'wins'}`;
const losses = (count: number): string => `${count} ${count === 1 ? 'loss' : 'losses'}`;

/**
 * One short line for an upcoming match ticket: the series between the two
 * teams, or null. Only decided meetings count (a tie has no winner, so the
 * head-to-head read never counts it), and the line says so. Fewer than
 * MIN_MATCHES decided meetings is no series: one or two results do not make
 * a rivalry, so the ticket says nothing.
 */
export const formatSeriesLine = (record: SeriesRecord | null | undefined): SeriesLine | null => {
  if (!record) return null;
  const { myWins, theirWins } = record;
  if (myWins + theirWins < MIN_MATCHES) return null;

  const score = `${Math.max(myWins, theirWins)}–${Math.min(myWins, theirWins)}`;
  const tally = `${wins(myWins)} to ${losses(theirWins)}`;
  const note = 'Ties are not counted.';

  if (myWins > theirWins) {
    return {
      printed: `Series: you lead ${score} (decided matches)`,
      spoken: `Series: you lead, ${tally}. ${note}`,
    };
  }
  if (theirWins > myWins) {
    return {
      printed: `Series: they lead ${score} (decided matches)`,
      spoken: `Series: they lead, ${tally}. ${note}`,
    };
  }
  return {
    printed: `Series: level ${score} (decided matches)`,
    spoken: `Series: level, ${tally}. ${note}`,
  };
};
