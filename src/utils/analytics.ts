/**
 * Google Analytics integration for 717REC.
 *
 * Only the events in this file are sent. Google's own automatic tracking is
 * held off (see sendEvent). Commands wait in window.dataLayer until gtag.js is
 * there to read them.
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

const loadGtag = () => {
  if (scriptRequested) return;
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
  loadGtag();

  unsent += 1;
  window[OFF_SWITCH] = false;
  gtag('event', eventName, {
    page_location: window.location.origin + window.location.pathname,
    page_title: document.title,
    ...params,
    event_callback: () => {
      unsent -= 1;
      if (unsent === 0) window[OFF_SWITCH] = true;
    },
  });
};

export const initAnalytics = () => {
  if (analyticsDisabled()) {
    console.log('[Analytics] Disabled - no measurement ID or dev mode'); // skipcq: JS-0002
    return;
  }

  // Load ASAP once the document is interactive, but never later than 1s.
  const schedule = () => {
    if ('requestIdleCallback' in window) {
      requestIdleCallback(loadGtag, { timeout: 1000 });
    } else {
      setTimeout(loadGtag, 500);
    }
  };

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    schedule();
  } else {
    document.addEventListener('DOMContentLoaded', schedule, { once: true });
  }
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
