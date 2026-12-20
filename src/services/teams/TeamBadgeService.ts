import { supabase } from '@/integrations/supabase/client';
import { Json } from '@/integrations/supabase/types';
import { BadgeType, TeamBadgeEvent } from '@/types/badges';
import { handleDatabaseError } from '@/utils/errorHandler';

// ─── Internal helpers ─────────────────────────────────────────────────────────

interface RawBadgeData {
  id: string;
  team_id: string;
  badge_type: BadgeType;
  season_id: string | null;
  awarded_at: string;
  metadata: Json;
  is_active: boolean;
  created_at: string;
  seasons: { start_date: string | null; name: string | null } | null;
}

/**
 * The badge columns plus its season's start date (the seal order) and name
 * (the season each seal names, so two titles of one kind tell apart).
 */
const BADGE_COLUMNS =
  'id, team_id, badge_type, season_id, awarded_at, metadata, is_active, created_at, seasons(start_date, name)';

function transformBadge(badge: RawBadgeData): TeamBadgeEvent {
  return {
    id: badge.id,
    team_id: badge.team_id,
    badge_type: badge.badge_type,
    season_id: badge.season_id,
    season_start_date: badge.seasons?.start_date ?? null,
    season_name: badge.seasons?.name ?? null,
    awarded_at: badge.awarded_at,
    metadata: badge.metadata || {},
    is_active: badge.is_active,
    created_at: badge.created_at,
  };
}

// ─── fetchTeamBadges ──────────────────────────────────────────────────────────

/**
 * Championship badges a team keeps for good. Older title badges are stored as
 * inactive, but a team's trophy case shows every title it has won (Doug,
 * 2026-12-15), so the team's own list reads them whatever their active flag.
 */
const CHAMPION_BADGE_TYPES: readonly BadgeType[] = [
  'recreational_champion',
  'intermediate_champion',
  'competitive_champion',
];

/** One team's badges: the active ones plus every championship it has won. */
export const fetchTeamBadges = async (teamId: string): Promise<TeamBadgeEvent[]> => {
  const { data, error } = await supabase
    .from('team_badge_events')
    .select(BADGE_COLUMNS)
    .eq('team_id', teamId)
    .or(`is_active.eq.true,badge_type.in.(${CHAMPION_BADGE_TYPES.join(',')})`)
    .order('awarded_at', { ascending: false });

  if (error) handleDatabaseError(error, 'Failed to fetch team badges');

  return (data || []).map((badge) => transformBadge(badge));
};

// ─── fetchAllTeamBadges ───────────────────────────────────────────────────────

/**
 * Every team's badges in one request, for the standings tables and the home
 * page's Top Teams. Same rule as fetchTeamBadges: the active ones plus every
 * championship, so a team shows the same titles on every screen.
 */
export const fetchAllTeamBadges = async (): Promise<TeamBadgeEvent[]> => {
  const { data, error } = await supabase
    .from('team_badge_events')
    .select(BADGE_COLUMNS)
    .or(`is_active.eq.true,badge_type.in.(${CHAMPION_BADGE_TYPES.join(',')})`)
    .order('awarded_at', { ascending: false });

  if (error) handleDatabaseError(error, 'Failed to fetch all team badges');

  return (data || []).map((badge) => transformBadge(badge));
};
