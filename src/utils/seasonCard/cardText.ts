import type { NamedMatch, SeasonCard, SeasonCardOption } from './buildSeasonCard';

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
  return [
    regular.length > 0 ? `Regular season by date: ${say(regular)}.` : '',
    playoffs.length > 0 ? `Playoffs: ${say(playoffs)}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
};

/** "Regular 3–7", "Playoffs 0–2", "All 3–9": the parts first, when they are known. */
export const recordParts = ({ parts, total }: SeasonCard): Array<[string, string]> => [
  ...(parts ? [['Regular', parts.regular] as [string, string]] : []),
  ...(parts?.playoffs ? [['Playoffs', parts.playoffs] as [string, string]] : []),
  ['All', total],
];

/** "Match 5 of 10 · regular season", for a headline about one dated match. */
export const matchNumber = (card: SeasonCard, option: SeasonCardOption): string | null => {
  if (option.treatment !== 'strip' || option.matchIds.length !== 1) return null;
  const regular = card.matches.filter((match) => !match.playoff);
  const index = regular.findIndex((match) => match.id === option.matchIds[0]);
  // Two matches stored at one time have no known order, so no number either.
  const sharesTime = regular.some(
    (match, other) => other !== index && match.date === regular[index]?.date
  );
  return index < 0 || sharesTime
    ? null
    : `Match ${index + 1} of ${regular.length} · regular season`;
};

/** The address that opens this season and this moment, whatever the team is called later. */
export const cardPath = (teamId: string, card: SeasonCard, option: SeasonCardOption): string =>
  `/teams/${teamId}?${new URLSearchParams({ card: card.seasonId, moment: option.key })}`;

/** Everything the picture says, as text to paste. */
export const cardMessage = (card: SeasonCard, option: SeasonCardOption): string =>
  [
    `${card.teamName} · ${card.seasonName}`,
    option.headline,
    option.text,
    `Record: ${recordParts(card)
      .map(([label, value]) => `${label} ${value}`)
      .join(', ')}.`,
  ].join('\n');
