import { SECURITY_HEADERS } from '../_shared/securityHeaders.ts';

/**
 * GET /recap-image/<season-slug>/week-<n>-<uuid>.png
 *
 * The preview image of a shared /recap/... link. The recap-graphics bucket is
 * private, and a social crawler cannot send a key, so this reads the file for it.
 *
 * Open to everyone on purpose. It uses the publishable key, never the service
 * role, so the storage rule "Anyone can view recap graphics" decides: only the
 * graphic of a published recap comes back. A draft or an unknown name is a 404.
 */

// The names uploadRecapGraphic (src/utils/imageUpload.ts) writes, and nothing else.
const GRAPHIC_PATH =
  /\/recap-image\/([a-z0-9-]{1,80}\/week-\d{1,2}-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.png)$/;

const plain = (body: string, status: number, extra: Record<string, string> = {}): Response =>
  new Response(body, {
    status,
    headers: { ...SECURITY_HEADERS, 'Cache-Control': 'no-store', ...extra },
  });

export async function handleRequest(req: Request): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return plain('Method not allowed', 405, { Allow: 'GET, HEAD' });
  }

  const path = GRAPHIC_PATH.exec(new URL(req.url).pathname)?.[1];
  if (!path) return plain('Not found', 404);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !anonKey) {
    console.error('recap-image: SUPABASE_URL or SUPABASE_ANON_KEY is not set');
    return plain('Unavailable', 500);
  }

  try {
    const file = await fetch(
      `${supabaseUrl}/storage/v1/object/authenticated/recap-graphics/${path}`,
      {
        headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!file.ok) {
      await file.body?.cancel();
      // Storage answers 400 or 404 for "missing" and for "not allowed" alike.
      if (file.status < 500) return plain('Not found', 404);
      console.error(`recap-image: storage answered ${file.status}`);
      return plain('Unavailable', 502);
    }

    if (req.method === 'HEAD') await file.body?.cancel();
    return new Response(req.method === 'HEAD' ? null : file.body, {
      headers: {
        ...SECURITY_HEADERS,
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (error) {
    console.error('recap-image: could not read the graphic', error);
    return plain('Unavailable', 502);
  }
}

if (import.meta.main) Deno.serve(handleRequest);
