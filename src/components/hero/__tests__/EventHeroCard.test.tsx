import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { HeroCard } from '@/types/heroCard';

// The live page's settings. Default: switched on with a link, so a live
// button is "really live" unless a test says otherwise.
const LIVE_ON = {
  enabled: true,
  dashboardUrl: 'https://app.scoreholio.com/x',
  bracketUrl: null,
  courtUrls: [] as string[],
  overlayGameId: null,
  overlayCourts: [] as number[],
};

const mocks = vi.hoisted(() => ({
  signupCount: undefined as number | undefined,
  useBlindDrawSignupCount: vi.fn(),
  signupFormRender: vi.fn(),
  liveSettings: undefined as unknown,
  useScoreholioLiveSettings: vi.fn(),
}));

vi.mock('@/hooks/useScoreholioLive', () => ({
  useScoreholioLiveSettings: (scope: string, enabled: boolean) => {
    mocks.useScoreholioLiveSettings(scope, enabled);
    return { data: enabled ? mocks.liveSettings : undefined };
  },
}));

vi.mock('@/hooks/useBlindDrawSignups', () => ({
  useBlindDrawSignupCount: (eventDate?: string) => {
    mocks.useBlindDrawSignupCount(eventDate);
    return { data: mocks.signupCount };
  },
}));

vi.mock('@/components/home/BlindDrawSignupForm', () => ({
  default: ({ eventDate }: { eventDate: string }) => {
    mocks.signupFormRender(eventDate);
    return <div data-testid="signup-form">{eventDate}</div>;
  },
}));

// The three children are covered by their own tests. Stubs expose the props they receive.
vi.mock('../EventCountdown', () => ({
  default: ({
    text,
    percent,
    className,
  }: {
    text: string;
    percent: number;
    className?: string;
  }) => (
    <div data-testid="countdown" data-percent={percent} className={className}>
      {text}
    </div>
  ),
}));

vi.mock('../EventDetails', () => ({
  default: (props: {
    checkInTimeStr: string;
    startTimeStr: string;
    buyIn: string;
    payouts: string;
    compact?: boolean;
  }) => (
    <div
      data-testid="event-details"
      data-check-in={props.checkInTimeStr}
      data-start={props.startTimeStr}
      data-buy-in={props.buyIn}
      data-payouts={props.payouts}
      data-compact={String(Boolean(props.compact))}
    />
  ),
}));

vi.mock('../PastWinnersDisplay', () => ({
  default: (props: { pastWinners: unknown[]; large?: boolean; className?: string }) => (
    <div
      data-testid="past-winners"
      data-count={props.pastWinners.length}
      data-large={String(Boolean(props.large))}
      className={props.className}
    />
  ),
}));

import EventHeroCard from '../EventHeroCard';

const NOW = new Date('2026-01-15T12:00:00Z');
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs).toISOString();

const makeCard = (
  overrides: Partial<HeroCard> = {},
  metadata: Record<string, unknown> = {}
): HeroCard =>
  ({
    id: 'card-1',
    slug: 'event',
    title: 'Blind Draw Night',
    subtitle: null,
    body: null,
    card_type: 'event',
    metadata,
    ...overrides,
  }) as unknown as HeroCard;

const activeCard = (
  metadata: Record<string, unknown> = {},
  overrides: Partial<HeroCard> = {}
): HeroCard => makeCard(overrides, { is_active_event: true, ...metadata });

const countdowns = () => screen.queryAllByTestId('countdown');

describe('EventHeroCard', () => {
  beforeEach(() => {
    mocks.liveSettings = LIVE_ON;
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    mocks.signupCount = undefined;
    mocks.useBlindDrawSignupCount.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('basics', () => {
    it('shows the title and body', () => {
      render(<EventHeroCard card={makeCard({ body: 'Bring your own bags.' })} />);

      expect(screen.getByRole('heading', { name: 'Blind Draw Night' })).toBeInTheDocument();
      expect(screen.getByText('Bring your own bags.')).toBeInTheDocument();
    });

    // The wrapper is a plain box with no motion, so it is not a Tab stop; the
    // links and buttons inside keep theirs.
    it('keeps the wrapper out of the Tab order', () => {
      render(<EventHeroCard card={makeCard()} />);

      expect(
        screen.getByRole('heading', { name: 'Blind Draw Night' }).closest('[tabindex]')
      ).toBeNull();
    });

    it('leaves out the body when there is none', () => {
      const { container } = render(<EventHeroCard card={makeCard()} />);

      expect(container.querySelector('p')).not.toBeInTheDocument();
    });

    it('shows past winners even when the event is not active', () => {
      render(
        <EventHeroCard
          card={makeCard(
            {},
            { past_winners: [{ week: 1, winners: [{ place: 1, names: 'A & B' }] }] }
          )}
        />
      );

      expect(screen.getByTestId('past-winners')).toHaveAttribute('data-count', '1');
    });

    it('defaults past winners to an empty list', () => {
      render(<EventHeroCard card={makeCard()} />);

      expect(screen.getByTestId('past-winners')).toHaveAttribute('data-count', '0');
    });

    it('handles a card with no metadata at all', () => {
      const card = makeCard();
      (card as unknown as { metadata: unknown }).metadata = null;

      render(<EventHeroCard card={card} />);

      expect(screen.getByRole('heading', { name: 'Blind Draw Night' })).toBeInTheDocument();
      expect(screen.queryByTestId('event-details')).not.toBeInTheDocument();
    });
  });

  describe('event details', () => {
    it('hides details and countdown when the event is not active', () => {
      render(<EventHeroCard card={makeCard({}, { start_time: at(HOUR) })} />);

      expect(screen.queryByTestId('event-details')).not.toBeInTheDocument();
      expect(countdowns()).toHaveLength(0);
    });

    it('passes metadata to the details, with $10 and Top 3 as defaults', () => {
      render(
        <EventHeroCard
          card={activeCard({
            check_in_time: '2026-01-15T22:00:00Z',
            start_time: '2026-01-15T23:00:00Z',
          })}
        />
      );

      const details = screen.getByTestId('event-details');
      expect(details).toHaveAttribute('data-check-in', '2026-01-15T22:00:00Z');
      expect(details).toHaveAttribute('data-start', '2026-01-15T23:00:00Z');
      expect(details).toHaveAttribute('data-buy-in', '$10');
      expect(details).toHaveAttribute('data-payouts', 'Top 3');
    });

    it('passes custom buy-in and payouts to the details', () => {
      render(<EventHeroCard card={activeCard({ buy_in: '$20', payouts: 'Top 5' })} />);

      const details = screen.getByTestId('event-details');
      expect(details).toHaveAttribute('data-buy-in', '$20');
      expect(details).toHaveAttribute('data-payouts', 'Top 5');
    });
  });

  describe('subtitle pill', () => {
    it('shows the subtitle for an active event', () => {
      render(<EventHeroCard card={activeCard({}, { subtitle: 'Every Thursday' })} />);

      expect(screen.getByText('Every Thursday')).toBeInTheDocument();
    });

    it('prints the dateline in place of the subtitle once the check-in time is known', () => {
      render(
        <EventHeroCard
          card={activeCard(
            { check_in_time: '2026-01-15T23:30:00Z' },
            { subtitle: 'Thursday, January 15th' }
          )}
        />
      );

      expect(screen.getByText('THU 01.15.26')).toBeInTheDocument();
      expect(screen.queryByText('Thursday, January 15th')).not.toBeInTheDocument();
    });

    it('prints the dateline from the start time when no check-in time is set', () => {
      render(<EventHeroCard card={activeCard({ start_time: '2026-01-16T00:00:00Z' })} />);

      expect(screen.getByText('THU 01.15.26')).toBeInTheDocument();
    });

    it('prints a mono dateline for an active event with no subtitle', () => {
      render(
        <EventHeroCard
          card={activeCard({
            check_in_time: '2026-01-15T23:30:00Z',
            start_time: '2026-01-16T00:00:00Z',
          })}
        />
      );

      // Only the day: the Check-in and Start cells already give the times.
      const dateline = screen.getByText('THU 01.15.26');
      expect(dateline).toHaveAttribute('aria-hidden', 'true');
      expect(screen.queryByText(/CHECK-IN|START/)).not.toBeInTheDocument();
      // Screen readers get the full date instead of the short printed form.
      expect(screen.getByText('Thursday, January 15')).toHaveClass('sr-only');
    });

    it('takes the date from check-in when the start time is after midnight', () => {
      render(
        <EventHeroCard
          card={activeCard({
            check_in_time: '2026-12-11T04:30:00Z',
            start_time: '2026-12-11T05:30:00Z',
          })}
        />
      );

      expect(screen.getByText('THU 12.10.26')).toBeInTheDocument();
    });

    it('shows an empty pill for an active event with no subtitle and no check-in time', () => {
      const { container } = render(<EventHeroCard card={activeCard()} />);

      // Paper look: the date line carries a stamped calendar, not the Lucide one.
      expect(container.querySelector('.paper-stamp-box')).toBeInTheDocument();
    });

    it('still shows the subtitle when the event is not active', () => {
      render(
        <EventHeroCard
          card={makeCard({ subtitle: 'Coming soon' }, { check_in_time: '2026-01-15T22:00:00Z' })}
        />
      );

      expect(screen.getByText('Coming soon')).toBeInTheDocument();
      expect(screen.queryByText(/01.15.26/)).not.toBeInTheDocument();
    });

    it('shows no pill when the event is not active and there is no subtitle', () => {
      const { container } = render(<EventHeroCard card={makeCard()} />);

      expect(container.querySelector('.lucide-calendar')).not.toBeInTheDocument();
      expect(container.querySelector('.paper-stamp-box')).not.toBeInTheDocument();
    });
  });

  describe('start countdown', () => {
    it('shows hours and minutes while the start is hours away', () => {
      render(<EventHeroCard card={activeCard({ start_time: at(5 * HOUR + 30 * MINUTE) })} />);

      expect(countdowns()[0]).toHaveTextContent('5h 30m until start');
      // 100 - (5.5h / 12h) * 100
      expect(Number(countdowns()[0].dataset.percent)).toBeCloseTo(54.1667, 3);
    });

    it('shows only minutes in the last hour', () => {
      render(<EventHeroCard card={activeCard({ start_time: at(45 * MINUTE) })} />);

      expect(countdowns()[0]).toHaveTextContent('45m until start');
      expect(Number(countdowns()[0].dataset.percent)).toBeCloseTo(93.75, 3);
    });

    it('says Starting now in the last minute', () => {
      render(<EventHeroCard card={activeCard({ start_time: at(30 * 1000) })} />);

      expect(countdowns()[0]).toHaveTextContent(/Starting now(?!!)/);
      expect(countdowns()[0].dataset.percent).toBe('100');
    });

    // A countdown that reads "Event started" goes stale as the night goes on.
    it('drops the countdown once the start time has passed', () => {
      render(<EventHeroCard card={activeCard({ start_time: at(-MINUTE) })} />);

      expect(countdowns()).toHaveLength(0);
    });

    it('starts at 0% when the start is more than 12 hours away', () => {
      render(<EventHeroCard card={activeCard({ start_time: at(24 * HOUR) })} />);

      expect(countdowns()[0]).toHaveTextContent('24h 0m until start');
      expect(countdowns()[0].dataset.percent).toBe('0');
    });

    // One countdown for phone and desktop: the layout moves it, not a copy.
    it('shows one countdown', () => {
      render(<EventHeroCard card={activeCard({ start_time: at(2 * HOUR) })} />);

      expect(countdowns()).toHaveLength(1);
      expect(countdowns()[0]).not.toHaveClass('hidden');
    });

    it('shows no countdown without a start time', () => {
      render(<EventHeroCard card={activeCard()} />);

      expect(countdowns()).toHaveLength(0);
    });

    it('updates every minute', () => {
      render(<EventHeroCard card={activeCard({ start_time: at(5 * HOUR + 30 * MINUTE) })} />);
      expect(countdowns()[0]).toHaveTextContent('5h 30m until start');

      act(() => {
        vi.advanceTimersByTime(MINUTE);
      });

      expect(countdowns()[0]).toHaveTextContent('5h 29m until start');
    });

    it('does not update before a full minute has passed', () => {
      render(<EventHeroCard card={activeCard({ start_time: at(5 * HOUR + 30 * MINUTE) })} />);

      act(() => {
        vi.advanceTimersByTime(59 * 1000);
      });

      expect(countdowns()[0]).toHaveTextContent('5h 30m until start');
    });

    it('drops the countdown when the start time arrives', () => {
      render(<EventHeroCard card={activeCard({ start_time: at(2 * MINUTE) })} />);
      expect(countdowns()[0]).toHaveTextContent('2m until start');

      act(() => {
        vi.advanceTimersByTime(2 * MINUTE);
      });

      expect(countdowns()).toHaveLength(0);
    });

    it('restarts the countdown when the start time changes', () => {
      const { rerender } = render(
        <EventHeroCard card={activeCard({ start_time: at(5 * HOUR + 30 * MINUTE) })} />
      );

      rerender(<EventHeroCard card={activeCard({ start_time: at(45 * MINUTE) })} />);

      expect(countdowns()[0]).toHaveTextContent('45m until start');
    });

    it('stops the timer when the card is removed', () => {
      const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');
      const { unmount } = render(<EventHeroCard card={activeCard({ start_time: at(HOUR) })} />);

      unmount();

      expect(clearIntervalSpy).toHaveBeenCalled();
    });
  });

  describe('blind draw signup', () => {
    const blindDrawCard = (
      metadata: Record<string, unknown> = {},
      overrides: Partial<HeroCard> = {}
    ) =>
      activeCard(
        // After NOW, so the sign-up is still open.
        { start_time: '2026-01-16T00:30:00Z', ...metadata },
        { slug: 'blind-draw', ...overrides }
      );

    it('shows the signup form with the event date in Eastern time', () => {
      render(<EventHeroCard card={blindDrawCard()} />);

      // 00:30 UTC on the 16th is still the evening of the 15th in New York.
      expect(screen.getByTestId('signup-form')).toHaveTextContent('2026-01-15');
      expect(mocks.useBlindDrawSignupCount).toHaveBeenLastCalledWith('2026-01-15');
    });

    it('shows the signup count when it is above zero', () => {
      mocks.signupCount = 7;
      render(<EventHeroCard card={blindDrawCard()} />);

      expect(screen.getByText('7 signed up')).toBeInTheDocument();
    });

    it.each([
      ['zero', 0],
      ['not loaded yet', undefined],
    ])('hides the signup count when it is %s', (_label, count) => {
      mocks.signupCount = count;
      render(<EventHeroCard card={blindDrawCard()} />);

      expect(screen.queryByText(/signed up/)).not.toBeInTheDocument();
      expect(screen.getByTestId('signup-form')).toBeInTheDocument();
    });

    it('hides the signup section for other event slugs', () => {
      render(<EventHeroCard card={blindDrawCard({}, { slug: 'tournament' })} />);

      expect(screen.queryByTestId('signup-form')).not.toBeInTheDocument();
    });

    it('hides the signup section when the event is not active', () => {
      render(<EventHeroCard card={blindDrawCard({ is_active_event: false })} />);

      expect(screen.queryByTestId('signup-form')).not.toBeInTheDocument();
    });

    it('closes the sign-up once the start time has passed, leaving the card button', () => {
      mocks.signupCount = 7;
      render(
        <MemoryRouter>
          <EventHeroCard
            card={blindDrawCard(
              { start_time: at(-MINUTE) },
              { cta_label: 'View Live Blind Draw', cta_url: 'https://717rec.app/live' }
            )}
          />
        </MemoryRouter>
      );

      expect(screen.queryByTestId('signup-form')).not.toBeInTheDocument();
      expect(screen.queryByText(/signed up/)).not.toBeInTheDocument();
      // No flash: the form was never drawn, not even on the first render.
      expect(mocks.signupFormRender).not.toHaveBeenCalled();
      expect(screen.getByRole('link', { name: 'View Live Blind Draw' })).toHaveAttribute(
        'href',
        '/live'
      );
    });

    it('closes the sign-up when the start time arrives while the page is open', () => {
      render(<EventHeroCard card={blindDrawCard({ start_time: at(2 * MINUTE) })} />);
      expect(screen.getByTestId('signup-form')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(2 * MINUTE);
      });

      expect(screen.queryByTestId('signup-form')).not.toBeInTheDocument();
      expect(countdowns()).toHaveLength(0);
    });

    it('adds no button of its own after the start when the card has no link', () => {
      render(<EventHeroCard card={blindDrawCard({ start_time: at(-MINUTE) })} />);

      expect(screen.queryByTestId('signup-form')).not.toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    // An unreadable start time names no night to sign up for.
    it('offers no sign-up when the start time cannot be read', () => {
      render(<EventHeroCard card={blindDrawCard({ start_time: 'not a date' })} />);

      expect(screen.queryByTestId('signup-form')).not.toBeInTheDocument();
      expect(mocks.useBlindDrawSignupCount.mock.lastCall).toEqual([undefined]);
    });

    // It used to claim "Event started" with a full bar, and the Start cell
    // printed "Invalid Date". Neither was true.
    it('shows no countdown and a TBD start when the start time cannot be read', async () => {
      render(<EventHeroCard card={blindDrawCard({ start_time: 'garbage' })} />);

      expect(countdowns()).toHaveLength(0);
      expect(screen.queryByText(/event started/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/invalid date/i)).not.toBeInTheDocument();

      // The card hands the saved value to the details as is; the real details
      // (stubbed above) print it as TBD.
      const details = screen.getByTestId('event-details');
      expect(details).toHaveAttribute('data-start', 'garbage');
      const { default: RealEventDetails } =
        await vi.importActual<typeof import('../EventDetails')>('../EventDetails');
      render(
        <RealEventDetails
          checkInTimeStr=""
          startTimeStr={details.dataset.start ?? ''}
          buyIn="$10"
          payouts="Top 3"
        />
      );
      expect(screen.getByText('Start').nextElementSibling).toHaveTextContent(/^TBD$/);
      expect(screen.queryByText(/invalid date/i)).not.toBeInTheDocument();
    });

    it('hides the signup section when there is no start time', () => {
      render(<EventHeroCard card={blindDrawCard({ start_time: undefined })} />);

      expect(screen.queryByTestId('signup-form')).not.toBeInTheDocument();
      expect(mocks.useBlindDrawSignupCount.mock.lastCall).toEqual([undefined]);
    });
  });

  // The card shows its blocks in the order that fits the night: sign up before
  // the start, the live link during it, the results after it.
  describe('block order by phase', () => {
    const CTA = 'View Live Blind Draw';
    const winners = [{ week: 2, winners: [{ place: 1, names: 'A & B' }] }];

    const renderPhase = (metadata: Record<string, unknown>) =>
      render(
        <MemoryRouter>
          <EventHeroCard
            card={makeCard(
              { slug: 'blind-draw', cta_label: CTA, cta_url: 'https://717rec.app/live' },
              { past_winners: winners, ...metadata }
            )}
          />
        </MemoryRouter>
      );

    /** The blocks in DOM order, then in phone order (CSS `order`, ties keep DOM order). */
    const blocks = (container: HTMLElement) => {
      const found = [
        ['title', screen.getByRole('heading')],
        ['details', screen.queryByTestId('event-details')],
        ['countdown', screen.queryByTestId('countdown')],
        ['signup', screen.queryByTestId('signup-form')],
        ['cta', screen.queryByRole('link', { name: new RegExp(`${CTA}|View results`) })],
        ['winners', screen.queryByTestId('past-winners')],
      ].filter((entry): entry is [string, HTMLElement] => entry[1] !== null);

      const dom = [...found].sort(([, a], [, b]) =>
        a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
      );

      // On a phone the column wrappers are `display: contents`, so each block's
      // flex item is the nearest ancestor that sits directly in a column wrapper.
      const columns = [...container.querySelectorAll<HTMLElement>('.contents')];
      const phoneOrder = (el: HTMLElement) => {
        let item = el;
        while (item.parentElement && !columns.includes(item.parentElement)) {
          item = item.parentElement;
        }
        const cls = item.classList;
        if (cls.contains('order-first')) return -9999;
        if (cls.contains('order-1')) return 1;
        if (cls.contains('order-2')) return 2;
        return 0;
      };
      const phone = dom
        .map(([name, el], i) => ({ name, i, order: phoneOrder(el) }))
        .sort((a, b) => a.order - b.order || a.i - b.i)
        .map(({ name }) => name);

      return { dom: dom.map(([name]) => name), phone };
    };

    it('before the start: details, countdown, sign-up, then past winners; no live button yet', () => {
      const { container } = renderPhase({ is_active_event: true, start_time: at(2 * HOUR) });

      const { dom, phone } = blocks(container);
      expect(phone).toEqual(['title', 'details', 'countdown', 'signup', 'winners']);
      // Desktop: the countdown and sign-up sit in the left column, under the title.
      expect(dom).toEqual(['title', 'countdown', 'signup', 'details', 'winners']);
    });

    it('during the night: details, the live button, then past winners; no countdown or sign-up', () => {
      const { container } = renderPhase({ is_active_event: true, start_time: at(-HOUR) });

      const { dom, phone } = blocks(container);
      expect(phone).toEqual(['title', 'details', 'cta', 'winners']);
      expect(dom).toEqual(phone);
    });

    it('after the night: past winners come first, right after the title; no live button', () => {
      const { container } = renderPhase({ is_active_event: false, start_time: at(-HOUR) });

      const { dom, phone } = blocks(container);
      expect(phone).toEqual(['title', 'winners']);
      expect(dom).toEqual(phone);
      expect(screen.getByTestId('past-winners')).toHaveAttribute('data-large', 'true');
    });
  });

  describe('card style', () => {
    it('prints the flat paper card', () => {
      const { container } = render(<EventHeroCard card={activeCard()} />);

      expect(container.querySelector('.event-card')).not.toBeInTheDocument();
      expect(container.querySelector('.overflow-hidden')).toBeInTheDocument();
      expect(screen.getByTestId('event-details')).toBeInTheDocument();
      expect(screen.getByTestId('past-winners')).toBeInTheDocument();
    });
  });

  describe('call to action button', () => {
    const renderWithRouter = (card: HeroCard) =>
      render(
        <MemoryRouter>
          <EventHeroCard card={card} />
        </MemoryRouter>
      );

    it.each([null, '  '])('shows no button when the link is %j', (url) => {
      renderWithRouter(makeCard({ cta_label: 'View Live Blind Draw', cta_url: url }));
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it('shows no button when the link has no button text', () => {
      renderWithRouter(makeCard({ cta_label: '  ', cta_url: '/live' }));
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it('turns a full 717rec.app link into an in-app link', () => {
      renderWithRouter(
        activeCard(
          { start_time: at(-HOUR) },
          {
            slug: 'blind-draw',
            cta_label: 'View Live Blind Draw',
            cta_url: 'https://717rec.app/live',
          }
        )
      );

      const link = screen.getByRole('link', { name: 'View Live Blind Draw' });
      expect(link).toHaveAttribute('href', '/live');
      expect(link).not.toHaveAttribute('target');
    });

    it('keeps a path link in the app', () => {
      renderWithRouter(makeCard({ cta_label: 'Standings', cta_url: '/standings' }));
      expect(screen.getByRole('link', { name: 'Standings' })).toHaveAttribute('href', '/standings');
    });

    it('opens an outside link in a new tab', () => {
      renderWithRouter(makeCard({ cta_label: 'Venue', cta_url: 'https://example.com/map' }));

      const link = screen.getByRole('link', { name: 'Venue' });
      expect(link).toHaveAttribute('href', 'https://example.com/map');
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('treats a link that starts with // as another site', () => {
      renderWithRouter(makeCard({ cta_label: 'Venue', cta_url: '//venue.example/map' }));

      const link = screen.getByRole('link', { name: 'Venue' });
      expect(link).toHaveAttribute('href', '//venue.example/map');
      expect(link).toHaveAttribute('target', '_blank');
    });

    it('keeps a link that is not a full web address as a plain link', () => {
      renderWithRouter(makeCard({ cta_label: 'Rules', cta_url: 'not a url' }));

      const link = screen.getByRole('link', { name: 'Rules' });
      expect(link).toHaveAttribute('href', 'not a url');
      expect(link).toHaveAttribute('target', '_blank');
    });
  });

  // The saved button stays through every phase; live wording must match the
  // live page (Doug, 2026-12-18: a closed night still offered the live draw).
  describe('live button follows the live page', () => {
    const LIVE = { cta_label: 'View Live Blind Draw', cta_url: 'https://717rec.app/live' };
    const renderCard = (metadata: Record<string, unknown>, overrides: Partial<HeroCard> = LIVE) =>
      render(
        <MemoryRouter>
          <EventHeroCard
            card={makeCard(
              { slug: 'blind-draw', ...overrides },
              { start_time: at(-HOUR), ...metadata }
            )}
          />
        </MemoryRouter>
      );

    it.each([
      ['on', LIVE_ON],
      ['off', null],
    ])('before the start, leaves the live button out with the live page %s', (_c, settings) => {
      mocks.liveSettings = settings;
      renderCard({ is_active_event: true, start_time: at(2 * HOUR) });

      expect(screen.getByTestId('signup-form')).toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(mocks.useScoreholioLiveSettings).not.toHaveBeenCalledWith('public', true);
    });

    it('during play, shows the saved live button when the live page is on', () => {
      renderCard({ is_active_event: true });

      expect(screen.getByRole('link', { name: 'View Live Blind Draw' })).toHaveAttribute(
        'href',
        '/live'
      );
    });

    it.each([
      ['the live page is off', null],
      ['the live page is switched off', { ...LIVE_ON, enabled: false }],
      ['the live page has nothing to show', { ...LIVE_ON, dashboardUrl: null }],
      ['the live settings are still loading', undefined],
    ])('during play, leaves the live button out when %s', (_case, settings) => {
      mocks.liveSettings = settings;
      renderCard({ is_active_event: true });

      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    // The live settings are one for the whole site, so after the close the
    // live page may show a different week: past winners are the results.
    it.each([
      ['on', LIVE_ON],
      ['off', null],
    ])('after the close, leaves the live button out with the live page %s', (_c, settings) => {
      mocks.liveSettings = settings;
      renderCard({ is_active_event: false });

      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(screen.queryByText(/View Live Blind Draw|View results/)).not.toBeInTheDocument();
      expect(screen.getByTestId('past-winners')).toBeInTheDocument();
      expect(mocks.useScoreholioLiveSettings).not.toHaveBeenCalledWith('public', true);
    });

    it('treats a button that says live as live, wherever it points', () => {
      mocks.liveSettings = null;
      renderCard(
        { is_active_event: true },
        { cta_label: 'Watch live scores', cta_url: 'https://app.scoreholio.com/x' }
      );

      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it.each([
      ['before the start', { is_active_event: true, start_time: at(2 * HOUR) }],
      ['during play', { is_active_event: true }],
      ['after the close', { is_active_event: false }],
    ])("keeps the admin's own button as saved %s, and never asks for the live page", (_p, meta) => {
      mocks.liveSettings = null;
      renderCard(meta, { cta_label: 'Rules', cta_url: '/help' });

      expect(screen.getByRole('link', { name: 'Rules' })).toHaveAttribute('href', '/help');
      expect(mocks.useScoreholioLiveSettings).toHaveBeenCalledWith('public', false);
      expect(mocks.useScoreholioLiveSettings).not.toHaveBeenCalledWith('public', true);
    });
  });
  // No end time is stored: the admin closes a night by hand. Until then the
  // card reads the Eastern day, so a night left open stops saying it is live
  // (Thu Dec 17's card still said "View Live Blind Draw" on Sun Dec 20).
  describe('a night whose Eastern day is over but is not closed yet', () => {
    const START = '2026-12-18T00:00:00Z'; // Thu Dec 17, 7 PM ET
    const SAT_NOON = new Date('2026-12-19T17:00:00Z'); // Sat Dec 19, noon ET
    const LIVE = {
      slug: 'blind-draw',
      cta_label: 'View Live Blind Draw',
      cta_url: 'https://717rec.app/live',
    };
    const winners = [{ week: 2, winners: [{ place: 1, names: 'A & B' }] }];

    const renderAt = (
      now: Date,
      metadata: Record<string, unknown> = {},
      overrides: Partial<HeroCard> = LIVE
    ) => {
      vi.setSystemTime(now);
      return render(
        <MemoryRouter>
          <EventHeroCard
            card={makeCard(overrides, {
              is_active_event: true,
              start_time: START,
              past_winners: winners,
              ...metadata,
            })}
          />
        </MemoryRouter>
      );
    };
    const pastDayNote = () => screen.queryByText(/^Last draw was on/);

    // Sat Dec 19, Thu Dec 17's card still read like a night to come. Then it
    // printed the date twice: on the dateline and again in a note.
    it('says the draw was on an earlier day, with the date printed once', () => {
      renderAt(SAT_NOON);

      const note = pastDayNote();
      expect(note).toHaveClass('text-sm');
      // The dateline itself says it: right under the title.
      expect(note?.closest('.paper-mono')).toBeInTheDocument();
      // The day the dateline prints; a screen reader hears it in words.
      expect(within(note as HTMLElement).getByText('THU 12.17.26')).toHaveAttribute(
        'aria-hidden',
        'true'
      );
      expect(within(note as HTMLElement).getByText('Thursday, December 17')).toHaveClass('sr-only');
      expect(screen.getAllByText('THU 12.17.26')).toHaveLength(1);
    });

    it('leads with the winners once the night is over, with the event as context', () => {
      const { unmount } = renderAt(SAT_NOON, {}, { ...LIVE, title: 'Blind Draw Results' });
      expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('A & B take Week 2.');
      const event = screen.getByText('Blind Draw Results');
      expect(event).toHaveClass('paper-mono');
      expect(pastDayNote()).toBeInTheDocument();
      unmount();

      renderAt(SAT_NOON, { is_active_event: false }, { ...LIVE, title: 'Blind Draw Results' });
      expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('A & B take Week 2.');
    });

    it.each<[string, Date, Record<string, unknown>]>([
      ['before the start', new Date('2026-12-17T22:00:00Z'), {}],
      ['during the draw', new Date('2026-12-18T02:00:00Z'), {}],
      ['with no winners yet', SAT_NOON, { past_winners: [{ week: 3, winners: [] }, ...winners] }],
      [
        'with two pairs in first place',
        SAT_NOON,
        {
          past_winners: [
            {
              week: 3,
              winners: [
                { place: 1, names: 'A & B' },
                { place: 1, names: 'C & D' },
              ],
            },
          ],
        },
      ],
    ])('keeps the name of the event on top %s', (_case, now, metadata) => {
      renderAt(now, metadata, { ...LIVE, title: 'Thursday Blind Draw' });
      expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Thursday Blind Draw');
    });

    it('prints two long names smaller', () => {
      const names = 'Christopher Montgomery & Alexandria Featherstone';
      renderAt(SAT_NOON, { past_winners: [{ week: 3, winners: [{ place: 1, names }] }] });
      expect(screen.getByRole('heading', { level: 2 })).toHaveClass('text-[36px]');
    });

    it('says the draw was on an earlier day even with no button to show', () => {
      mocks.liveSettings = null;
      renderAt(SAT_NOON);

      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(pastDayNote()).toBeInTheDocument();
    });

    it.each([
      ['late on the start day', new Date('2026-12-18T04:30:00Z'), {}], // Thu 11:30 PM ET
      ['for a closed night', SAT_NOON, { is_active_event: false }],
      ['for a start time that cannot be read', SAT_NOON, { start_time: 'garbage' }],
      ['before the start', new Date('2026-12-17T22:00:00Z'), {}], // Thu 5 PM ET
    ])('does not say the draw was on an earlier day %s', (_case, now, metadata) => {
      renderAt(now, metadata);

      expect(pastDayNote()).not.toBeInTheDocument();
    });

    // The live page is one for the whole site, not kept per night, so a link
    // to it from a past night may open a different week.
    it('shows the results first, then the old logistics small, and no live link', () => {
      renderAt(SAT_NOON);

      expect(screen.queryByText('View Live Blind Draw')).not.toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(mocks.useScoreholioLiveSettings).not.toHaveBeenCalledWith('public', true);
      const winners = screen.getByTestId('past-winners');
      const details = screen.getByTestId('event-details');
      expect(winners).toHaveAttribute('data-count', '1');
      expect(winners).toHaveAttribute('data-large', 'true');
      expect(details).toHaveAttribute('data-compact', 'true');
      expect(
        winners.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(screen.queryByTestId('signup-form')).not.toBeInTheDocument();
    });

    it('keeps the old logistics closed until "Event details" is pressed', () => {
      renderAt(SAT_NOON);

      const summary = screen.getByText('Event details');
      const box = summary.closest('details');
      expect(summary.tagName).toBe('SUMMARY');
      expect(summary).toHaveClass('min-h-11');
      expect(box).not.toHaveAttribute('open');
      expect(box).toContainElement(screen.getByTestId('event-details'));

      fireEvent.click(summary);
      expect(box).toHaveAttribute('open');
    });

    it('keeps the big logistics on draw night, open', () => {
      renderAt(new Date('2026-12-18T02:00:00Z')); // Thu 9 PM ET

      expect(screen.queryByText('Event details')).not.toBeInTheDocument();
      expect(screen.getByTestId('event-details')).toHaveAttribute('data-compact', 'false');
      expect(screen.getByTestId('past-winners')).toHaveAttribute('data-large', 'false');
      expect(pastDayNote()).not.toBeInTheDocument();
    });

    it.each([
      ['off', null],
      ['switched off', { ...LIVE_ON, enabled: false }],
      ['empty', { ...LIVE_ON, dashboardUrl: null }],
    ])('shows no live link when the live page is %s', (_case, settings) => {
      mocks.liveSettings = settings;
      renderAt(SAT_NOON);

      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(screen.getByTestId('past-winners')).toBeInTheDocument();
    });

    it('leaves a closed night as it was: past winners, no live link, no live read', () => {
      renderAt(SAT_NOON, { is_active_event: false });

      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(screen.getByTestId('past-winners')).toHaveAttribute('data-count', '1');
      expect(mocks.useScoreholioLiveSettings).not.toHaveBeenCalledWith('public', true);
    });

    it('keeps the saved live words later the same Eastern evening', () => {
      renderAt(new Date('2026-12-18T02:00:00Z')); // Thu 9 PM ET

      expect(screen.getByRole('link', { name: 'View Live Blind Draw' })).toHaveAttribute(
        'href',
        '/live'
      );
      expect(screen.getAllByRole('link')).toHaveLength(1);
    });

    it('changes the words at Eastern midnight without a reload', () => {
      renderAt(new Date('2026-12-18T04:59:00Z')); // Thu 11:59 PM ET
      expect(screen.getByRole('link', { name: 'View Live Blind Draw' })).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(MINUTE); // Fri 12:00 AM ET
      });

      expect(screen.queryByText('View Live Blind Draw')).not.toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(pastDayNote()).toBeInTheDocument();
    });

    // A phone that slept may not have run the minute timer.
    it('changes the words when the page comes back into view', () => {
      renderAt(new Date('2026-12-18T04:59:30Z')); // Thu 11:59 PM ET
      vi.setSystemTime(new Date('2026-12-18T13:00:00Z')); // Fri 8 AM ET, no timer run

      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });

      expect(screen.queryByText('View Live Blind Draw')).not.toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(pastDayNote()).toBeInTheDocument();
    });

    it.each([
      // Clocks go back early on Sun Nov 1, 2026. Start: Thu Oct 29, 7 PM EDT.
      [
        'autumn',
        '2026-10-29T23:00:00Z',
        '2026-10-29',
        '2026-10-30T03:30:00Z',
        '2026-11-01T17:00:00Z',
      ],
      // Clocks go forward early on Sun Mar 14, 2027. Start: Thu Mar 11, 7 PM EST,
      // which is already Mar 12 in UTC.
      [
        'spring',
        '2027-03-12T00:00:00Z',
        '2027-03-11',
        '2027-03-12T04:30:00Z',
        '2027-03-14T16:00:00Z',
      ],
    ])(
      'reads the Eastern day right in a daylight-saving week (%s)',
      (_season, start, day, lateThursday, sundayNoon) => {
        const meta = { start_time: start };

        const before = renderAt(new Date(Date.parse(start) - HOUR), meta);
        expect(screen.getByTestId('signup-form')).toHaveTextContent(day);
        before.unmount();

        const late = renderAt(new Date(lateThursday), meta); // 11:30 PM ET
        expect(screen.getByRole('link', { name: 'View Live Blind Draw' })).toBeInTheDocument();
        late.unmount();

        renderAt(new Date(sundayNoon), meta);
        expect(screen.queryByText('View Live Blind Draw')).not.toBeInTheDocument();
        expect(pastDayNote()).toBeInTheDocument();
      }
    );

    it.each([
      ['cannot be read', { start_time: 'garbage' }],
      ['is missing', { start_time: undefined }],
    ])('offers no sign-up and no live link when the start time %s', (_case, metadata) => {
      renderAt(SAT_NOON, metadata);

      expect(screen.queryByTestId('signup-form')).not.toBeInTheDocument();
      expect(mocks.signupFormRender).not.toHaveBeenCalled();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      // No countdown either: it would read "Event started" for a night it
      // cannot name.
      expect(countdowns()).toHaveLength(0);
      expect(screen.queryByText(/event started/i)).not.toBeInTheDocument();
    });

    it('before the start: sign-up open, no live link (as before)', () => {
      renderAt(new Date('2026-12-17T22:00:00Z')); // Thu 5 PM ET

      expect(screen.getByTestId('signup-form')).toHaveTextContent('2026-12-17');
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it.each([
      ['View results', '/live'],
      ['Watch live scores', 'https://app.scoreholio.com/x'],
    ])('never shows a saved live button "%s" on a later day', (label, url) => {
      renderAt(SAT_NOON, {}, { ...LIVE, cta_label: label, cta_url: url });

      expect(screen.queryByText(label)).not.toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it.each([
      ['Rules', '/help', '/help'],
      ['Venue', 'https://example.com/map', 'https://example.com/map'],
    ])("keeps the admin's own %s button as saved", (label, url, href) => {
      mocks.liveSettings = null;
      renderAt(SAT_NOON, {}, { ...LIVE, cta_label: label, cta_url: url });

      expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', href);
      expect(screen.getAllByRole('link')).toHaveLength(1);
      // Below the results and the old logistics.
      expect(
        screen
          .getByTestId('event-details')
          .compareDocumentPosition(screen.getByRole('link', { name: label })) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });
  });
});
