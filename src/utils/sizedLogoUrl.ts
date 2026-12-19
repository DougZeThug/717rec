/**
 * A small copy of a team logo, made by Supabase Storage's image service.
 *
 * Logos are uploaded at full size (often 300px or more, 15-45 KB each). A list
 * shows them at 20-40px, so Standings downloaded about 1.2 MB of logos for 51
 * small squares. The render endpoint returns the same image scaled down, in a
 * format the browser accepts (WebP keeps transparency).
 *
 * Only public Storage objects can be resized. Any other address (an outside
 * link, a data: URL, an already-resized URL) comes back unchanged. If the
 * resized copy fails, TeamLogo falls back to the original address.
 *
 * `px` is the drawn size in CSS pixels; the request is for twice that, so the
 * logo stays sharp on phone screens.
 */
const OBJECT_PATH = '/storage/v1/object/public/';
const RENDER_PATH = '/storage/v1/render/image/public/';

export function sizedLogoUrl(url: string, px: number): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (!parsed.hostname.endsWith('.supabase.co') || !parsed.pathname.startsWith(OBJECT_PATH)) {
    return url;
  }
  const side = String(Math.round(px * 2));
  parsed.pathname = RENDER_PATH + parsed.pathname.slice(OBJECT_PATH.length);
  parsed.searchParams.set('width', side);
  parsed.searchParams.set('height', side);
  parsed.searchParams.set('resize', 'contain');
  return parsed.toString();
}
