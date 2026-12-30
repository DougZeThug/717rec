import React from 'react';
import { Link } from 'react-router';

import { useSeasonCard } from '@/hooks/teams/useSeasonCard';
import { cardSearch, readMoment } from '@/utils/seasonCard/momentLink';
import { headlineAlone } from '@/utils/seasonCard/presentCard';

import HeadlineText from './HeadlineText';

interface LastSeasonStoryProps {
  teamId: string;
  /** The season the figures under this line are from. */
  seasonId: string;
  /** Where the card opens. Another path than this page's, so Back works as from any page. */
  cardPath: string;
  /** Holds the place while the season is read, so the figures under it stay still. */
  placeholder: React.ReactElement;
}

/**
 * The headline of a team's last season on its normal page: the story that its season
 * card opens with, in words that need no results beside them, and the way in to that card. A season with only a
 * plain record has no story, and the figures under this line say the record: then
 * only the way in is left. Draws nothing when the season could not be read, or
 * when the card is about another season than the figures.
 */
const LastSeasonStory: React.FC<LastSeasonStoryProps> = ({
  teamId,
  seasonId,
  cardPath,
  placeholder,
}) => {
  const { result, error, isPaused } = useSeasonCard(teamId, 'last');
  if (!result && !error && !isPaused) return placeholder;
  if (result?.kind !== 'card' || result.card.seasonId !== seasonId) return null;

  const { card } = result;
  const { option } = readMoment(card, null);
  const hasStory = option.key !== 'record';
  return (
    <Link
      to={`${cardPath}${cardSearch(card, option)}`}
      className="block py-1.5 text-foreground no-underline hover:underline focus-visible:outline-2 focus-visible:outline-current"
    >
      {hasStory && (
        <span className="paper-display block text-balance text-[26px] [overflow-wrap:anywhere] sm:text-[32px]">
          <HeadlineText>{headlineAlone(option)}</HeadlineText>
        </span>
      )}{' '}
      <span className="paper-mono flex min-h-8 items-center gap-2 text-xs">
        <span>See the season card</span>
        <span aria-hidden="true">→</span>
      </span>
    </Link>
  );
};

export default LastSeasonStory;
