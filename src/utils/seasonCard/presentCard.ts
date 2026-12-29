/**
 * What a season card shows, worked out once. The page, the words for a screen
 * reader, the copied text and the picture all print this, so none of them can
 * say something the others do not.
 */
import type { NamedMatch, SeasonCard, SeasonCardOption } from './buildSeasonCard';
import { matchNumber, patternInWords, recordParts } from './cardText';

/** One match behind the headline, with its score. */
export interface ResultRow {
  id: string;
  opponentName: string;
  /** The opponent's art, or null when the card may not name the team. */
  opponentLogoUrl: string | null;
  isNamed: boolean;
  seed?: number;
  decisive: boolean;
  /** "Grand Final", as the bracket page calls it. */
  round: string | null;
  /** "Forced the reset". */
  role: string | null;
  /** "2–0", or the plain result when no score is stored. */
  score: string;
  /** The whole row as one sentence. */
  spoken: string;
}

export interface CardPresentation {
  seasonName: string;
  divisionName: string | null;
  /** "Fall 2026 / Recreational". */
  seasonLine: string;
  teamName: string;
  nameToday: string | null;
  finish: string | null;
  record: Array<[string, string]>;
  /** A line break between title sentences can be collapsed on a narrow screen. */
  headline: string;
  chat: string;
  text: string;
  isTitle: boolean;
  /** The matches of the headline, each with its score. Empty for a strip. */
  rows: ResultRow[];
  /** The whole season in order, with the matches of the headline marked. */
  strip: {
    regular: NamedMatch[];
    playoffs: NamedMatch[];
    marked: string[];
    spoken: string;
  } | null;
  /** "Match 5 of 10 · regular season". */
  number: string | null;
  link: SeasonCardOption['link'];
}

const RESULT_VERBS = { W: 'beat', L: 'lost to', T: 'tied' } as const;

const toRow = (match: NamedMatch, option: SeasonCardOption): ResultRow => {
  const role = option.roles?.[match.id] ?? null;
  const score = match.games ? `${match.games[0]}–${match.games[1]}` : null;
  const seed = option.key === 'title-run' ? match.opponentSeed : undefined;
  const played = [
    RESULT_VERBS[match.result],
    seed && `No. ${seed}`,
    match.opponentName ?? 'another team',
    score,
  ];
  const sentence = `${played.filter(Boolean).join(' ')}.`;
  return {
    id: match.id,
    opponentName: match.opponentName ?? 'Another team',
    opponentLogoUrl: match.opponentLogoUrl,
    isNamed: match.opponentName !== null,
    seed,
    decisive: option.treatment === 'title' && Boolean(role) && match.id === option.matchIds.at(-1),
    round: match.roundName,
    role,
    score: score ?? match.result,
    spoken: `${match.roundName ? `${match.roundName}: ` : ''}${sentence}${role ? ` ${role}.` : ''}`,
  };
};

const chatFact = (card: SeasonCard, option: SeasonCardOption): string => {
  if (option.key === 'record') {
    return card.parts ? `${card.total} overall.` : option.text;
  }
  if (option.key === 'game-3') return `${option.text} · ${option.headline}`;
  if (option.key.startsWith('week-')) return option.text;
  return [option.headline, option.detail].filter(Boolean).join(' ');
};

export const presentCard = (card: SeasonCard, option: SeasonCardOption): CardPresentation => {
  const isStrip = option.treatment === 'strip';
  return {
    seasonName: card.seasonName,
    divisionName: card.divisionName,
    seasonLine: [card.seasonName, card.divisionName].filter(Boolean).join(' / '),
    teamName: card.teamName,
    nameToday: card.nameToday,
    finish: card.finish,
    record: recordParts(card),
    headline: option.treatment === 'title' ? option.headline.replace('. ', '.\n') : option.headline,
    chat: chatFact(card, option),
    text: option.text,
    isTitle: option.treatment === 'title',
    rows: isStrip
      ? []
      : card.matches
          .filter((match) => option.matchIds.includes(match.id))
          .map((match) => toRow(match, option)),
    strip:
      isStrip && card.matches.length > 0
        ? {
            regular: card.matches.filter((match) => !match.playoff),
            playoffs: card.matches.filter((match) => match.playoff),
            marked: option.matchIds,
            spoken: patternInWords(card.matches, option.matchIds),
          }
        : null,
    number: matchNumber(card, option),
    link: option.link,
  };
};

/** One fact for group chat. The share action appends the pinned address. */
export const cardMessage = (shown: CardPresentation): string =>
  `${shown.teamName} · ${shown.seasonName}\n${shown.chat}`;
