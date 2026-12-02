/**
 * Scoreholio link rules for the Live Blind Draw page.
 * Only https links on scoreholio.com (or a subdomain) may be shown in a frame.
 * The database has the same rule as a CHECK constraint.
 */
export const isScoreholioUrl = (value: string): boolean => {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return host === 'scoreholio.com' || host.endsWith('.scoreholio.com');
};

/** Empty text means "no link". Throws a plain-language message for a bad link. */
export const normalizeScoreholioUrl = (value: string, fieldLabel: string): string | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!isScoreholioUrl(trimmed)) {
    throw new Error(`${fieldLabel} must be an https link on scoreholio.com.`);
  }
  // Match the database rule exactly: https://host/...
  const url = new URL(trimmed);
  return url.pathname === '' ? `${url.origin}/` : url.toString();
};

export const parseCourtUrls = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((v): v is string => typeof v === 'string' && isScoreholioUrl(v))
    : [];

export interface LiveLinks {
  dashboardUrl: string | null;
  bracketUrl: string | null;
  courtUrls: string[];
}

/** True when there is at least one link to show. */
export const hasLiveContent = (s: LiveLinks): boolean =>
  Boolean(s.dashboardUrl || s.bracketUrl || s.courtUrls.length > 0);

export interface LiveDraft {
  enabled: boolean;
  title: string;
  dashboardUrl: string;
  bracketUrl: string;
  courtUrls: string;
}

/** Turns the admin form into saved values. Throws a plain message for a bad link. */
export const draftToInput = (draft: LiveDraft) => ({
  enabled: draft.enabled,
  title: draft.title,
  dashboardUrl: normalizeScoreholioUrl(draft.dashboardUrl, 'Dashboard link'),
  bracketUrl: normalizeScoreholioUrl(draft.bracketUrl, 'Bracket link'),
  courtUrls: draft.courtUrls
    .split('\n')
    .map((line, i) => normalizeScoreholioUrl(line, `Court widget link ${i + 1}`))
    .filter((v): v is string => v !== null),
});
