/** The address of one card, and what to say when its moment is not the same any more. */
import type { NamedMatch, SeasonCard, SeasonCardOption } from './buildSeasonCard';
import { shortId } from './words';

/** The moment an address names. */
export interface LinkedMoment {
  key: string;
  /** Which match, opponent or night it was about. Null in an older link. */
  event: string | null;
}

/** The parts of the address that a card owns. */
export interface CardParams {
  card: string;
  moment: string;
  event: string | null;
}

export const cardParams = (card: SeasonCard, option: SeasonCardOption): CardParams => ({
  card: card.seasonId,
  moment: option.key,
  event: option.event ?? null,
});

/** The same as the end of an address, after the team's part. */
export const cardSearch = (card: SeasonCard, option: SeasonCardOption): string => {
  const { event, ...params } = cardParams(card, option);
  return `?${new URLSearchParams(event ? { ...params, event } : params)}`;
};

/** The address that opens this season and this moment, whatever the team is called later. */
export const cardPath = (teamId: string, card: SeasonCard, option: SeasonCardOption): string =>
  `/teams/${teamId}${cardSearch(card, option)}`;

export const readLinkedMoment = (params: URLSearchParams): LinkedMoment | null => {
  const key = params.get('moment');
  return key ? { key, event: params.get('event') } : null;
};

/** What the picker called a moment that the results no longer hold. */
const LABELS: Record<string, string> = {
  title: 'The title',
  'title-answer': 'The answer',
  'title-answer-ours': 'The answer, in our words',
  'title-seed': 'The run from a low seed',
  'final-run': 'The run to the final',
  'third-place': 'The way to third place',
  turnaround: 'The turnaround',
  streak: 'The winning run',
  'close-losses': 'The close losses',
  'game-3': 'Game 3 record',
  'first-win': 'First win',
  'first-win-ours': 'First win, in our words',
  'champions-series': 'Every match with the champions',
  champions: 'Win over the champions',
  'champions-ours': 'Win over the champions, in our words',
  'first-meeting': 'A first matchup',
  repeat: 'A repeat opponent',
  'opening-night': 'The first night',
};

const labelOf = (key: string, option: SeasonCardOption | undefined): string => {
  if (option) return `“${option.label}”`;
  if (LABELS[key]) return `“${LABELS[key]}”`;
  if (/^week-\d+$/u.test(key)) return `“The league on week ${key.slice(5)}”`;
  return 'a moment';
};

/** As much as the results of today can say about it, and no more. */
const whatChanged = (
  key: string,
  old: NamedMatch | undefined,
  found: SeasonCardOption | undefined
): string => {
  if (old && old.result !== 'W' && /^(first-win|champions)/u.test(key)) {
    return `That match now counts as a ${old.result === 'L' ? 'loss' : 'tie'}.`;
  }
  return found
    ? 'Results changed since then, and it is now about another match.'
    : 'The card does not have it now: a result or a recap can change.';
};

/**
 * The option an address asks for, and what changed when the season no longer
 * holds it. A corrected score of the same match only changes the words. Another
 * match under the same key, or none, is another story: then the card shows the
 * plain record and says so, and never puts other words in the place of the old.
 */
export const readMoment = (
  card: SeasonCard,
  linked: LinkedMoment | null
): { option: SeasonCardOption; change: string | null } => {
  const record = card.options.find((option) => option.key === 'record') ?? card.options[0];
  if (!linked) {
    return { option: card.options.find(({ key }) => key === card.lead) ?? record, change: null };
  }
  const found = card.options.find((option) => option.key === linked.key);
  const isSameEvent = !linked.event || !found?.event || found.event === linked.event;
  if (found && isSameEvent) return { option: found, change: null };

  const label = labelOf(linked.key, found);
  const old = linked.event
    ? card.matches.find((match) => shortId(match.id) === linked.event)
    : undefined;
  const about = old?.opponentName ? `, the match against ${old.opponentName}` : '';
  return {
    option: record,
    change: `This link showed ${label}${about}. ${whatChanged(linked.key, old, found)} This is the full record.`,
  };
};
