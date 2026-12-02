import { supabase } from '@/integrations/supabase/client';
import { ensureFound, handleDatabaseError } from '@/utils/errorHandler';
import { parseCourtUrls } from '@/utils/scoreholioUrl';

export interface ScoreholioLiveSettings {
  id: string;
  enabled: boolean;
  title: string;
  dashboardUrl: string | null;
  bracketUrl: string | null;
  courtUrls: string[];
  overlayGameId: string | null;
  overlayCourts: number[];
  updatedAt: string;
}

export interface ScoreholioLiveSettingsInput {
  id: string;
  enabled: boolean;
  title: string;
  dashboardUrl: string | null;
  bracketUrl: string | null;
  courtUrls: string[];
  overlayGameId: string | null;
  overlayCourts: number[];
}

const COLUMNS =
  'id, enabled, title, dashboard_url, bracket_url, court_urls, overlay_game_id, overlay_courts, updated_at';

interface SettingsRow {
  id: string;
  enabled: boolean;
  title: string;
  dashboard_url: string | null;
  bracket_url: string | null;
  court_urls: unknown;
  overlay_game_id: string | null;
  overlay_courts: number[] | null;
  updated_at: string;
}

const toSettings = (row: SettingsRow): ScoreholioLiveSettings => ({
  id: row.id,
  enabled: row.enabled,
  title: row.title,
  dashboardUrl: row.dashboard_url,
  bracketUrl: row.bracket_url,
  courtUrls: parseCourtUrls(row.court_urls),
  overlayGameId: row.overlay_game_id,
  overlayCourts: row.overlay_courts ?? [],
  updatedAt: row.updated_at,
});

export const ScoreholioLiveService = {
  /**
   * Public read. Returns null when the page is off (row-level security hides
   * the row from non-admins) — that is "no live draw", not an error.
   */
  fetchSettings: async (): Promise<ScoreholioLiveSettings | null> => {
    const { data, error } = await supabase
      .from('scoreholio_live_settings')
      .select(COLUMNS)
      .limit(1)
      .maybeSingle();
    if (error) handleDatabaseError(error, 'Failed to load live blind draw settings');
    return data ? toSettings(data) : null;
  },

  updateSettings: async (input: ScoreholioLiveSettingsInput): Promise<ScoreholioLiveSettings> => {
    const { data, error } = await supabase
      .from('scoreholio_live_settings')
      .update({
        enabled: input.enabled,
        title: input.title.trim() || 'Live Blind Draw',
        dashboard_url: input.dashboardUrl,
        bracket_url: input.bracketUrl,
        court_urls: input.courtUrls,
        overlay_game_id: input.overlayGameId,
        overlay_courts: input.overlayCourts,
      })
      .eq('id', input.id)
      .select(COLUMNS)
      .maybeSingle();
    if (error) handleDatabaseError(error, 'Failed to save live blind draw settings');
    return toSettings(ensureFound(data, 'ScoreholioLiveSettings', input.id));
  },

  /**
   * Public read of the overlay-only key (sh_ovl_). Scoreholio documents these
   * keys as safe in web pages. RLS returns it only while the live page is on.
   */
  fetchPublicOverlayKey: async (): Promise<string | null> => {
    const { data, error } = await supabase
      .from('scoreholio_overlay_key')
      .select('overlay_key')
      .limit(1)
      .maybeSingle();
    if (error) handleDatabaseError(error, 'Failed to load Scoreholio overlay key');
    return data?.overlay_key ?? null;
  },

  /** Admin only. */
  fetchOverlayKey: async (): Promise<{ id: string; overlayKey: string | null } | null> => {
    const { data, error } = await supabase
      .from('scoreholio_overlay_key')
      .select('id, overlay_key')
      .limit(1)
      .maybeSingle();
    if (error) handleDatabaseError(error, 'Failed to load Scoreholio overlay key');
    return data ? { id: data.id, overlayKey: data.overlay_key } : null;
  },

  updateOverlayKey: async (id: string, overlayKey: string | null): Promise<void> => {
    const { data, error } = await supabase
      .from('scoreholio_overlay_key')
      .update({ overlay_key: overlayKey?.trim() || null })
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (error) handleDatabaseError(error, 'Failed to save Scoreholio overlay key');
    ensureFound(data, 'ScoreholioOverlayKey', id);
  },
};
