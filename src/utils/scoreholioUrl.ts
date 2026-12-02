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
  if (url.username || url.password || url.port) return false;
  // Same as the database CHECK: the base host or one subdomain level.
  return /^([a-z0-9-]+\.)?scoreholio\.com$/.test(url.hostname.toLowerCase());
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
  overlayGameId?: string | null;
  overlayCourts?: number[];
}

/** True when there is at least one link to show. */
export const hasLinkContent = (s: LiveLinks): boolean =>
  Boolean(s.dashboardUrl || s.bracketUrl || s.courtUrls.length > 0);

export const hasLiveContent = (s: LiveLinks): boolean =>
  Boolean(
    s.dashboardUrl ||
    s.bracketUrl ||
    s.courtUrls.length > 0 ||
    (s.overlayGameId && (s.overlayCourts?.length ?? 0) > 0)
  );

export interface LiveDraft {
  enabled: boolean;
  title: string;
  dashboardUrl: string;
  bracketUrl: string;
  courtUrls: string;
  overlayGameId: string;
  overlayCourts: string;
}

/** Scoreholio tournament ID: letters, numbers, - and _ only. */
export const normalizeOverlayGameId = (value: string): string | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(trimmed)) {
    throw new Error('Tournament ID may only use letters, numbers, - and _.');
  }
  return trimmed;
};

/** "1, 2, 3" -> [1, 2, 3]. Throws a plain message for a bad court number. */
export const parseOverlayCourts = (value: string): number[] => {
  const parts = value.split(/[\s,]+/).filter(Boolean);
  const courts = parts.map((part) => {
    const court = Number(part);
    if (!Number.isInteger(court) || court < 1 || court > 999) {
      throw new Error(`Court number "${part}" is not valid. Use whole numbers like 1, 2, 3.`);
    }
    return court;
  });
  if (courts.length > 32) throw new Error('Use 32 courts or fewer.');
  return [...new Set(courts)];
};

/** Overlay-only keys start with sh_ovl_. Read/write and read-only keys must never be pasted. */
export const normalizeOverlayKey = (value: string): string | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^sh_ovl_[A-Za-z0-9_-]+$/.test(trimmed)) {
    throw new Error(
      'Use the Overlay key (it starts with sh_ovl_). Never paste a read or read/write key.'
    );
  }
  return trimmed;
};

/** Turns the admin form into saved values. Throws a plain message for a bad link. */
const buildInput = (draft: LiveDraft) => ({
  enabled: draft.enabled,
  title: draft.title,
  dashboardUrl: normalizeScoreholioUrl(draft.dashboardUrl, 'Dashboard link'),
  bracketUrl: normalizeScoreholioUrl(draft.bracketUrl, 'Bracket link'),
  courtUrls: draft.courtUrls
    .split('\n')
    .map((line, i) => normalizeScoreholioUrl(line, `Court widget link ${i + 1}`))
    .filter((v): v is string => v !== null),
  overlayGameId: normalizeOverlayGameId(draft.overlayGameId),
  overlayCourts: parseOverlayCourts(draft.overlayCourts),
});

export const draftToInput = (draft: LiveDraft) => {
  const courtLines = draft.courtUrls.split('\n').filter((line) => line.trim());
  if (courtLines.length > 32) throw new Error('Use 32 court widget links or fewer.');
  return buildInput(draft);
};

/** Scoreholio allows up to 4 courts per subscription. */
const MAX_COURTS_PER_SUB = 4;

export const chunkCourts = (courts: number[]): number[][] => {
  const out: number[][] = [];
  for (let i = 0; i < courts.length; i += MAX_COURTS_PER_SUB) {
    out.push(courts.slice(i, i + MAX_COURTS_PER_SUB));
  }
  return out;
};
