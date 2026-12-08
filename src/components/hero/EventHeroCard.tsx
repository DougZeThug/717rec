import { m } from 'framer-motion';
import { Calendar, ChevronRight, Shuffle, Users } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import BlindDrawSignupForm from '@/components/home/BlindDrawSignupForm';
import { Card, CardContent } from '@/components/ui/card';
import { useBlindDrawSignupCount } from '@/hooks/useBlindDrawSignups';
import { useSeasonalTheme } from '@/hooks/useSeasonalTheme';
import { type StartCountdown, useStartCountdown } from '@/hooks/useStartCountdown';
import { cn } from '@/lib/utils';
import { HeroCard } from '@/types/heroCard';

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
  const date = new Date(isoString);
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'America/New_York',
  });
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
  shouldApplyWinter: boolean;
}

const EventSubtitleBadge: React.FC<EventSubtitleBadgeProps> = ({
  subtitle,
  isActiveEvent,
  checkInTimeStr,
  shouldApplyWinter,
}) => {
  if (!isActiveEvent && !subtitle) return null;

  return (
    <div
      className={cn(
        'inline-flex items-center gap-2 backdrop-blur-xs rounded-full px-3 py-1',
        shouldApplyWinter ? 'bg-cyan-500/20' : 'bg-white/20'
      )}
    >
      <Calendar className="size-4" />
      <span className="font-inter font-semibold text-sm">
        {isActiveEvent ? subtitle || formatDate(checkInTimeStr, '') : subtitle}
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
          'flex items-center justify-center gap-2 backdrop-blur-xs rounded-full px-3 py-1.5 w-fit mx-auto',
          shouldApplyWinter ? 'bg-cyan-500/20' : 'bg-white/20'
        )}
      >
        <Users className={cn('size-4', shouldApplyWinter ? 'text-cyan-300' : 'text-white/80')} />
        <span className="font-inter font-semibold text-sm tabular-nums">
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
    'group inline-flex items-center justify-center gap-2 w-full max-w-sm md:max-w-none mx-auto',
    'rounded-lg px-4 py-2.5 min-h-11 font-inter font-semibold text-sm shadow-md',
    'transition-colors duration-200',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-transparent',
    shouldApplyWinter
      ? 'bg-cyan-50 text-cyan-900 hover:bg-white'
      : 'bg-primary text-primary-foreground hover:bg-primary/90'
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
  meta: { isActiveEvent, checkInTimeStr },
  startCountdown,
  showCountdown,
  shouldApplyWinter,
}) => (
  <div className="flex flex-col items-center text-center space-y-3 md:w-1/3 md:shrink-0">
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

    <EventSubtitleBadge
      subtitle={card.subtitle}
      isActiveEvent={isActiveEvent}
      checkInTimeStr={checkInTimeStr}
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
  <div className="flex-1 flex flex-col items-center md:items-stretch space-y-3 mt-4 md:mt-0">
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
          'text-sm font-inter text-center md:text-left',
          shouldApplyWinter ? 'text-cyan-200/80' : 'text-white/80'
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
        className="md:hidden w-full max-w-sm mt-2"
      />
    )}

    {isActiveEvent && card.slug === 'blind-draw' && eventDate && (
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
        shouldApplyWinter ? 'text-cyan-50' : 'text-white'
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
      whileHover={{ scale: 1.01, y: -2 }}
      whileTap={{ scale: 0.99 }}
      transition={{ duration: 0.2 }}
    >
      <Card
        className={cn(
          'relative shadow-2xl hover:shadow-3xl transition-shadow duration-200',
          'border-t-4',
          shouldApplyWinter
            ? cn(
                'event-card winter-card-full overflow-visible',
                'border-t-cyan-400',
                'border border-emerald-500/20'
              )
            : cn(
                'overflow-hidden',
                // border-t-primary must follow `border border-white/10`:
                // tailwind-merge drops a top-border colour that comes first.
                'border border-white/10',
                'border-t-primary',
                'bg-cornhole-navy bg-none text-white'
              )
        )}
      >
        <EventBackdrop shouldApplyWinter={shouldApplyWinter} />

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
