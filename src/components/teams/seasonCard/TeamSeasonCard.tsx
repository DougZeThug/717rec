import React from 'react';
import { Link } from 'react-router';

import OffscreenGraphic from '@/components/admin/weekly-content/export/OffscreenGraphic';
import { Button } from '@/components/ui/button';
import { SectionError } from '@/components/ui/SectionError';
import { Skeleton } from '@/components/ui/skeleton';
import { useSeasonCard } from '@/hooks/teams/useSeasonCard';
import { useEntryState } from '@/hooks/useEntryState';
import { cn } from '@/lib/utils';
import type { Team } from '@/types';
import { historySeasonHref } from '@/utils/historyLinks';
import type { SeasonCard, SeasonCardOption } from '@/utils/seasonCard/buildSeasonCard';
import { cardMessage, cardPath, matchNumber, recordParts } from '@/utils/seasonCard/cardText';
import { toTeamSlug } from '@/utils/teamSlug';

import SeasonCardGraphic from './SeasonCardGraphic';
import SeasonCardResults from './SeasonCardResults';
import { type ShareStatus, useSeasonCardShare } from './useSeasonCardShare';

const STATUS_TEXT: Record<ShareStatus, string> = {
  idle: '',
  working: 'Making the picture…',
  ready: 'The picture is ready. Press Share again.',
  saved: 'Picture saved. Look in your downloads.',
  'words-only': 'Shared without the picture: this browser could not make or send it.',
  copied: 'Text and link copied.',
  'no-picture': 'The picture could not be made. You can still copy the text and link.',
  'no-share': 'Sharing did not open. Copy the text and link instead.',
  'no-copy': 'The text could not be copied. Copy this link by hand:',
};

const LINK =
  'paper-mono inline-flex min-h-11 items-center text-xs underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current';

const asOf = () =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'America/New_York' }).format(
    new Date()
  );

interface PartProps {
  card: SeasonCard;
  option: SeasonCardOption;
}

/** The card itself: the season, the full record, then the words the team chose. */
const CardFace: React.FC<PartProps> = ({ card, option }) => {
  const number = matchNumber(card, option);
  const isTitle = option.treatment === 'title';
  return (
    <article
      aria-labelledby="season-card-title"
      className="border border-paper-ink bg-paper-cream p-4 text-paper-ink shadow-[6px_6px_0_var(--color-paper-navy)] sm:p-5"
    >
      <p className="paper-mono text-xs">
        {[card.seasonName, card.divisionName].filter(Boolean).join(' / ')}
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <h2
          id="season-card-title"
          className="paper-display min-w-0 text-[32px] [overflow-wrap:anywhere] sm:text-[40px]"
        >
          {card.teamName}
        </h2>
        {card.finish && (
          <span className="paper-mono -rotate-3 border-2 border-double border-paper-navy px-2 py-1.5 text-xs text-paper-navy">
            {card.finish}
          </span>
        )}
      </div>
      {card.nameToday && <p className="mt-2 text-sm">Now called {card.nameToday}.</p>}
      <dl className="paper-mono mt-4 flex flex-wrap gap-x-6 gap-y-1 border-b-2 border-paper-ink pb-3 text-sm">
        {recordParts(card).map(([label, value]) => (
          <div key={label} className="flex gap-2">
            <dt>{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className={cn('space-y-4 pt-4', isTitle && 'mt-4 bg-paper-navy p-4 text-paper-cream')}>
        <p className="paper-display text-balance text-[28px] [overflow-wrap:anywhere]">
          {option.headline}
        </p>
        <p className="text-base leading-snug [overflow-wrap:anywhere]">{option.text}</p>
        <SeasonCardResults card={card} option={option} />
        {number && <p className="paper-mono text-xs">{number}</p>}
      </div>
      <p className="mt-4 flex flex-wrap gap-x-6 border-t border-dashed border-paper-ink pt-1">
        {option.link && (
          <Link to={option.link.to} className={LINK}>
            {option.link.label}
          </Link>
        )}
        <Link to={historySeasonHref(card.seasonId)} className={LINK}>
          Season standings
        </Link>
      </p>
    </article>
  );
};

/** What the team does with the card. Each press is the reader's own; nothing is posted. */
const CardActions: React.FC<PartProps & { team: Team }> = ({ card, option, team }) => {
  const logoUrl = team.imageUrl || team.logoUrl || null;
  const url = `${window.location.origin}${cardPath(team.id, card, option)}`;
  const { nodeRef, drawing, isWorking, status, canShare, save, copy, share } = useSeasonCardShare({
    picture: { card, option, asOf: asOf() },
    message: cardMessage(card, option),
    url,
    fileName: `${toTeamSlug(card.teamName)}-${toTeamSlug(card.seasonName)}`,
    logoUrl,
  });
  const press = (action: () => Promise<void>) => () => {
    if (!isWorking) action().catch(() => undefined);
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {canShare && (
          <Button className="min-h-11" aria-disabled={isWorking} onClick={press(share)}>
            Share
          </Button>
        )}
        <Button
          className="min-h-11"
          variant={canShare ? 'outline' : 'default'}
          aria-disabled={isWorking}
          onClick={press(save)}
        >
          Save picture
        </Button>
        <Button
          className="min-h-11"
          variant="outline"
          aria-disabled={isWorking}
          onClick={press(copy)}
        >
          Copy text and link
        </Button>
      </div>
      <p role="status" className="min-h-5 text-sm font-medium">
        {STATUS_TEXT[status]}
      </p>
      {status === 'no-copy' && <p className="select-all text-sm [overflow-wrap:anywhere]">{url}</p>}
      <p className="text-sm text-muted-foreground">
        Nothing is posted for you. If a result is corrected later, the link shows the new one. A
        picture you already saved does not change.
      </p>
      {drawing && (
        <OffscreenGraphic innerRef={nodeRef}>
          <SeasonCardGraphic {...drawing} />
        </OffscreenGraphic>
      )}
    </div>
  );
};

const LoadedCard: React.FC<{ card: SeasonCard; team: Team; linkedMoment: string | null }> = ({
  card,
  team,
  linkedMoment,
}) => {
  const [chosen, setChosen] = useEntryState(
    `season-card:${team.id}:${card.seasonId}`,
    linkedMoment
  );
  const found = card.options.find((option) => option.key === chosen);
  // A corrected score or a recap taken back removes a moment. Say so, and show
  // the plain record: never the old words, and never other words in their place.
  const record = card.options.find((option) => option.key === 'record') ?? card.options[0];
  const option = found ?? (chosen ? record : card.options[0]);
  return (
    <div className="space-y-3">
      {chosen && !found && (
        <p role="status" className="text-sm font-medium">
          The moment in this link is no longer on record. A result or a recap changed. This is the
          full record.
        </p>
      )}
      <CardFace card={card} option={option} />
      {card.options.length > 1 && (
        <label className="block pt-1 text-sm font-medium">
          What the card says
          <select
            className="mt-1 block min-h-11 w-full border border-input bg-background px-3 text-base text-foreground"
            value={option.key}
            onChange={(event) => setChosen(event.target.value)}
          >
            {card.options.map(({ key, label }) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      <CardActions card={card} option={option} team={team} />
    </div>
  );
};

interface TeamSeasonCardProps {
  team: Team;
  /** A season id, or 'last' for the newest finished season. */
  season: string;
  /** The moment a shared link names, or null. */
  linkedMoment: string | null;
}

/**
 * One finished season of a team, in the words the team picks from what its own
 * results prove. It stands under the team name, before the career numbers.
 */
const TeamSeasonCard: React.FC<TeamSeasonCardProps> = ({ team, season, linkedMoment }) => {
  const { result, error, refetch } = useSeasonCard(team.id, season);
  if (error) {
    return (
      <SectionError
        title="Season card"
        error={error}
        onRetry={() => {
          refetch().catch(() => undefined);
        }}
      />
    );
  }
  if (!result) return <Skeleton className="h-96 w-full" />;
  if (result.kind === 'card') {
    return <LoadedCard card={result.card} team={team} linkedMoment={linkedMoment} />;
  }
  return (
    <p className="border border-border p-3 text-sm">
      {result.kind === 'open'
        ? `${result.seasonName} is still being played. Its season card comes after the playoffs.`
        : 'There is no finished season to make a card from yet.'}
    </p>
  );
};

export default TeamSeasonCard;
