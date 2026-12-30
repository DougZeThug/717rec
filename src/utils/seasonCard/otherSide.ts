/**
 * One match, told from both sides. A team's first win can be the loss that the other team
 * answered with a title. Each card may then point to the other one. Pure rules over two
 * finished cards: no team, season or night is named here.
 */
import type { SeasonCard, SeasonCardOption, SeasonCardResult } from './buildSeasonCard';
import { cardPath } from './momentLink';
import { canTell, nightOf, shortDay, type Shown } from './words';

/** Most answers are to two teams. More reads than this for one link are too many. */
const MAX_ASKED = 2;

const isFirstWin = ({ evidence }: SeasonCardOption): boolean => evidence === 'first-win';

/**
 * The matches of this story that the other team can tell too: the first win itself, or
 * the losses that a title answered. Empty for every other story, and for a card in doubt.
 */
export const matchesToAsk = (card: SeasonCard, option: SeasonCardOption): Shown[] => {
  if (card.notice || !card.parts) return [];
  const ids = new Set(isFirstWin(option) ? option.matchIds : option.answeredIds);
  const asked = card.matches.filter((match) => ids.has(match.id)).filter(canTell);
  return asked.length > MAX_ASKED ? [] : asked;
};

/** Whose story asks, and of which season. */
interface Asking {
  teamId: string;
  seasonId: string;
}

/** The other card tells this match too: the same id, teams, season and score, from its own side. */
const holdsMatch = (card: SeasonCard, asking: Asking, { id, games }: Shown): boolean => {
  const same = card.matches.find((match) => match.id === id);
  return (
    card.seasonId === asking.seasonId &&
    same?.opponentId === asking.teamId &&
    same.games?.[0] === games[1] &&
    same.games[1] === games[0]
  );
};

export interface OtherSide {
  /** "Oct 15", the night of the match. Null when no date is stored. */
  night: string | null;
  label: string;
  /** What the reader finds there. */
  cue: string;
  to: string;
}

/**
 * The link to the other team's story of `match`, or null. That team must have a card of
 * the same season, in no doubt, whose own story is about the same match: a first win
 * points to the title that answered it, and the title back to the first win.
 */
export const findOtherSide = (
  option: SeasonCardOption,
  asking: Asking,
  match: Shown,
  other: SeasonCardResult | null
): OtherSide | null => {
  if (other?.kind !== 'card') return null;
  const { card } = other;
  if (card.notice || !holdsMatch(card, asking, match)) return null;
  const tells = isFirstWin(option)
    ? (story: SeasonCardOption) => story.answeredIds?.includes(match.id)
    : (story: SeasonCardOption) => isFirstWin(story) && story.matchIds[0] === match.id;
  const stories = card.options.filter(tells);
  // The voice that the other card opens with, when it opens with this story.
  const story = stories.find(({ key }) => key === card.lead) ?? stories[0];
  return story
    ? {
        night: nightOf(match) ? shortDay(match) : null,
        // Only a title answers a loss, so the team behind an answer is a champion.
        ...(isFirstWin(option)
          ? { label: `How ${card.teamName} answered`, cue: 'Read the champions’ story' }
          : { label: `The first win of ${card.teamName}`, cue: 'Read their story' }),
        to: cardPath(match.opponentId, card, story),
      }
    : null;
};
