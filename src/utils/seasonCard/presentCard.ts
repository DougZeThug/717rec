/**
 * What a season card shows, worked out once. The page, the words for a screen
 * reader and the picture all print this, and the copied text is a short part of
 * it, so none of them can say something the others do not.
 */
import type { NamedMatch, SeasonCard, SeasonCardOption } from './buildSeasonCard';
import { matchNumber, patternInWords, recordParts } from './cardText';
import { day, nightOf } from './words';

/** One match behind the headline, with its score. */
export interface ResultRow {
  id: string;
  opponentName: string;
  /** The opponent's art, or null when the card may not name the team. */
  opponentLogoUrl: string | null;
  isNamed: boolean;
  /** "Grand Final", as the bracket page calls it. */
  round: string | null;
  /** "vs No. 2", the opponent's seed: it stands over its name. */
  seed: string | null;
  /** "Won" or "Lost": this team's side of the score. */
  verb: string;
  /** "for the title", what this team's win was worth. */
  prize: string | null;
  /** The match that decided the story. */
  isDecider: boolean;
  /** A match the words turn on: the picture keeps it. */
  isKey: boolean;
  /** "2–0", or null when no score is stored. */
  score: string | null;
  /** The whole row as one sentence. */
  spoken: string;
  /** The match itself on Compare, or null. */
  href: string | null;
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
  headline: string;
  /** The headline where no result stands beside it, as in the pasted text. */
  alone: string;
  text: string;
  /** One short fact for the pasted text, or null when the headline says it all. */
  share: string | null;
  /** Why the card names no finish or no record, while it is in doubt. */
  notice: string | null;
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
  /** The matches behind a strip, for the reader who opens them. Never in the picture. */
  proof: { label: string; parts: Array<{ title: string | null; rows: ResultRow[] }> } | null;
  /** "Match 5 of 10 · regular season". */
  number: string | null;
  link: SeasonCardOption['link'];
}

const RESULT_VERBS = { W: 'beat', L: 'lost to', T: 'tied' } as const;
const SCORE_VERBS = { W: 'Won', L: 'Lost', T: 'Tied' } as const;

const toRow = (
  teamName: string,
  match: NamedMatch,
  option: SeasonCardOption,
  round = match.roundName
): ResultRow => {
  const prize = option.prizes?.[match.id] ?? null;
  const place = option.seeds?.[match.opponentId ?? ''];
  const seed = place ? `vs No. ${place}` : null;
  const score = match.games ? `${match.games[0]}–${match.games[1]}` : null;
  const opponent = [place && `No. ${place} seed`, match.opponentName ?? 'another team']
    .filter(Boolean)
    .join(' ');
  // The team is the subject, so no word about the win can go to the other one.
  const sentence = [teamName, RESULT_VERBS[match.result], opponent, score, prize];
  return {
    id: match.id,
    opponentName: match.opponentName ?? 'Another team',
    opponentLogoUrl: match.opponentLogoUrl,
    isNamed: match.opponentName !== null,
    round,
    seed,
    verb: SCORE_VERBS[match.result],
    prize,
    isDecider: option.deciderId === match.id,
    isKey: option.keyIds?.includes(match.id) ?? false,
    score,
    spoken: `${round ? `${round}: ` : ''}${sentence.filter(Boolean).join(' ')}.`,
    href: match.matchHref,
  };
};

/** The round of a playoff match, or the night. A match with no stored date shows none. */
const placeOf = (match: NamedMatch): string | null => {
  if (match.playoff) return match.roundName ?? 'Playoffs';
  return nightOf(match) ? day(match) : null;
};

const toProof = (card: SeasonCard, option: SeasonCardOption): CardPresentation['proof'] =>
  option.proof
    ? {
        label: option.proof.label,
        parts: option.proof.parts.map(({ title, matchIds }) => ({
          title,
          rows: card.matches
            .filter((match) => matchIds.includes(match.id))
            .map((match) => toRow(card.teamName, match, option, placeOf(match))),
        })),
      }
    : null;

/** What the headline says where nothing under it explains it. */
export const headlineAlone = ({ alone, headline }: SeasonCardOption): string => alone ?? headline;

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
    headline: option.headline,
    alone: headlineAlone(option),
    text: option.text,
    share: option.share ?? null,
    notice: card.notice,
    isTitle: option.treatment === 'title',
    rows: isStrip
      ? []
      : card.matches
          .filter((match) => option.matchIds.includes(match.id))
          .map((match) => toRow(card.teamName, match, option)),
    strip:
      isStrip && card.matches.length > 0
        ? {
            regular: card.matches.filter((match) => !match.playoff),
            playoffs: card.matches.filter((match) => match.playoff),
            marked: option.matchIds,
            spoken: patternInWords(card.matches, option.matchIds),
          }
        : null,
    proof: toProof(card, option),
    number: matchNumber(card, option),
    link: option.link,
  };
};

/**
 * The words for a group chat: whose season, a headline that stands alone with one fact,
 * and why no finish is named. The link that goes after them opens the card, which has
 * every score.
 */
export const cardMessage = (shown: CardPresentation): string =>
  [
    [shown.teamName, shown.seasonName].join(' · '),
    [shown.alone, shown.share].filter(Boolean).join(' '),
    shown.notice,
  ]
    .filter(Boolean)
    .join('\n');
