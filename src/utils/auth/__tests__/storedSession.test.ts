import { afterEach, describe, expect, it, vi } from 'vitest';

import { hasStoredAuthSession } from '../storedSession';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('hasStoredAuthSession', () => {
  it('is false with nothing saved', () => {
    localStorage.setItem('theme', 'dark');

    expect(hasStoredAuthSession()).toBe(false);
  });

  it('finds the supabase-js session key', () => {
    localStorage.setItem('sb-wcitdamvochthvxvtxyb-auth-token', '{}');

    expect(hasStoredAuthSession()).toBe(true);
  });

  it('ignores the PKCE code verifier and the user key', () => {
    localStorage.setItem('sb-wcitdamvochthvxvtxyb-auth-token-code-verifier', '"x"');
    localStorage.setItem('sb-wcitdamvochthvxvtxyb-auth-token-user', '{}');

    expect(hasStoredAuthSession()).toBe(false);
  });

  it('is false when storage cannot be read', () => {
    vi.spyOn(Storage.prototype, 'key').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    localStorage.setItem('sb-wcitdamvochthvxvtxyb-auth-token', '{}');

    expect(hasStoredAuthSession()).toBe(false);
  });
});
