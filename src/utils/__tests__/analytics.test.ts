import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** The off switch of the measurement ID the app falls back to. */
const OFF_SWITCH = 'ga-disable-G-C2L4XZJ00B';

interface EventParams extends Record<string, unknown> {
  event_callback: () => void;
}

/** A fresh copy of the module, as a new page load gets. */
const loadAnalytics = (published: boolean) => {
  vi.stubEnv('PROD', published);
  vi.stubEnv('VITE_GA_MEASUREMENT_ID', '');
  vi.resetModules();
  return import('../analytics');
};

const queue = () => window.dataLayer ?? [];
/** Every queued command as a list, so it can be compared. */
const commands = () => queue().map((command) => Array.from(command as ArrayLike<unknown>));
const events = () =>
  commands().filter(([kind]) => kind === 'event') as [string, string, EventParams][];
const configParams = () => commands().find(([kind]) => kind === 'config')?.[2];

beforeEach(() => {
  delete window.dataLayer;
  Reflect.deleteProperty(window, OFF_SWITCH);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
  document.head.querySelectorAll('script[src*="googletagmanager"]').forEach((tag) => tag.remove());
  window.history.replaceState({}, '', '/');
});

describe('commands for Google Analytics', () => {
  // Google's script ignores a command that is a plain array, without an error.
  // The app sent arrays, so no visit ever reached Google.
  it('queues real arguments objects, the setup first', async () => {
    const { trackPageView } = await loadAnalytics(true);
    trackPageView('/teams', 'Teams');

    expect(queue().map((command) => Object.prototype.toString.call(command))).toEqual([
      '[object Arguments]',
      '[object Arguments]',
      '[object Arguments]',
    ]);
    expect(commands().map(([kind]) => kind)).toEqual(['js', 'config', 'event']);
    expect(commands()[0][1]).toBeInstanceOf(Date);
  });

  it('sets up once, however many events are sent', async () => {
    const { trackPageView } = await loadAnalytics(true);
    trackPageView('/teams', 'Teams');
    trackPageView('/stats', 'Standings');

    expect(commands().map(([kind]) => kind)).toEqual(['js', 'config', 'event', 'event']);
  });

  it('sends the address without its query string or hash', async () => {
    window.history.replaceState({}, '', '/schedule?q=secret#token');
    const { trackPageView } = await loadAnalytics(true);
    trackPageView('/schedule', 'Schedule');

    expect(events()).toEqual([
      [
        'event',
        'page_view',
        {
          page_location: `${window.location.origin}/schedule`,
          page_title: 'Schedule',
          page_path: '/schedule',
          event_callback: expect.any(Function),
        },
      ],
    ]);
  });

  it('sends the referring address without its query string, and turns the extras off', async () => {
    vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://a.example/x?secret=9#y');
    const { trackPageView } = await loadAnalytics(true);
    trackPageView('/', 'Home');

    expect(configParams()).toEqual({
      send_page_view: false,
      page_referrer: 'https://a.example/x',
      allow_google_signals: false,
    });
  });
});

describe('loadAnalyticsScript', () => {
  const tags = () => document.querySelectorAll('script[src*="googletagmanager"]');

  it('is the only thing that adds Google’s script, and adds it once', async () => {
    const { loadAnalyticsScript, trackPageView } = await loadAnalytics(true);
    trackPageView('/', 'Home');
    expect(tags()).toHaveLength(0);
    expect(events()).toHaveLength(1);

    loadAnalyticsScript();
    loadAnalyticsScript();
    expect(tags()).toHaveLength(1);
    expect(tags()[0].getAttribute('src')).toBe(
      'https://www.googletagmanager.com/gtag/js?id=G-C2L4XZJ00B'
    );
  });

  it('does nothing in a development build', async () => {
    const { loadAnalyticsScript } = await loadAnalytics(false);
    loadAnalyticsScript();
    expect(tags()).toHaveLength(0);
  });
});

describe('the off switch for Google’s automatic tracking', () => {
  it('is lifted for our event and set again when the event has left', async () => {
    const { trackPageView } = await loadAnalytics(true);
    trackPageView('/', 'Home');
    expect(window[OFF_SWITCH]).toBe(false);

    events()[0][2].event_callback();
    expect(window[OFF_SWITCH]).toBe(true);

    trackPageView('/teams', 'Teams');
    expect(window[OFF_SWITCH]).toBe(false);
  });

  it('stays lifted while another event has not left', async () => {
    const { trackPageView } = await loadAnalytics(true);
    trackPageView('/', 'Home');
    trackPageView('/teams', 'Teams');

    events()[0][2].event_callback();
    expect(window[OFF_SWITCH]).toBe(false);

    events()[1][2].event_callback();
    expect(window[OFF_SWITCH]).toBe(true);
  });
});

describe('League signup analytics', () => {
  it('queues the first successful request before gtag loads, without personal fields', async () => {
    document.title = 'Join';
    window.history.replaceState({}, '', '/join');
    const { trackLeagueSignup } = await loadAnalytics(true);
    trackLeagueSignup({ source: 'join_page', signup_kind: 'solo' });

    expect(events()).toEqual([
      [
        'event',
        'join_league_signup',
        {
          page_location: `${window.location.origin}/join`,
          page_title: 'Join',
          source: 'join_page',
          signup_kind: 'solo',
          event_callback: expect.any(Function),
        },
      ],
    ]);
  });

  it('does not send conversions from a development preview', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const { trackLeagueSignup, trackPageView } = await loadAnalytics(false);
    trackLeagueSignup({ source: 'join_page', signup_kind: 'team' });
    trackPageView('/', 'Home');

    expect(window.dataLayer).toBeUndefined();
    expect(document.querySelector('script[src*="googletagmanager"]')).toBeNull();
    expect(log).toHaveBeenCalledTimes(2);
  });
});
