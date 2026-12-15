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
}

function transformBadge(badge: RawBadgeData): TeamBadgeEvent {
  return {
    id: badge.id,
    team_id: badge.team_id,
    badge_type: badge.badge_type,
    season_id: badge.season_id,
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
    .select('id, team_id, badge_type, season_id, awarded_at, metadata, is_active, created_at')
    .eq('team_id', teamId)
    .or(`is_active.eq.true,badge_type.in.(${CHAMPION_BADGE_TYPES.join(',')})`)
    .order('awarded_at', { ascending: false });

  if (error) handleDatabaseError(error, 'Failed to fetch team badges');

  return (data || []).map((badge) => transformBadge(badge));
};

// ─── fetchAllTeamBadges ───────────────────────────────────────────────────────

export const fetchAllTeamBadges = async (): Promise<TeamBadgeEvent[]> => {
  const { data, error } = await supabase
    .from('team_badge_events')
    .select('id, team_id, badge_type, season_id, awarded_at, metadata, is_active, created_at')
    .eq('is_active', true)
    .order('awarded_at', { ascending: false });

  if (error) handleDatabaseError(error, 'Failed to fetch all team badges');

  return (data || []).map((badge) => transformBadge(badge));
};
