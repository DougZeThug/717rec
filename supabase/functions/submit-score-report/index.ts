import { serve } from 'https://deno.land/std@0.190.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { z } from 'https://esm.sh/zod@3.23.8';

import {
  checkRateLimit as defaultCheckRateLimit,
  getTrustedClientIp,
  hashIp,
} from '../_shared/rateLimit.ts';
import { SECURITY_HEADERS } from '../_shared/securityHeaders.ts';

type RateLimitFn = typeof defaultCheckRateLimit;

// Test seam — overridable from tests via setRateLimiter().
let rateLimiterImpl: RateLimitFn = defaultCheckRateLimit;
export function setRateLimiter(fn: RateLimitFn | null): void {
  rateLimiterImpl = fn ?? defaultCheckRateLimit;
}

const ALLOWED_ORIGINS = new Set<string>([
  'https://717rec.app',
  'https://717rec.lovable.app',
  'https://id-preview--71485458-eece-4db2-a818-0dbc3e38e42e.lovable.app',
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:8080',
]);

function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const headers: Record<string, string> = {
    ...SECURITY_HEADERS,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
  if (ALLOWED_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

const PayloadSchema = z
  .object({
    match_id: z.string().uuid(),
    submitter_name: z.string().trim().min(1).max(120),
    submitter_team: z.string().trim().max(120).optional().nullable(),
    message: z.string().trim().min(1).max(2000),
    website: z.string().max(500).optional(), // honeypot
  })
  .strict();

const RATE_LIMIT_WINDOW_SECONDS = 10 * 60;
// One address can be many people: a home, a workplace, a phone company. The
// Pending Scores card lists at most ten matches, both teams can report each
// one, and a retry counts too.
const RATE_LIMIT_MAX = 30;
const ENDPOINT_KEY = 'submit-score-report';

function jsonResponse(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

// Service-role client. Built per request so the env is read at request time.
function createAdminClient() {
  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
}
type SupabaseAdmin = ReturnType<typeof createAdminClient>;
type ReportPayload = z.infer<typeof PayloadSchema>;

type ParsedPayload = { ok: true; payload: ReportPayload } | { ok: false; response: Response };

async function parseReportPayload(
  req: Request,
  cors: Record<string, string>
): Promise<ParsedPayload> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { ok: false, response: jsonResponse({ error: 'Invalid JSON body' }, 400, cors) };
  }

  const parsed = PayloadSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      response: jsonResponse(
        { error: 'Invalid request', issues: parsed.error.flatten().fieldErrors },
        400,
        cors
      ),
    };
  }
  return { ok: true, payload: parsed.data };
}

const RequestIdSchema = z.string().uuid();

/**
 * The app's id for one report, the same on every retry. Null when absent or not
 * a uuid. It is in the address, not the body: the body schema refuses unknown
 * fields, and the app and this function go live at different times.
 */
function readRequestId(req: Request): string | null {
  const parsed = RequestIdSchema.safeParse(new URL(req.url).searchParams.get('request_id'));
  return parsed.success ? parsed.data : null;
}

/**
 * The row id for a report, made from the request id and what was typed. A retry
 * gives the same id; the same request id with other text gives another one. The
 * caller never picks a row id directly.
 */
async function deriveReportId(requestId: string, payload: ReportPayload): Promise<string> {
  const source = JSON.stringify([
    requestId,
    payload.match_id,
    payload.submitter_name,
    payload.submitter_team ?? null,
    payload.message,
  ]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
  const bytes = new Uint8Array(digest).slice(0, 16);
  // The version (8, custom) and variant bits of a valid uuid.
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

function isHoneypotFilled(payload: ReportPayload): boolean {
  return (payload.website?.trim().length ?? 0) > 0;
}

interface MatchNow {
  iscompleted: boolean | null;
  /** When it starts. */
  date: string | null;
}

/** The match as it is now, or the Response to send back when it is missing or cannot be read. */
async function fetchMatch(
  supabase: SupabaseAdmin,
  matchId: string,
  cors: Record<string, string>
): Promise<MatchNow | Response> {
  const { data: match, error: matchError } = await supabase
    .from('matches')
    .select('iscompleted, date')
    .eq('id', matchId)
    .maybeSingle();
  if (matchError) {
    console.error('[ScoreReport] match lookup error:', matchError);
    return jsonResponse({ error: 'Failed to verify match' }, 500, cors);
  }
  if (!match) {
    return jsonResponse({ error: 'Match not found' }, 404, cors);
  }
  return match as MatchNow;
}

/**
 * Why this match takes no new report now, or null. The app asks the same just
 * before it sends (src/utils/liveScoring/reportGate.ts); this catches a change in
 * the moment between. `matches` has no status column, so a postponed match is one
 * with a new date still to come, and a canceled one is gone.
 */
function readRefusal(match: MatchNow): string | null {
  if (match.iscompleted === true) return 'This match has an official result now.';
  if (match.date && Date.parse(match.date) > Date.now()) {
    return 'This match moved to a later date.';
  }
  return null;
}

/** A retry of a report that was stored already, reviewed or not. Null: the read failed. */
async function isAlreadyStored(supabase: SupabaseAdmin, reportId: string): Promise<boolean | null> {
  const { data, error } = await supabase
    .from('score_submissions')
    .select('id')
    .eq('id', reportId)
    .maybeSingle();
  if (error) {
    console.warn('[ScoreReport] retry lookup error:', error);
    return null;
  }
  return Boolean(data);
}

interface VerifiedSubmitter {
  user_id: string | null;
  team_id: string | null;
  is_verified: boolean;
  verifiedName: string | null;
  verifiedTeam: string | null;
}

async function lookupProfileName(supabase: SupabaseAdmin, userId: string): Promise<string | null> {
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, username, full_name')
    .eq('id', userId)
    .maybeSingle();
  return (profile?.full_name as string | null) || (profile?.username as string | null) || null;
}

async function lookupApprovedTeam(
  supabase: SupabaseAdmin,
  userId: string
): Promise<{ team_id: string | null; name: string | null }> {
  const { data: membership } = await supabase
    .from('team_memberships')
    .select('team_id, is_approved, team:teams(id, name)')
    .eq('user_id', userId)
    .eq('is_approved', true)
    .maybeSingle();
  if (!membership?.team_id) return { team_id: null, name: null };

  const team = (membership as { team?: { name?: string } }).team;
  return { team_id: membership.team_id as string, name: team?.name ?? null };
}

/**
 * If signed in, prefer the verified name/team and record user/team for the
 * audit trail. Best effort: any failure is logged and the report is saved as
 * an unverified one.
 */
async function resolveVerifiedSubmitter(
  supabase: SupabaseAdmin,
  authHeader: string | null
): Promise<VerifiedSubmitter> {
  const result: VerifiedSubmitter = {
    user_id: null,
    team_id: null,
    is_verified: false,
    verifiedName: null,
    verifiedTeam: null,
  };
  if (!authHeader?.startsWith('Bearer ')) return result;

  const token = authHeader.slice('Bearer '.length);
  try {
    const { data: userData } = await supabase.auth.getUser(token);
    const userId = userData?.user?.id;
    if (!userId) return result;

    result.user_id = userId;
    result.is_verified = true;
    result.verifiedName = await lookupProfileName(supabase, userId);

    const team = await lookupApprovedTeam(supabase, userId);
    result.team_id = team.team_id;
    result.verifiedTeam = team.name;
  } catch (err) {
    console.warn('[ScoreReport] user verification failed:', err);
  }
  return result;
}

/**
 * Dedupe pre-check: an identical pending report for the same match already
 * exists (e.g. double-tap). A lookup error is only logged; the insert goes on.
 */
async function hasPendingDuplicate(
  supabase: SupabaseAdmin,
  payload: ReportPayload,
  submitterName: string
): Promise<boolean> {
  const { data: existing, error: dedupeError } = await supabase
    .from('score_submissions')
    .select('id')
    .eq('match_id', payload.match_id)
    .eq('status', 'pending')
    .eq('message', payload.message)
    .eq('submitter_name', submitterName)
    .limit(1)
    .maybeSingle();
  if (dedupeError) {
    console.warn('[ScoreReport] dedupe pre-check error:', dedupeError);
  }
  return Boolean(existing);
}

async function saveReport(
  supabase: SupabaseAdmin,
  insertRow: Record<string, unknown>
): Promise<'saved' | 'duplicate' | 'failed'> {
  const { error: insertError } = await supabase.from('score_submissions').insert(insertRow);
  if (!insertError) return 'saved';

  // 23505 = unique_violation. Two ways: the partial unique index caught a racing
  // duplicate between the pre-check and the insert, or the row id is taken: a
  // retry of a report already saved, even one an admin has since reviewed. Same
  // friendly response.
  if ((insertError as { code?: string }).code === '23505') return 'duplicate';

  console.error('[ScoreReport] insert error:', insertError);
  return 'failed';
}

async function handleRequest(req: Request): Promise<Response> {
  const corsHeaders = buildCorsHeaders(req);

  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);

  const ip = getTrustedClientIp(req);
  const ipHash = await hashIp(ip);

  const supabase = createAdminClient();

  const rl = await rateLimiterImpl(supabase, {
    endpoint: ENDPOINT_KEY,
    ipHash,
    windowSeconds: RATE_LIMIT_WINDOW_SECONDS,
    maxHits: RATE_LIMIT_MAX,
  });
  if (rl.error) console.warn('[ScoreReport] rate-limit error:', rl.error);
  if (!rl.allowed) {
    return jsonResponse({ error: 'Too many requests. Please try again later.' }, 429, corsHeaders);
  }

  const parsed = await parseReportPayload(req, corsHeaders);
  if (!parsed.ok) return parsed.response;
  const payload = parsed.payload;

  // Honeypot: silently accept
  if (isHoneypotFilled(payload)) {
    return jsonResponse({ success: true }, 200, corsHeaders);
  }

  const match = await fetchMatch(supabase, payload.match_id, corsHeaders);
  if (match instanceof Response) return match;

  const submitter = await resolveVerifiedSubmitter(supabase, req.headers.get('Authorization'));

  const requestId = readRequestId(req);
  const reportId = requestId ? await deriveReportId(requestId, payload) : null;
  const insertRow = {
    // No request id (an older app): leave the id out, so the database makes one.
    ...(reportId ? { id: reportId } : {}),
    match_id: payload.match_id,
    submitter_name: submitter.verifiedName ?? payload.submitter_name,
    submitter_team: submitter.verifiedTeam ?? payload.submitter_team ?? null,
    message: payload.message,
    user_id: submitter.user_id,
    team_id: submitter.team_id,
    is_verified: submitter.is_verified,
  };

  // Treat a duplicate as success without inserting a second row and without
  // leaking whether one exists to unrelated callers — the response shape
  // mirrors a fresh submission.
  if (await hasPendingDuplicate(supabase, payload, insertRow.submitter_name)) {
    return jsonResponse({ success: true, duplicate: true }, 200, corsHeaders);
  }

  // After the duplicate check: the retry of a report that arrived is still a success.
  const refusal = readRefusal(match);
  if (refusal) {
    const isStored = reportId ? await isAlreadyStored(supabase, reportId) : false;
    if (isStored) return jsonResponse({ success: true, duplicate: true }, 200, corsHeaders);
    // An earlier send may have arrived. No `error` words: the app then says that it
    // could not confirm the report, and the next tap asks again.
    if (isStored === null) return jsonResponse({ unconfirmed: true }, 503, corsHeaders);
    return jsonResponse({ error: refusal }, 409, corsHeaders);
  }

  const outcome = await saveReport(supabase, insertRow);
  if (outcome === 'duplicate') {
    return jsonResponse({ success: true, duplicate: true }, 200, corsHeaders);
  }
  if (outcome === 'failed') {
    return jsonResponse({ error: 'Failed to save score report' }, 500, corsHeaders);
  }

  return jsonResponse({ success: true }, 200, corsHeaders);
}

export { handleRequest };

serve(async (req: Request) => {
  try {
    return await handleRequest(req);
  } catch (error) {
    console.error('[ScoreReport] Error:', error);
    const corsHeaders = buildCorsHeaders(req);
    return jsonResponse({ error: 'Failed to process request' }, 500, corsHeaders);
  }
});
