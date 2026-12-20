import { afterEach, describe, expect, it, vi } from 'vitest';

import { uniqueChannelName } from '../realtimeChannelName';

describe('uniqueChannelName', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the readable prefix', () => {
    expect(uniqueChannelName('bracket-matches-b1-7')).toMatch(/^bracket-matches-b1-7-\d+-\d+$/);
  });

  it('gives two calls in the same millisecond different names', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);

    const first = uniqueChannelName('bracket-matches-b1-7');
    const second = uniqueChannelName('bracket-matches-b1-7');

    expect(first).not.toBe(second);
  });
});
