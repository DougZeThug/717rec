import { describe, expect, it } from 'vitest';

import { isScoreholioUrl, normalizeScoreholioUrl, parseCourtUrls } from '../scoreholioUrl';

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
    expect(isScoreholioUrl('javascript:alert(1)')).toBe(false);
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
