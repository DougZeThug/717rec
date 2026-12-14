import { describe, expect, it } from 'vitest';

import {
  getLogoStatus,
  getStatusColor,
  getStatusDotClass,
  getStatusLabel,
} from '../logoStatusUtils';

describe('getLogoStatus', () => {
  it('returns missing for null', () => {
    expect(getLogoStatus(null)).toBe('missing');
  });

  it('returns missing for undefined', () => {
    const url: string | null | undefined = undefined;
    expect(getLogoStatus(url)).toBe('missing');
  });

  it('returns missing for empty string', () => {
    expect(getLogoStatus('')).toBe('missing');
  });

  it('returns optimized for a WebP in the /teams/teams/ path', () => {
    expect(getLogoStatus('https://example.com/teams/teams/abc/logo.webp')).toBe('optimized');
  });

  it('returns legacy for a non-WebP URL', () => {
    expect(getLogoStatus('https://example.com/teams/logo.png')).toBe('legacy');
  });

  it('returns legacy for a WebP outside /teams/teams/ path', () => {
    expect(getLogoStatus('https://example.com/other/logo.webp')).toBe('legacy');
  });
});

describe('getStatusColor', () => {
  it('returns green for optimized', () => {
    expect(getStatusColor('optimized')).toBe('text-green-500');
  });

  it('returns yellow for legacy', () => {
    expect(getStatusColor('legacy')).toBe('text-yellow-500');
  });

  it('returns red for missing', () => {
    expect(getStatusColor('missing')).toBe('text-red-500');
  });
});

describe('unknown logo status', () => {
  it('throws instead of guessing a colour, label or dot', () => {
    expect(() => getStatusColor('bogus' as never)).toThrow('Unhandled logo status: bogus');
    expect(() => getStatusLabel('bogus' as never)).toThrow('Unhandled logo status: bogus');
    expect(() => getStatusDotClass('bogus' as never)).toThrow('Unhandled logo status: bogus');
  });
});

describe('getStatusLabel', () => {
  it('returns Optimized', () => expect(getStatusLabel('optimized')).toBe('Optimized'));
  it('returns Needs Update', () => expect(getStatusLabel('legacy')).toBe('Needs Update'));
  it('returns Missing', () => expect(getStatusLabel('missing')).toBe('Missing'));
});

describe('getStatusDotClass', () => {
  it('returns a green fill for optimized', () =>
    expect(getStatusDotClass('optimized')).toBe('bg-green-600'));
  it('returns an amber fill for legacy', () =>
    expect(getStatusDotClass('legacy')).toBe('bg-amber-500'));
  it('returns a red fill for missing', () =>
    expect(getStatusDotClass('missing')).toBe('bg-destructive'));
});
