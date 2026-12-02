import { describe, expect, it } from 'vitest';

import {
  chunkCourts,
  isScoreholioUrl,
  normalizeOverlayKey,
  normalizeScoreholioUrl,
  parseCourtUrls,
  parseOverlayCourts,
} from '../scoreholioUrl';

describe('scoreholio link rules', () => {
  it('accepts an https Scoreholio app link', () => {
    expect(isScoreholioUrl('https://app.scoreholio.com/overlay?account=a&court=1')).toBe(true);
  });
  it('rejects plain http', () => {
    expect(isScoreholioUrl('http://app.scoreholio.com/x')).toBe(false);
  });
  it('rejects look-alike hosts', () => {
    expect(isScoreholioUrl('https://scoreholio.com.evil.io/x')).toBe(false);
    expect(isScoreholioUrl('https://evilscoreholio.com/x')).toBe(false);
  });
  it('rejects javascript links', () => {
    expect(isScoreholioUrl(['javascript', 'alert(1)'].join(':'))).toBe(false);
  });
  it('treats empty text as no link', () => {
    expect(normalizeScoreholioUrl('  ', 'Dashboard link')).toBeNull();
  });
  it('throws a plain message for a bad link', () => {
    expect(() => normalizeScoreholioUrl('https://example.com', 'Dashboard link')).toThrow(
      'Dashboard link must be an https link on scoreholio.com.'
    );
  });
  it('drops bad court links read from the database', () => {
    expect(parseCourtUrls(['https://app.scoreholio.com/a', 'https://x.com', 3])).toEqual([
      'https://app.scoreholio.com/a',
    ]);
  });
});

describe('scoreholio overlay rules', () => {
  it('accepts only overlay keys (sh_ovl_)', () => {
    expect(normalizeOverlayKey(' sh_ovl_abc123 ')).toBe('sh_ovl_abc123');
    expect(() => normalizeOverlayKey('sh_live_abc123')).toThrow(/Overlay key/);
  });
  it('parses court numbers and rejects bad ones', () => {
    expect(parseOverlayCourts('1, 2 3,2')).toEqual([1, 2, 3]);
    expect(() => parseOverlayCourts('1, x')).toThrow(/not valid/);
  });
  it('sends at most 4 courts per Scoreholio subscription', () => {
    expect(chunkCourts([1, 2, 3, 4, 5, 6])).toEqual([
      [1, 2, 3, 4],
      [5, 6],
    ]);
  });
});

describe('scoreholioUrl extra cases', () => {
  it('rejects text that is not a link', async () => {
    const { isScoreholioUrl } = await import('../scoreholioUrl');
    expect(isScoreholioUrl('not a link')).toBe(false);
  });

  it('returns a clean https link for a good Scoreholio link', async () => {
    const { normalizeScoreholioUrl } = await import('../scoreholioUrl');
    expect(normalizeScoreholioUrl('  https://app.scoreholio.com/t/1  ', 'Link')).toBe(
      'https://app.scoreholio.com/t/1'
    );
    expect(normalizeScoreholioUrl('', 'Link')).toBeNull();
  });

  it('refuses a tournament ID with bad characters', async () => {
    const { draftToInput } = await import('../scoreholioUrl');
    expect(() =>
      draftToInput({
        enabled: true,
        title: 'T',
        dashboardUrl: '',
        bracketUrl: '',
        courtUrls: '',
        overlayGameId: 'bad id!',
        overlayCourts: '1',
      })
    ).toThrow('Tournament ID may only use letters, numbers, - and _.');
  });
});
