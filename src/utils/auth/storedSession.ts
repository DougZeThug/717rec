/**
 * supabase-js keeps a signed-in session in localStorage under
 * `sb-<first part of the Supabase host>-auth-token`. Its PKCE key ends in
 * `-code-verifier` and its user key in `-user`, so the `$` leaves them out.
 */
const AUTH_TOKEN_KEY = /^sb-.+-auth-token$/;

/**
 * True when this browser holds a saved Supabase session. Synchronous, so it
 * can answer on the first paint, before the auth check has. A saved session
 * can still turn out to be expired; the caller only uses this to choose what
 * to draw while it waits for the real answer.
 */
export const hasStoredAuthSession = (): boolean => {
  try {
    const { localStorage } = window;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && AUTH_TOKEN_KEY.test(key)) return true;
    }
    return false;
  } catch {
    // Storage blocked (a private window, a sandboxed frame): no saved session
    // can be read, so the page draws what a visitor gets.
    return false;
  }
};
