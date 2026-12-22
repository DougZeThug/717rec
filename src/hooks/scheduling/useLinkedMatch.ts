import { useLocation, useNavigationType } from 'react-router';

import { getMatchDateKey } from '@/hooks/useMyNextMatch';
import type { Match } from '@/types';
import { isMatchCompleted } from '@/utils/matchStatus';

interface LinkedMatch {
  /** The match the address names, also before the matches have loaded. */
  linkedMatchId: string | undefined;
  /** The night that match is on. Null while it is not known, and for a returning reader. */
  linkedNight: string | null;
  /** The tab that holds that match, while its night is on screen. */
  linkedTab: 'upcoming' | 'completed' | null;
  /** The reader is coming back to a place they left, so what they left there wins. */
  isReturning: boolean;
  /** False when the link's own scroll to the card must win over the saved position. */
  restoresScroll: boolean;
}

/** The match a shared Schedule link names (`#match-<id>`), and whether that link still leads. */
export const useLinkedMatch = (matches: Match[] | undefined, nightKey: string): LinkedMatch => {
  const { hash, key: locationKey } = useLocation();
  const linkedMatchId = hash.startsWith('#match-') ? hash.slice('#match-'.length) : undefined;

  // Back, Forward or a reload onto an entry this visit made: the reader is
  // returning to a place they left, so their own scroll position wins. The
  // router gives an entry it never pushed the key 'default' (a link opened
  // from outside, or typed): that is a fresh arrival, and a link naming one
  // match is an explicit place to go, so its scroll to the card wins instead.
  const navigationType = useNavigationType();
  const isReturning = navigationType === 'POP' && locationKey !== 'default';

  const linkedMatch =
    linkedMatchId && !isReturning
      ? matches?.find((match) => match.id === linkedMatchId)
      : undefined;
  const linkedNight = linkedMatch ? getMatchDateKey(linkedMatch) : null;
  const tab = linkedMatch && isMatchCompleted(linkedMatch) ? 'completed' : 'upcoming';

  return {
    linkedMatchId,
    linkedNight,
    linkedTab: linkedNight === nightKey ? tab : null,
    isReturning,
    restoresScroll: isReturning || !linkedMatchId,
  };
};
