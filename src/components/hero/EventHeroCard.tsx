import { ChevronRight, Users } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import BlindDrawSignupForm from '@/components/home/BlindDrawSignupForm';
import { Card, CardContent } from '@/components/ui/card';
import { PaperStamp } from '@/components/ui/PaperStamp';
import { useBlindDrawSignupCount } from '@/hooks/useBlindDrawSignups';
import { useScoreholioLiveSettings } from '@/hooks/useScoreholioLive';
import { type StartCountdown, useStartCountdown } from '@/hooks/useStartCountdown';
import { cn } from '@/lib/utils';
import { HeroCard } from '@/types/heroCard';
import { formatDateline, formatSpokenDay } from '@/utils/dateline';
import { leagueNightKey } from '@/utils/leagueNight';
import { hasLiveContent } from '@/utils/scoreholioUrl';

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

/**
 * A night left open after its Eastern day is over: the card still shows its
 * times, so one quiet line says the draw was on an earlier day. The day is the
 * one the subtitle badge prints. Display only: nothing closes or is written.
 */
const EventPastDayNote: React.FC<{ checkInTimeStr: string; startTimeStr: string }> = ({
  checkInTimeStr,
  startTimeStr,
}) => {
  const { printed, spoken } = getSubtitleDay({
    subtitle: null,
    isActiveEvent: true,
    checkInTimeStr,
    startTimeStr,
  });
  if (!printed) return null;
  return (
    <p className="paper-mono text-sm text-left">
      This draw was on <span aria-hidden="true">{printed}</span>
      <span className="sr-only">{spoken}</span>.
    </p>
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
  className?: string;
}

const EventCtaButton: React.FC<EventCtaButtonProps> = ({ label, url, className: extra }) => {
  const className = cn(
    'group inline-flex items-center gap-2 w-full',
    'px-4 py-2.5 min-h-11 text-sm',
    'transition-colors duration-200',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-transparent',
    // Quiet paper: a square cream bar with ink text.
    'paper-mono justify-between bg-paper-cream text-paper-ink hover:bg-white',
    extra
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

/**
 * A button that points at the live page, or says it is live. Admins save one
 * button for the card and it stays through every phase, so a "View Live Blind
 * Draw" saved for draw night was still offered after the night was closed.
 * Any other button (rules, a sign-up form) is the admin's own and shows as saved.
 */
const isLiveCta = (label: string, url: string): boolean => {
  const path = toInternalPath(url)?.split(/[?#]/)[0].replace(/\/+$/, '');
  return path === '/live' || /\blive\b/i.test(label);
};

/**
 * The live link of a night whose Eastern day is over but which the admin has
 * not closed yet. Neutral words: the saved "View Live Blind Draw" would promise
 * a draw that is done, but the live page itself may still be worth a look.
 */
const DAY_OVER_LIVE_CTA = { label: 'Open live page', url: '/live' };

/**
 * Where the night is. "before": sign-up open, countdown running. "during": the
 * start time has passed but the admin has not closed the event yet. "after":
 * the admin has closed the event (is_active_event false).
 */
type EventPhase = 'before' | 'during' | 'after';

const getEventPhase = (isActiveEvent: boolean, started: boolean): EventPhase => {
  if (!isActiveEvent) return 'after';
  return started ? 'during' : 'before';
};

interface EventColumnProps {
  card: HeroCard;
  meta: EventMetadata;
  phase: EventPhase;
  startCountdown: StartCountdown;
  eventDate: string | null;
  signupCount: number | undefined;
  /** The card's button, after the phase rules; null when it is left out. */
  cta: { label: string; url: string } | null;
}

// Countdown and sign-up: only before the start. Online sign-up closes at the
// start time, so the card's own button is then the one main action. Neither
// shows for a start time that is missing or cannot be read (`eventDate` is
// null): an unreadable time would count down to nothing as "Event started".
const EventBeforeStart: React.FC<EventColumnProps> = ({
  card,
  phase,
  startCountdown,
  eventDate,
  signupCount,
}) => {
  if (phase !== 'before' || !eventDate) return null;
  const showSignup = card.slug === 'blind-draw';

  return (
    // Phone: after the details (order-1). Desktop: under the title and date.
    <div className="order-1 md:order-none w-full">
      <EventCountdown
        text={startCountdown.text}
        percent={startCountdown.percent}
        className="w-full mt-2"
      />
      {showSignup && <BlindDrawSignupSection eventDate={eventDate} signupCount={signupCount} />}
    </div>
  );
};

// Left column (desktop): title, date, and before the start the countdown and
// sign-up. On a phone the column wrapper drops away (`contents`), so its
// blocks sort in with the right column's by their `order` class.
const EventLeftColumn: React.FC<EventColumnProps> = (props) => {
  const { card, meta } = props;
  return (
    <div className="contents md:flex md:flex-col md:gap-3 md:w-1/3 md:shrink-0 text-left">
      <div className="order-first md:order-none flex flex-col space-y-3 items-start">
        {/* Quiet paper: the event name as big condensed poster type. */}
        <h2 className="paper-display text-balance text-[52px] md:text-[64px] lg:text-[76px]">
          {card.title}
        </h2>

        <EventSubtitleBadge
          subtitle={card.subtitle}
          isActiveEvent={meta.isActiveEvent}
          checkInTimeStr={meta.checkInTimeStr}
          startTimeStr={meta.startTimeStr}
        />
      </div>

      <EventBeforeStart {...props} />
    </div>
  );
};

// Right column: details, button and past winners, in an order that fits the
// phase. Before the start, the button and past winners sit after the sign-up
// on a phone (order-2).
const EventRightColumn: React.FC<EventColumnProps> = ({
  card,
  meta: { isActiveEvent, checkInTimeStr, startTimeStr, buyIn, payouts, pastWinners },
  phase,
  startCountdown,
  cta: shownCta,
}) => {
  const tail = phase === 'before' ? 'order-2 md:order-none' : undefined;

  const details = isActiveEvent && (
    <EventDetails
      key="details"
      checkInTimeStr={checkInTimeStr}
      startTimeStr={startTimeStr}
      buyIn={buyIn}
      payouts={payouts}
    />
  );
  const body = card.body && (
    <p key="body" className="text-sm font-inter text-left">
      {card.body}
    </p>
  );
  const pastDay = isActiveEvent && startCountdown.dayOver && (
    <EventPastDayNote key="past-day" checkInTimeStr={checkInTimeStr} startTimeStr={startTimeStr} />
  );
  const cta = shownCta && (
    <EventCtaButton key="cta" label={shownCta.label} url={shownCta.url} className={tail} />
  );
  const winners = <PastWinnersDisplay key="winners" pastWinners={pastWinners} className={tail} />;

  const blocks = {
    before: [details, body, cta, winners],
    // Live: the button ("View Live Blind Draw") comes right after the details.
    // Once the Eastern day is over, the past-day line sits just above it.
    during: [details, pastDay, cta, body, winners],
    // Closed: the results come first.
    after: [winners, details, body, cta],
  }[phase];

  return (
    <div className="contents md:flex md:flex-1 md:flex-col md:gap-3 md:items-stretch">{blocks}</div>
  );
};

const EventCardContent: React.FC<EventColumnProps> = (props) => (
  <CardContent className="relative z-10 p-4 md:p-6">
    <div className="flex flex-col gap-3 md:flex-row md:gap-8 text-paper-cream">
      <EventLeftColumn {...props} />
      <EventRightColumn {...props} />
    </div>
  </CardContent>
);

/**
 * The card's saved button as it should show now, or null.
 *
 * A live button shows only during play, and only when the live page is really
 * on: the admin has switched it on and given it something to show. Before
 * play, sign-up is the one action and nothing is live yet. After the close it
 * is left out even when the live page is on: the live settings are one for the
 * whole site, not kept per night, so the page may already show a different
 * week. Past winners are the closed night's results. Once the night's Eastern
 * day is over (`dayOver`) and the admin has not closed it, the saved words go
 * and a neutral link to the live page takes their place.
 */
const useShownCta = (
  card: HeroCard,
  phase: EventPhase,
  dayOver: boolean
): { label: string; url: string } | null => {
  const label = card.cta_label?.trim() ?? '';
  const url = card.cta_url?.trim() ?? '';
  const live = Boolean(label && url) && isLiveCta(label, url);
  // Asked only for a live button during play, the one phase that shows it.
  // While it loads, the button waits: a live link that might lead to an empty
  // page is worse than one that arrives late.
  const { data: settings } = useScoreholioLiveSettings('public', live && phase === 'during');
  if (!label || !url) return null;
  if (!live) return { label, url };
  if (phase !== 'during' || !settings?.enabled || !hasLiveContent(settings)) return null;
  return dayOver ? DAY_OVER_LIVE_CTA : { label, url };
};

const EventHeroCard: React.FC<EventHeroCardProps> = ({ card }) => {
  const eventMeta = parseEventMetadata(card);
  const { isActiveEvent, startTimeStr } = eventMeta;

  // Null for a missing or unreadable start time: then there is no night to
  // sign up for.
  const eventDate = leagueNightKey(startTimeStr);
  const { data: signupCount } = useBlindDrawSignupCount(eventDate ?? undefined);
  const startCountdown = useStartCountdown(startTimeStr);
  const phase = getEventPhase(isActiveEvent, startCountdown.started);
  const cta = useShownCta(card, phase, startCountdown.dayOver);

  return (
    // The quiet paper card is a flat print block: it does not lift on hover.
    // Phone: edge to edge (undo the container's px-4 and PageLayout's px-1/sm:px-3).
    <div className="-mx-5 sm:-mx-7 md:mx-0">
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
          phase={phase}
          startCountdown={startCountdown}
          eventDate={eventDate}
          signupCount={signupCount}
          cta={cta}
        />
      </Card>
    </div>
  );
};

export default React.memo(EventHeroCard);
