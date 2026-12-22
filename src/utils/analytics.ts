/**
 * Google Analytics integration for 717REC.
 *
 * Only the events in this file are sent. Google's own automatic tracking is
 * held off (see sendEvent).
 *
 * App loads Google's script only when the first page has its data and has been
 * quiet for a moment, so it does not slow that page. Events wait in
 * window.dataLayer until then. The trade: a visit that ends before the page has
 * settled is missing from Google Analytics. It is still in the league's own
 * counter (firstPartyPageview.ts).
 */

const GA_MEASUREMENT_ID = import.meta.env.VITE_GA_MEASUREMENT_ID || 'G-C2L4XZJ00B';

/** Google's documented off switch for one property. True = nothing is sent. */
const OFF_SWITCH = `ga-disable-${GA_MEASUREMENT_ID}` as const;

declare global {
  interface Window {
    dataLayer?: unknown[];
    [offSwitch: `ga-disable-${string}`]: boolean | undefined;
  }
}

const analyticsDisabled = (): boolean => !GA_MEASUREMENT_ID || !import.meta.env.PROD;

let scriptRequested = false;

/** Loads Google's script, once. Does nothing in a development build. */
export const loadAnalyticsScript = (): void => {
  if (analyticsDisabled() || scriptRequested) return;
  scriptRequested = true;

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
  document.head.appendChild(script);
};

/** An address without its `?` and `#` parts: they can hold a token or a search. */
const withoutQuery = (address: string): string => address.replace(/[?#].*$/, '');

// Google's script reads a command only when it is a real `arguments` object. It
// ignores a plain array, without an error.
function gtag(..._command: unknown[]) {
  window.dataLayer = window.dataLayer ?? [];
  // eslint-disable-next-line prefer-rest-params -- see the comment above
  window.dataLayer.push(arguments);
}

let queueReady = false;

/** The commands that must come before the first event. They wait for the script. */
const setUpQueue = () => {
  if (queueReady) return;
  queueReady = true;
  gtag('js', new Date());
  gtag('config', GA_MEASUREMENT_ID, {
    send_page_view: false,
    page_referrer: withoutQuery(document.referrer),
    allow_google_signals: false,
  });
};

// Our events that Google's script has not confirmed yet.
let unsent = 0;

/**
 * Sends one event of our own. The off switch is lifted only until the event has
 * left: Google's automatic tracking would also send full addresses, form details
 * and a second page view for each navigation.
 */
const sendEvent = (eventName: string, params: Record<string, string | number | boolean>) => {
  setUpQueue();

  unsent += 1;
  window[OFF_SWITCH] = false;
  gtag('event', eventName, {
    page_location: window.location.origin + window.location.pathname,
    page_title: document.title,
    ...params,
    event_callback: () => {
      unsent = Math.max(0, unsent - 1);
      if (unsent === 0) window[OFF_SWITCH] = true;
    },
  });
};

export const trackPageView = (path: string, title?: string) => {
  if (analyticsDisabled()) {
    console.log('[Analytics] Page view:', path, title); // skipcq: JS-0002
    return;
  }

  sendEvent('page_view', { page_path: path, page_title: title || document.title });
};

const trackEvent = (eventName: string, params: Record<string, string | number | boolean>) => {
  if (analyticsDisabled()) {
    console.log('[Analytics] Event:', eventName, params); // skipcq: JS-0002
    return;
  }

  sendEvent(eventName, params);
};

// ============================================
// Pre-defined event helpers
// ============================================

export const trackContactForm = (subject: string) => {
  trackEvent('contact_form_submit', { subject });
};

export interface LeagueSignupEvent {
  source: 'join_page' | 'contact_page';
  signup_kind: 'solo' | 'team';
}

/** Successful requests, not clicks, unique players or paid registrations. */
export const trackLeagueSignup = (signup: LeagueSignupEvent) => {
  trackEvent('join_league_signup', {
    source: signup.source,
    signup_kind: signup.signup_kind,
  });
};
