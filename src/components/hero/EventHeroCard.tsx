import { m } from 'framer-motion';
import { Calendar, ChevronRight, Shuffle, Users } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import BlindDrawSignupForm from '@/components/home/BlindDrawSignupForm';
import { Card, CardContent } from '@/components/ui/card';
import { PaperStamp } from '@/components/ui/PaperStamp';
import { useBlindDrawSignupCount } from '@/hooks/useBlindDrawSignups';
import { useSeasonalTheme } from '@/hooks/useSeasonalTheme';
import { type StartCountdown, useStartCountdown } from '@/hooks/useStartCountdown';
import { cn } from '@/lib/utils';
import { HeroCard } from '@/types/heroCard';
import { formatDateline, formatDatelineDay, formatSpokenDay } from '@/utils/dateline';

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

const formatDate = (isoString: string, fallback: string) => {
  if (!isoString) return fallback;
  return formatDatelineDay(isoString) ?? fallback;
};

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

const EventBackdrop: React.FC<{ shouldApplyWinter: boolean }> = ({ shouldApplyWinter }) => (
  <>
    {/* Static background elements */}
    <div className="absolute inset-0 opacity-20">
      <div className="absolute top-4 right-8">
        <Shuffle
          className={cn('size-24', shouldApplyWinter ? 'text-cyan-300/30' : 'text-white/30')}
        />
      </div>
      <div className="absolute bottom-4 left-8">
        <Shuffle
          className={cn(
            'size-16 rotate-45',
            shouldApplyWinter ? 'text-cyan-300/20' : 'text-white/20'
          )}
        />
      </div>
    </div>

    {shouldApplyWinter && (
      <div className="absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-white/5 pointer-events-none" />
    )}
  </>
);

interface EventSubtitleBadgeProps {
  subtitle: string | null;
  isActiveEvent: boolean;
  checkInTimeStr: string;
  startTimeStr: string;
  shouldApplyWinter: boolean;
}

/**
 * The printed day of the subtitle badge and its spoken form.
 *
 * Quiet paper prints an active night as one mono dateline ("THU 12.10.26").
 * It is the day of the check-in time (or the start time), so it replaces the
 * subtitle (which repeats the date) whenever either time can be read. The
 * times themselves sit in the Check-in and Start cells below, so the dateline
 * does not repeat them. With no dateline and no subtitle, an active night
 * prints its check-in day.
 */
const getSubtitleDay = ({
  subtitle,
  isActiveEvent,
  checkInTimeStr,
  startTimeStr,
  shouldApplyWinter,
}: EventSubtitleBadgeProps): { printed: string; spoken: string } => {
  if (!isActiveEvent) return { printed: '', spoken: '' };
  const nightDate = checkInTimeStr || startTimeStr;
  if (!shouldApplyWinter && nightDate) {
    return {
      printed: formatDateline({ date: nightDate }) ?? '',
      spoken: formatSpokenDay(nightDate) ?? '',
    };
  }
  if (subtitle || !checkInTimeStr) return { printed: '', spoken: '' };
  return {
    printed: formatDate(checkInTimeStr, ''),
    spoken: formatSpokenDay(checkInTimeStr) ?? '',
  };
};

const EventSubtitleBadge: React.FC<EventSubtitleBadgeProps> = (props) => {
  const { subtitle, isActiveEvent, shouldApplyWinter } = props;
  if (!isActiveEvent && !subtitle) return null;
  const { printed: printedDay, spoken: spokenDay } = getSubtitleDay(props);

  return (
    <div
      className={cn(
        'inline-flex items-center gap-2',
        shouldApplyWinter
          ? 'backdrop-blur-xs rounded-full px-3 py-1 bg-cyan-500/20'
          : // Quiet paper: a mono date line, no pill.
            'paper-mono'
      )}
    >
      {shouldApplyWinter ? (
        <Calendar className="size-4" aria-hidden />
      ) : (
        // Stamped date: one of the few stamps in the paper look. Cream ink on
        // the orange card with no box: at this size a cream box read as a blank
        // white square.
        <PaperStamp icon="schedule" rotate={-3} size={16} className="text-paper-cream" />
      )}
      <span className={cn('text-sm', shouldApplyWinter && 'font-inter font-semibold')}>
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
  shouldApplyWinter: boolean;
}

const BlindDrawSignupSection: React.FC<BlindDrawSignupSectionProps> = ({
  eventDate,
  signupCount,
  shouldApplyWinter,
}) => (
  <div className="w-full mt-3 space-y-2">
    {signupCount !== undefined && signupCount > 0 && (
      <div
        className={cn(
          'flex items-center gap-2 w-fit',
          shouldApplyWinter
            ? 'justify-center backdrop-blur-xs rounded-full px-3 py-1.5 mx-auto bg-cyan-500/20'
            : 'paper-mono py-1.5'
        )}
      >
        <Users className={cn('size-4', shouldApplyWinter && 'text-cyan-300')} aria-hidden />
        <span
          className={cn('text-sm tabular-nums', shouldApplyWinter && 'font-inter font-semibold')}
        >
          {signupCount} signed up
        </span>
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
  shouldApplyWinter: boolean;
}

const EventCtaButton: React.FC<EventCtaButtonProps> = ({ label, url, shouldApplyWinter }) => {
  const className = cn(
    'group inline-flex items-center gap-2 w-full',
    'px-4 py-2.5 min-h-11 text-sm',
    'transition-colors duration-200',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-transparent',
    shouldApplyWinter
      ? 'justify-center max-w-sm md:max-w-none mx-auto rounded-lg font-inter font-semibold shadow-md bg-cyan-50 text-cyan-900 hover:bg-white'
      : // Quiet paper: a square cream bar with ink text.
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
  shouldApplyWinter: boolean;
}

// Left Column - Header, Date, Countdown (desktop)
const EventLeftColumn: React.FC<EventColumnProps> = ({
  card,
  meta: { isActiveEvent, checkInTimeStr, startTimeStr },
  startCountdown,
  showCountdown,
  shouldApplyWinter,
}) => (
  <div
    className={cn(
      'flex flex-col space-y-3 md:w-1/3 md:shrink-0',
      shouldApplyWinter ? 'items-center text-center' : 'items-start text-left'
    )}
  >
    {shouldApplyWinter ? (
      <div className="flex items-center gap-2">
        <m.div
          initial={{ rotate: -10, opacity: 0 }}
          animate={{ rotate: 0, opacity: 1 }}
          transition={{ duration: 0.4 }}
        >
          <Shuffle className="size-6 md:size-8" />
        </m.div>
        <h2 className="text-xl md:text-2xl font-bebas uppercase tracking-wide">{card.title}</h2>
        <m.div
          initial={{ rotate: 10, opacity: 0 }}
          animate={{ rotate: 0, opacity: 1 }}
          transition={{ duration: 0.4 }}
        >
          <Shuffle className="size-6 md:size-8" />
        </m.div>
      </div>
    ) : (
      // Quiet paper: the event name as big condensed poster type.
      <h2 className="paper-display text-balance text-[52px] md:text-[64px] lg:text-[76px]">
        {card.title}
      </h2>
    )}

    <EventSubtitleBadge
      subtitle={card.subtitle}
      isActiveEvent={isActiveEvent}
      checkInTimeStr={checkInTimeStr}
      startTimeStr={startTimeStr}
      shouldApplyWinter={shouldApplyWinter}
    />

    {showCountdown && (
      <EventCountdown
        text={startCountdown.text}
        percent={startCountdown.percent}
        shouldApplyWinter={shouldApplyWinter}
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
  shouldApplyWinter,
  eventDate,
  signupCount,
}) => (
  <div
    className={cn(
      'flex-1 flex flex-col space-y-3 mt-4 md:mt-0',
      shouldApplyWinter ? 'items-center md:items-stretch' : 'items-stretch'
    )}
  >
    {isActiveEvent && (
      <EventDetails
        checkInTimeStr={checkInTimeStr}
        startTimeStr={startTimeStr}
        buyIn={buyIn}
        payouts={payouts}
        shouldApplyWinter={shouldApplyWinter}
      />
    )}

    <PastWinnersDisplay pastWinners={pastWinners} shouldApplyWinter={shouldApplyWinter} />

    {card.body && (
      <p
        className={cn(
          'text-sm font-inter',
          shouldApplyWinter ? 'text-center md:text-left text-cyan-200/80' : 'text-left'
        )}
      >
        {card.body}
      </p>
    )}

    {showCountdown && (
      <EventCountdown
        text={startCountdown.text}
        percent={startCountdown.percent}
        shouldApplyWinter={shouldApplyWinter}
        className={cn('md:hidden w-full mt-2', shouldApplyWinter && 'max-w-sm')}
      />
    )}

    {/* Online sign-up closes at the start time. The card's own button (for
        example "View Live Blind Draw") is then the one main action. */}
    {isActiveEvent && card.slug === 'blind-draw' && eventDate && !startCountdown.started && (
      <BlindDrawSignupSection
        eventDate={eventDate}
        signupCount={signupCount}
        shouldApplyWinter={shouldApplyWinter}
      />
    )}

    {card.cta_label?.trim() && card.cta_url?.trim() && (
      <EventCtaButton
        label={card.cta_label.trim()}
        url={card.cta_url.trim()}
        shouldApplyWinter={shouldApplyWinter}
      />
    )}
  </div>
);

const EventCardContent: React.FC<EventRightColumnProps> = ({
  card,
  meta,
  startCountdown,
  showCountdown,
  shouldApplyWinter,
  eventDate,
  signupCount,
}) => (
  <CardContent className="relative z-10 p-4 md:p-6">
    <div
      className={cn(
        'flex flex-col md:flex-row md:gap-8',
        shouldApplyWinter ? 'text-cyan-50' : 'text-paper-cream'
      )}
    >
      <EventLeftColumn
        card={card}
        meta={meta}
        startCountdown={startCountdown}
        showCountdown={showCountdown}
        shouldApplyWinter={shouldApplyWinter}
      />
      <EventRightColumn
        card={card}
        meta={meta}
        startCountdown={startCountdown}
        showCountdown={showCountdown}
        shouldApplyWinter={shouldApplyWinter}
        eventDate={eventDate}
        signupCount={signupCount}
      />
    </div>
  </CardContent>
);

const EventHeroCard: React.FC<EventHeroCardProps> = ({ card }) => {
  const { shouldApplyWinter } = useSeasonalTheme();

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
      whileHover={shouldApplyWinter ? { scale: 1.01, y: -2 } : undefined}
      whileTap={shouldApplyWinter ? { scale: 0.99 } : undefined}
      transition={{ duration: 0.2 }}
      // Phone: edge to edge (undo the container's px-4 and PageLayout's px-1/sm:px-3).
      className={shouldApplyWinter ? undefined : '-mx-5 sm:-mx-7 md:mx-0'}
    >
      <Card
        className={cn(
          'relative',
          shouldApplyWinter
            ? cn(
                'shadow-2xl hover:shadow-3xl transition-shadow duration-200 border-t-4',
                'event-card winter-card-full overflow-visible',
                'border-t-cyan-400',
                'border border-emerald-500/20'
              )
            : cn(
                // Quiet paper: square logo-orange block with soft ink and 1px rules.
                // Orange-800 keeps cream text at 7:1 (Doug picked orange in PR 1817).
                'paper-ink overflow-hidden rounded-none shadow-none',
                'border-y md:border border-paper-ink dark:border-paper-cream',
                'bg-orange-800 bg-none text-paper-cream'
              )
        )}
      >
        {shouldApplyWinter && <EventBackdrop shouldApplyWinter />}

        <EventCardContent
          card={card}
          meta={eventMeta}
          startCountdown={startCountdown}
          showCountdown={showCountdown}
          shouldApplyWinter={shouldApplyWinter}
          eventDate={eventDate}
          signupCount={signupCount}
        />
      </Card>
    </m.div>
  );
};

export default React.memo(EventHeroCard);
