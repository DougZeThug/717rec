import React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import OffscreenGraphic from '@/components/admin/weekly-content/export/OffscreenGraphic';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { Button } from '@/components/ui/button';
import { SectionError } from '@/components/ui/SectionError';
import { Skeleton } from '@/components/ui/skeleton';
import { useOtherSide } from '@/hooks/teams/useOtherSide';
import { useSeasonCard } from '@/hooks/teams/useSeasonCard';
import { cn } from '@/lib/utils';
import type { Team } from '@/types';
import { historySeasonHref } from '@/utils/historyLinks';
import type { SeasonCard } from '@/utils/seasonCard/buildSeasonCard';
import { cardParams, cardPath, readLinkedMoment, readMoment } from '@/utils/seasonCard/momentLink';
import type { OtherSide } from '@/utils/seasonCard/otherSide';
import { cardMessage, type CardPresentation, presentCard } from '@/utils/seasonCard/presentCard';
import { toTeamSlug } from '@/utils/teamSlug';

import HeadlineText from './HeadlineText';
import ScoreText from './ScoreText';
import SeasonCardGraphic from './SeasonCardGraphic';
import SeasonCardResults from './SeasonCardResults';
import { type ShareStatus, useSeasonCardShare } from './useSeasonCardShare';

const STATUS_TEXT: Record<ShareStatus, string> = {
  idle: '',
  working: 'Making the picture…',
  ready: 'The picture is ready. Press Share again.',
  // The browser tells a page that a download began, never that it was kept.
  saved: 'Picture made. The download started: look in your downloads.',
  'words-only': 'Sent as text and a link. This browser could not make or send the picture.',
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

/** The other team's story of the same match: one flat block, one link in each row. */
const OtherSideLinks: React.FC<{ links: readonly OtherSide[] }> = ({ links }) => (
  <div className="mt-4 divide-y divide-paper-cream/40 bg-paper-ink text-paper-cream">
    {links.map(({ night, label, cue, to }) => (
      <Link
        key={to}
        to={to}
        className="group block space-y-2 p-[min(1rem,5vw)] focus-visible:outline-2 focus-visible:-outline-offset-6 focus-visible:outline-current"
      >
        <p className="paper-mono text-xs">
          {night && (
            <>
              {night} <span aria-hidden="true">/</span>{' '}
            </>
          )}
          The other side
        </p>
        <p className="paper-display text-balance text-[min(1.75rem,8vw)] [overflow-wrap:anywhere] sm:text-[2rem]">
          {label}
        </p>
        <p className="text-sm underline underline-offset-4 group-hover:decoration-2">{cue}</p>
      </Link>
    ))}
  </div>
);

/** The card itself: whose season, the story, its results, then the full record. */
const CardFace: React.FC<{
  card: SeasonCard;
  shown: CardPresentation;
  logoUrl: string | null;
  /** The other team's story of the same match. */
  otherSide: readonly OtherSide[];
}> = ({ card, shown, logoUrl, otherSide }) => (
  <article
    aria-labelledby="season-card-title"
    className="border border-paper-ink bg-paper-cream p-4 text-paper-ink shadow-[6px_6px_0_var(--color-paper-navy)] sm:p-6"
  >
    {/* With very large text the name goes under the art, and keeps whole words. */}
    <div className="flex flex-wrap items-center gap-4">
      <div className="size-20 shrink-0 border border-paper-ink sm:size-28">
        <TeamLogo imageUrl={logoUrl} teamName={shown.teamName} size="fill" decorative />
      </div>
      <div className="min-w-[min(100%,9rem)] flex-1">
        <p className="paper-mono text-xs">{shown.seasonLine}</p>
        <h1
          id="season-card-title"
          className="paper-display mt-1 text-[30px] [overflow-wrap:anywhere] sm:text-[40px]"
        >
          {shown.teamName}
        </h1>
        {shown.finish && (
          <p className="paper-mono mt-2 inline-block border-2 border-double border-paper-navy px-2 py-1 text-xs text-paper-navy">
            {shown.finish}
          </p>
        )}
      </div>
    </div>
    {shown.nameToday && <p className="mt-2 text-sm">Now called {shown.nameToday}.</p>}
    <div
      className={cn(
        'mt-4 space-y-4',
        shown.isTitle
          ? 'bg-paper-navy p-4 text-paper-cream sm:p-5'
          : 'border-t-2 border-paper-ink pt-4'
      )}
    >
      <p className="paper-display text-balance text-[32px] [overflow-wrap:anywhere] sm:text-[44px]">
        <HeadlineText>{shown.headline}</HeadlineText>
      </p>
      <p className="text-base leading-snug [overflow-wrap:anywhere]">
        <ScoreText>{shown.text}</ScoreText>
      </p>
      {shown.notice && (
        <p className="border-l-4 border-paper-orange pl-3 text-base leading-snug">{shown.notice}</p>
      )}
      <SeasonCardResults shown={shown} />
    </div>
    <dl className="paper-mono mt-4 flex flex-wrap gap-x-6 gap-y-1 border-t-2 border-paper-ink pt-3 text-sm">
      {shown.record.map(([label, value]) => (
        <div key={label} className="flex gap-2">
          <dt>{label}</dt>
          <dd className="font-bold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
    {otherSide.length > 0 && <OtherSideLinks links={otherSide} />}
    <p
      className={cn(
        'mt-2 flex flex-wrap gap-x-6',
        otherSide.length === 0 && 'border-t border-dashed border-paper-ink pt-1'
      )}
    >
      {shown.link && (
        <Link to={shown.link.to} className={LINK}>
          {shown.link.label}
        </Link>
      )}
      <Link to={historySeasonHref(card.seasonId)} className={LINK}>
        Season standings
      </Link>
    </p>
  </article>
);

/** What the team does with the card. Each press is the reader's own; nothing is posted. */
const CardActions: React.FC<{
  shown: CardPresentation;
  url: string;
  fileName: string;
  logoUrl: string | null;
}> = ({ shown, url, fileName, logoUrl }) => {
  const { nodeRef, drawing, isWorking, status, canShare, save, copy, share } = useSeasonCardShare({
    picture: { shown, asOf: asOf() },
    message: cardMessage(shown),
    url,
    fileName,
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

/**
 * One composition: the story first, then what the reader can do with it. The
 * address holds the choice, so a reload and a shared link show the same card.
 * It changes only when the reader picks, and takes the place of the entry they
 * are on: Back still leads to the page they came from.
 */
const LoadedCard: React.FC<{ card: SeasonCard; team: Team }> = ({ card, team }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { option, change } = readMoment(card, readLinkedMoment(searchParams));
  const shown = presentCard(card, option);
  const otherSide = useOtherSide(team.id, card, option);
  const logoUrl = team.imageUrl || team.logoUrl || null;
  const choose = (key: string) => {
    const next = card.options.find((entry) => entry.key === key);
    if (!next) return;
    const search = new URLSearchParams(searchParams);
    for (const [name, value] of Object.entries(cardParams(card, next))) {
      if (value === null) search.delete(name);
      else search.set(name, value);
    }
    // The section bar writes the section past the router, so read it there.
    void navigate(
      { search: `?${search}`, hash: window.location.hash },
      { replace: true, preventScrollReset: true }
    );
  };
  return (
    <div className="space-y-4">
      {change && (
        <p role="status" className="border-l-4 border-paper-orange pl-3 text-sm font-medium">
          {change}
        </p>
      )}
      <div className="space-y-5 @5xl:grid @5xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @5xl:items-start @5xl:gap-x-10 @5xl:space-y-0">
        <CardFace card={card} shown={shown} logoUrl={logoUrl} otherSide={otherSide} />
        <div className="space-y-4">
          {card.options.length > 1 && (
            <label className="block text-sm font-medium">
              What the card says
              <select
                className="mt-1 block min-h-11 w-full border border-input bg-background px-3 text-base text-foreground"
                value={option.key}
                onChange={(event) => choose(event.target.value)}
              >
                {card.options.map(({ key, label }) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <CardActions
            shown={shown}
            url={`${window.location.origin}${cardPath(team.id, card, option)}`}
            fileName={`${toTeamSlug(card.teamName)}-${toTeamSlug(card.seasonName)}`}
            logoUrl={logoUrl}
          />
        </div>
      </div>
    </div>
  );
};

interface TeamSeasonCardProps {
  team: Team;
  /** A season id, or 'last' for the newest finished season. */
  season: string;
  /** The page's own team header, for when there is no card to lead with. */
  header: React.ReactNode;
  /** The page's next match and figures. `isUnderCard`: a record stands above them. */
  figures: (isUnderCard: boolean) => React.ReactNode;
}

/**
 * The top of a team page that was opened for one season's card. The card is the
 * header: the team's art and name stand on it once. While it loads, its place
 * is held empty, so no second header shows first and then jumps away. Without a
 * card (a season still being played, or a failed read) the normal top of the
 * page stands, with the reason under the name.
 */
const TeamSeasonCard: React.FC<TeamSeasonCardProps> = ({ team, season, header, figures }) => {
  const { result, error, refetch } = useSeasonCard(team.id, season);
  if (result?.kind === 'card') {
    return (
      <div className="space-y-5">
        <LoadedCard card={result.card} team={team} />
        {figures(true)}
      </div>
    );
  }
  if (!result && !error) return <Skeleton className="h-[36rem] w-full" />;
  return (
    <div className="space-y-4 @5xl:grid @5xl:grid-cols-2 @5xl:items-start @5xl:gap-x-8 @5xl:space-y-0">
      <div className="min-w-0 space-y-4">
        {header}
        {result ? (
          <p className="border border-border p-3 text-sm">
            {result.kind === 'open'
              ? `${result.seasonName} is still being played. Its season card comes after the playoffs.`
              : 'There is no finished season to make a card from yet.'}
          </p>
        ) : (
          <SectionError
            title="Season card"
            error={error}
            onRetry={() => {
              refetch().catch(() => undefined);
            }}
          />
        )}
      </div>
      {figures(false)}
    </div>
  );
};

export default TeamSeasonCard;
