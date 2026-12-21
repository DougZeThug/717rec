import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { BusinessLogicError } from '@/types/errors';
import { HeroCard } from '@/types/heroCard';
import { handleDatabaseError } from '@/utils/errorHandler';
import { errorLog } from '@/utils/logger';
import { parseHeroCardMetadata } from '@/utils/parseMetadata';

const HERO_CARD_SELECT =
  'id, slug, title, subtitle, body, cta_label, cta_url, background_color, text_color, accent_color, image_url, icon_name, is_visible, sort_order, target_type, target_id, card_type, metadata, created_at, updated_at';

interface TeamData {
  id: string;
  name: string;
  image_url: string | null;
}

interface TeamBasic {
  id: string;
  name: string;
}

/**
 * Parse each row on its own. Bad metadata on one row is a real fault, but it
 * must not take down every other card: one throw in a plain `.map` used to
 * reject the whole list, which blanked the home page section and made the
 * admin tab say "No hero cards yet". The home page logs the bad row and
 * leaves it out; the admin list keeps it, marked for repair.
 */
const parseRow = (row: HeroCard): HeroCard => ({
  ...row,
  metadata: parseHeroCardMetadata(row.metadata, row.card_type),
});

const parseRowsSkippingInvalid = (rows: unknown[]): HeroCard[] =>
  rows.flatMap((row) => {
    try {
      return [parseRow(row as HeroCard)];
    } catch (error) {
      errorLog('Hero card has invalid metadata, skipping it:', (row as HeroCard).id, error);
      return [];
    }
  });

/**
 * The admin list keeps a bad row instead of leaving it out, marked
 * `needs_repair` with its raw metadata. Left out, the admin could not see,
 * fix or delete it, and "Duplicate" could pick its slug and be refused.
 */
const parseRowsMarkingInvalid = (rows: unknown[]): HeroCard[] =>
  rows.map((row) => {
    try {
      return parseRow(row as HeroCard);
    } catch (error) {
      errorLog(
        'Hero card has invalid metadata, marking it for repair:',
        (row as HeroCard).id,
        error
      );
      return { ...(row as HeroCard), needs_repair: true };
    }
  });

export const HeroCardService = {
  parseHeroCardRow: parseRow,

  fetchVisibleHeroCards: async (): Promise<HeroCard[]> => {
    const { data, error } = await supabase
      .from('hero_cards')
      .select(HERO_CARD_SELECT)
      .eq('is_visible', true)
      .order('sort_order', { ascending: true });

    if (error) handleDatabaseError(error, 'Failed to fetch hero cards');
    return parseRowsSkippingInvalid(data ?? []);
  },

  fetchAllHeroCards: async (): Promise<HeroCard[]> => {
    const { data, error } = await supabase
      .from('hero_cards')
      .select(HERO_CARD_SELECT)
      .order('sort_order', { ascending: true });

    if (error) handleDatabaseError(error, 'Failed to fetch all hero cards');
    return parseRowsMarkingInvalid(data ?? []);
  },

  createHeroCard: async (formData: Omit<HeroCard, 'id' | 'created_at' | 'updated_at'>) => {
    // needs_repair is not a column: the insert would be refused with it.
    const { needs_repair: _needsRepair, ...fields } = formData;
    const payload = { ...fields, metadata: fields.metadata as unknown as Json };
    const { data, error } = await supabase.from('hero_cards').insert([payload]).select().single();

    if (error) handleDatabaseError(error, 'Failed to create hero card');
    return data;
  },

  updateHeroCard: async ({ id, ...formData }: Partial<HeroCard> & { id: string }) => {
    // needs_repair is not a column: the update would be refused with it.
    const { metadata, needs_repair: _needsRepair, ...rest } = formData;
    const payload = {
      ...rest,
      ...(metadata !== undefined ? { metadata: metadata as unknown as Json } : {}),
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase
      .from('hero_cards')
      .update(payload)
      .eq('id', id)
      .select()
      .single();

    if (error) handleDatabaseError(error, 'Failed to update hero card');
    return data;
  },

  deleteHeroCard: async (id: string): Promise<void> => {
    const { error } = await supabase.from('hero_cards').delete().eq('id', id);

    if (error) handleDatabaseError(error, 'Failed to delete hero card');
  },

  /**
   * Show or hide one hero card on the home page.
   * @throws {DatabaseError} When the database operation fails
   * @throws {BusinessLogicError} When no row was updated (the card was deleted,
   *   or admin access was removed, so row-level security filtered it out
   *   without an error)
   */
  toggleHeroCardVisibility: async ({
    id,
    is_visible,
  }: {
    id: string;
    is_visible: boolean;
  }): Promise<void> => {
    const { data: updated, error } = await supabase
      .from('hero_cards')
      .update({ is_visible, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id')
      .maybeSingle();

    if (error) handleDatabaseError(error, 'Failed to update hero card visibility');
    if (!updated) {
      throw new BusinessLogicError(
        'Nothing was saved. This hero card may have been deleted, or your admin access may have changed. Refresh the page and try again.'
      );
    }
  },

  fetchChampionTeams: async (championIds: string[]): Promise<TeamData[]> => {
    if (championIds.length === 0) return [];

    const { data, error } = await supabase
      .from('teams')
      .select('id, name, image_url')
      .in('id', championIds);

    if (error) handleDatabaseError(error, 'Failed to fetch champion teams');
    return data ?? [];
  },

  fetchTeamsForChampions: async (hiddenDivisionIds: string[]): Promise<TeamBasic[]> => {
    let query = supabase.from('teams').select('id, name').order('name');
    if (hiddenDivisionIds.length > 0) {
      for (const id of hiddenDivisionIds) {
        query = query.neq('division_id', id);
      }
    }
    const { data, error } = await query;

    if (error) handleDatabaseError(error, 'Failed to fetch teams for champions');
    return data || [];
  },
};
