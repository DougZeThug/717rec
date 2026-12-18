import { describe, expect, it } from 'vitest';

import { sizedLogoUrl } from '../sizedLogoUrl';

const OBJECT = 'https://abc.supabase.co/storage/v1/object/public/teams/teams/t1/logo.webp';

describe('sizedLogoUrl', () => {
  it('asks Storage for a copy twice the drawn size, kept whole (contain)', () => {
    expect(sizedLogoUrl(OBJECT, 32)).toBe(
      'https://abc.supabase.co/storage/v1/render/image/public/teams/teams/t1/logo.webp?width=64&height=64&resize=contain'
    );
  });

  it('keeps a query string the address already had', () => {
    expect(sizedLogoUrl(`${OBJECT}?v=2`, 20)).toContain('?v=2&width=40&height=40&resize=contain');
  });

  it.each([
    ['an outside link', 'https://example.com/logo.png'],
    ['a private Storage object', 'https://abc.supabase.co/storage/v1/object/sign/teams/a.png'],
    ['an already resized copy', 'https://abc.supabase.co/storage/v1/render/image/public/a.png'],
    ['a path', '/logo.png'],
    ['a data URL', 'data:image/png;base64,AAAA'],
    ['text that is not an address', 'not a url'],
  ])('leaves %s alone', (_case, url) => {
    expect(sizedLogoUrl(url, 32)).toBe(url);
  });
});
