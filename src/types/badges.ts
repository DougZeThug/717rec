import { LucideIcon } from 'lucide-react';

import { Enums, Json } from '@/integrations/supabase/types';

/** The `badge_type` enum from the database. One source: the generated types. */
export type BadgeType = Enums<'badge_type'>;

export interface TeamBadgeEvent {
  id: string;
  team_id: string;
  badge_type: BadgeType;
  season_id: string | null;
  awarded_at: string;
  metadata: Json;
  is_active: boolean;
  created_at: string;
}

export interface BadgeConfig {
  type: BadgeType;
  name: string;
  description: string;
  icon: LucideIcon;
  gradient: string;
  bgColor: string;
  textColor: string;
  isPermanent: boolean;
  category: 'championship' | 'performance' | 'streak';
}

/**
 * Strongly-typed badge metadata for different badge types
 */
export interface ChampionshipBadgeMetadata {
  season_name: string;
  division_name: string;
  playoff_wins?: number;
  playoff_losses?: number;
}
