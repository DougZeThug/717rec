import type { NamedMatch, SeasonCard, SeasonCardOption } from './buildSeasonCard';
import { hasKnownPlace } from './words';

const RESULT_WORDS = { W: 'win', L: 'loss', T: 'tie' } as const;

/** The results as words, for a reader who cannot see the pattern. */
export const patternInWords = (
  matches: readonly NamedMatch[],
  marked: readonly string[]
): string => {
  const say = (part: readonly NamedMatch[]) =>
    part
      .map(({ id, result }) => `${RESULT_WORDS[result]}${marked.includes(id) ? ' (this one)' : ''}`)
      .join(', ');
  const regular = matches.filter((match) => !match.playoff);
  const playoffs = matches.filter((match) => match.playoff);
  // A match with no date has no place in the order.
  const order = regular.every((match) => match.date) ? ' by date' : ', some dates unknown';
  return [
    regular.length > 0 ? `Regular season${order}: ${say(regular)}.` : '',
    playoffs.length > 0 ? `Playoffs: ${say(playoffs)}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
};

/** "Regular 3–7", "Playoffs 0–2", "All 3–9": the parts first, when they are known. */
export const recordParts = ({ parts, total }: SeasonCard): Array<[string, string]> => [
  ...(parts ? [['Regular', parts.regular] as [string, string]] : []),
  ...(parts?.playoffs ? [['Playoffs', parts.playoffs] as [string, string]] : []),
  total ? ['All', total] : ['Record', 'Under review'],
];

/**
 * "Match 5 of 10 · regular season", for a headline about one dated match, or
 * "First win: match 5 of 12, regular season" when the headline is about more.
 */
export const matchNumber = (card: SeasonCard, option: SeasonCardOption): string | null => {
  if (option.treatment !== 'strip' || option.matchIds.length !== 1) return null;
  const regular = card.matches.filter((match) => !match.playoff);
  const index = regular.findIndex((match) => match.id === option.matchIds[0]);
  if (index < 0 || !hasKnownPlace(regular, regular[index])) return null;
  const place = `${index + 1} of ${regular.length}`;
  return option.mark
    ? `${option.mark}: match ${place}, regular season`
    : `Match ${place} · regular season`;
};
