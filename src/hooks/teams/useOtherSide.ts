import { useQueries } from '@tanstack/react-query';

import { fetchSeasonCardSource } from '@/services/seasonCard/fetchSeasonCardSource';
import type { SeasonCard, SeasonCardOption } from '@/utils/seasonCard/buildSeasonCard';
import { buildSeasonCard } from '@/utils/seasonCard/buildSeasonCard';
import { findOtherSide, matchesToAsk, type OtherSide } from '@/utils/seasonCard/otherSide';

import { seasonCardKey } from './seasonCardCache';
import { CARD_REFRESH_MS, useCardTeams } from './useSeasonCard';

/**
 * The links from this story to the other team's story of the same match. It reads the card
 * of that team (two at the most) with the same key as the card's own page, and only for a
 * story that can have another side. A card that was read for this asks for no other card.
 * While a card loads, when it cannot be read, or when a team is not listed, there is no
 * link and no message.
 */
export const useOtherSide = (
  teamId: string,
  card: SeasonCard,
  option: SeasonCardOption
): OtherSide[] => {
  const teams = useCardTeams();
  const isListed = (id: string) => teams.data?.find((team) => team.id === id)?.isListed === true;
  const asked = isListed(teamId)
    ? matchesToAsk(card, option).filter((match) => isListed(match.opponentId))
    : [];
  const sources = useQueries({
    queries: asked.map(({ opponentId }) => ({
      queryKey: seasonCardKey(opponentId, card.seasonId),
      queryFn: () => fetchSeasonCardSource(opponentId, card.seasonId),
      refetchInterval: CARD_REFRESH_MS,
    })),
  });
  return asked.flatMap((match, index) => {
    const { data, isError } = sources[index];
    if (!data || isError || !teams.data) return [];
    const other = buildSeasonCard(data, match.opponentId, teams.data);
    return findOtherSide(option, { teamId, seasonId: card.seasonId }, match, other) ?? [];
  });
};
