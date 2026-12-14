import { m } from 'framer-motion';
import { ChevronRight, Users } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import BlindDrawSignupForm from '@/components/home/BlindDrawSignupForm';
import { Card, CardContent } from '@/components/ui/card';
import { PaperStamp } from '@/components/ui/PaperStamp';
import { useBlindDrawSignupCount } from '@/hooks/useBlindDrawSignups';
import { type StartCountdown, useStartCountdown } from '@/hooks/useStartCountdown';
import { cn } from '@/lib/utils';
import { HeroCard } from '@/types/heroCard';
import { formatDateline, formatSpokenDay } from '@/utils/dateline';

import EventCountdown from './EventCountdown';
import EventDetails from './EventDetails';
import PastWinnersDisplay from './PastWinnersDisplay';

interface EventHeroCardProps {
  card: HeroCard;
}

interface Winner {
  place: number;
  names: string;
}

interface WeekWinners {
  week: number;
  winners: Winner[];
}

const getEventDateEST = (isoString: string): string | null => {
  if (!isoString) return null;
  const date = new Date(isoString);
  return date.toLocaleDateString('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
};

interface EventMetadata {
  isActiveEvent: boolean;
  checkInTimeStr: string;
  startTimeStr: string;
  buyIn: string;
  payouts: string;
  pastWinners: WeekWinners[];
}

const parseEventMetadata = (card: HeroCard): EventMetadata => {
  const metadata = card.metadata || {};
  return {
    isActiveEvent: (metadata.is_active_event as boolean) ?? false,
    checkInTimeStr: metadata.check_in_time as string,
    startTimeStr: metadata.start_time as string,
    buyIn: (metadata.buy_in as string) || '$10',
    payouts: (metadata.payouts as string) || 'Top 3',
    pastWinners: (metadata.past_winners as WeekWinners[]) || [],
  };
};

interface EventSubtitleBadgeProps {
  subtitle: string | null;
  isActiveEvent: boolean;
  checkInTimeStr: string;
  startTimeStr: string;
}

/**
 * The printed day of the subtitle badge and its spoken form.
 *
 * Quiet paper prints an active night as one mono dateline ("THU 12.10.26").
 * It is the day of the check-in time (or the start time), so it replaces the
 * subtitle (which repeats the date) whenever either time can be read. The
 * times themselves sit in the Check-in and Start cells below, so the dateline
 * does not repeat them.
 */
const getSubtitleDay = ({
  isActiveEvent,
  checkInTimeStr,
  startTimeStr,
}: EventSubtitleBadgeProps): { printed: string; spoken: string } => {
  const nightDate = checkInTimeStr || startTimeStr;
  if (!isActiveEvent || !nightDate) return { printed: '', spoken: '' };
  return {
    printed: formatDateline({ date: nightDate }) ?? '',
    spoken: formatSpokenDay(nightDate) ?? '',
  };
};

const EventSubtitleBadge: React.FC<EventSubtitleBadgeProps> = (props) => {
  const { subtitle, isActiveEvent } = props;
  if (!isActiveEvent && !subtitle) return null;
  const { printed: printedDay, spoken: spokenDay } = getSubtitleDay(props);

  return (
    // Quiet paper: a mono date line, no pill.
    <div className="inline-flex items-center gap-2 paper-mono">
      {/* Stamped date: one of the few stamps in the paper look. Cream ink on
          the orange card with no box: at this size a cream box read as a blank
          white square. */}
      <PaperStamp icon="schedule" rotate={-3} size={16} className="text-paper-cream" />
      <span className="text-sm">
        {printedDay ? (
          // Screen readers hear the full date, not the printed short form.
          <>
            <span aria-hidden="true">{printedDay}</span>
            <span className="sr-only">{spokenDay}</span>
          </>
        ) : (
          subtitle
        )}
      </span>
    </div>
  );
};

interface BlindDrawSignupSectionProps {
  eventDate: string;
  signupCount: number | undefined;
}

const BlindDrawSignupSection: React.FC<BlindDrawSignupSectionProps> = ({
  eventDate,
  signupCount,
}) => (
  <div className="w-full mt-3 space-y-2">
    {signupCount !== undefined && signupCount > 0 && (
      <div className="flex items-center gap-2 w-fit paper-mono py-1.5">
        <Users className="size-4" aria-hidden />
        <span className="text-sm tabular-nums">{signupCount} signed up</span>
      </div>
    )}
    <BlindDrawSignupForm eventDate={eventDate} />
  </div>
);

const SITE_HOSTS = new Set(['717rec.app', 'www.717rec.app']);

// A full link to this site (https://717rec.app/live) becomes an in-app path
// (/live), so the page opens in the same tab without a full reload.
const toInternalPath = (url: string): string | null => {
  // '//host/path' is a link to another site, so only a single '/' is in-app.
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  try {
    const parsed = new URL(url);
    const isSameSite =
      SITE_HOSTS.has(parsed.hostname) ||
      (typeof window !== 'undefined' && parsed.origin === window.location.origin);
    return isSameSite ? `${parsed.pathname}${parsed.search}${parsed.hash}` : null;
  } catch {
    return null;
  }
};

interface EventCtaButtonProps {
  label: string;
  url: string;
}

const EventCtaButton: React.FC<EventCtaButtonProps> = ({ label, url }) => {
  const className = cn(
    'group inline-flex items-center gap-2 w-full',
    'px-4 py-2.5 min-h-11 text-sm',
    'transition-colors duration-200',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-transparent',
    // Quiet paper: a square cream bar with ink text.
    'paper-mono justify-between bg-paper-cream text-paper-ink hover:bg-white'
  );
  const content = (
    <>
      <span>{label}</span>
      <ChevronRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
    </>
  );

  const internalPath = toInternalPath(url);
  if (internalPath) {
    return (
      <Link to={internalPath} className={className}>
        {content}
      </Link>
    );
  }

  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={className}>
      {content}
    </a>
  );
};

interface EventColumnProps {
  card: HeroCard;
  meta: EventMetadata;
  startCountdown: StartCountdown;
  showCountdown: boolean;
}

// Left Column - Header, Date, Countdown (desktop)
const EventLeftColumn: React.FC<EventColumnProps> = ({
  card,
  meta: { isActiveEvent, checkInTimeStr, startTimeStr },
  startCountdown,
  showCountdown,
}) => (
  <div className="flex flex-col space-y-3 md:w-1/3 md:shrink-0 items-start text-left">
    {/* Quiet paper: the event name as big condensed poster type. */}
    <h2 className="paper-display text-balance text-[52px] md:text-[64px] lg:text-[76px]">
      {card.title}
    </h2>

    <EventSubtitleBadge
      subtitle={card.subtitle}
      isActiveEvent={isActiveEvent}
      checkInTimeStr={checkInTimeStr}
      startTimeStr={startTimeStr}
    />

    {showCountdown && (
      <EventCountdown
        text={startCountdown.text}
        percent={startCountdown.percent}
        className="hidden md:block w-full mt-2"
      />
    )}
  </div>
);

interface EventRightColumnProps extends EventColumnProps {
  eventDate: string | null;
  signupCount: number | undefined;
}

// Right Column - Details, Winners, Signup
const EventRightColumn: React.FC<EventRightColumnProps> = ({
  card,
  meta: { isActiveEvent, checkInTimeStr, startTimeStr, buyIn, payouts, pastWinners },
  startCountdown,
  showCountdown,
  eventDate,
  signupCount,
}) => (
  <div className="flex-1 flex flex-col space-y-3 mt-4 md:mt-0 items-stretch">
    {isActiveEvent && (
      <EventDetails
        checkInTimeStr={checkInTimeStr}
        startTimeStr={startTimeStr}
        buyIn={buyIn}
        payouts={payouts}
      />
    )}

    <PastWinnersDisplay pastWinners={pastWinners} />

    {card.body && <p className="text-sm font-inter text-left">{card.body}</p>}

    {showCountdown && (
      <EventCountdown
        text={startCountdown.text}
        percent={startCountdown.percent}
        className="md:hidden w-full mt-2"
      />
    )}

    {/* Online sign-up closes at the start time. The card's own button (for
        example "View Live Blind Draw") is then the one main action. */}
    {isActiveEvent && card.slug === 'blind-draw' && eventDate && !startCountdown.started && (
      <BlindDrawSignupSection eventDate={eventDate} signupCount={signupCount} />
    )}

    {card.cta_label?.trim() && card.cta_url?.trim() && (
      <EventCtaButton label={card.cta_label.trim()} url={card.cta_url.trim()} />
    )}
  </div>
);

const EventCardContent: React.FC<EventRightColumnProps> = ({
  card,
  meta,
  startCountdown,
  showCountdown,
  eventDate,
  signupCount,
}) => (
  <CardContent className="relative z-10 p-4 md:p-6">
    <div className="flex flex-col md:flex-row md:gap-8 text-paper-cream">
      <EventLeftColumn
        card={card}
        meta={meta}
        startCountdown={startCountdown}
        showCountdown={showCountdown}
      />
      <EventRightColumn
        card={card}
        meta={meta}
        startCountdown={startCountdown}
        showCountdown={showCountdown}
        eventDate={eventDate}
        signupCount={signupCount}
      />
    </div>
  </CardContent>
);

const EventHeroCard: React.FC<EventHeroCardProps> = ({ card }) => {
  const eventMeta = parseEventMetadata(card);
  const { isActiveEvent, startTimeStr } = eventMeta;

  const eventDate = startTimeStr ? getEventDateEST(startTimeStr) : null;
  const { data: signupCount } = useBlindDrawSignupCount(eventDate ?? undefined);
  const startCountdown = useStartCountdown(startTimeStr);

  const showCountdown = isActiveEvent && Boolean(startTimeStr);

  return (
    // tabIndex -1: whileTap makes framer-motion add tabindex=0, which is a Tab stop
    // with nothing to do. The real links and buttons inside keep their own.
    <m.div
      tabIndex={-1}
      // The quiet paper card is a flat print block: it does not lift on hover.
      transition={{ duration: 0.2 }}
      // Phone: edge to edge (undo the container's px-4 and PageLayout's px-1/sm:px-3).
      className="-mx-5 sm:-mx-7 md:mx-0"
    >
      <Card
        className={cn(
          'relative',
          // Quiet paper: square logo-orange block with soft ink and 1px rules.
          // Orange-800 keeps cream text at 7:1 (Doug picked orange in PR 1817).
          'paper-ink overflow-hidden rounded-none shadow-none',
          'border-y md:border border-paper-ink dark:border-paper-cream',
          'bg-orange-800 bg-none text-paper-cream'
        )}
      >
        <EventCardContent
          card={card}
          meta={eventMeta}
          startCountdown={startCountdown}
          showCountdown={showCountdown}
          eventDate={eventDate}
          signupCount={signupCount}
        />
      </Card>
    </m.div>
  );
};

export default React.memo(EventHeroCard);
