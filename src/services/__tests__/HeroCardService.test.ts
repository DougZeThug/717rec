import { afterEach, describe, expect, it, vi } from 'vitest';

import { BusinessLogicError, DatabaseError, ValidationError } from '@/types/errors';
import type { HeroCard } from '@/types/heroCard';

const mockFrom = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => mockFrom(table) },
}));

const mockErrorLog = vi.fn();
vi.mock('@/utils/logger', () => ({
  errorLog: (...args: unknown[]) => mockErrorLog(...args),
}));

import { HeroCardService } from '../HeroCardService';

const pgError = { message: 'failed', code: '42P01', details: null, hint: null };

afterEach(() => vi.resetAllMocks());

describe('HeroCardService.toggleHeroCardVisibility', () => {
  it('updates the visibility of the chosen card', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: { id: 'card-1' }, error: null });
    const select = vi.fn(() => ({ maybeSingle }));
    const eq = vi.fn(() => ({ select }));
    const update = vi.fn(() => ({ eq }));
    mockFrom.mockReturnValue({ update });

    await HeroCardService.toggleHeroCardVisibility({ id: 'card-1', is_visible: false });

    expect(mockFrom).toHaveBeenCalledWith('hero_cards');
    expect(update).toHaveBeenCalledWith({
      is_visible: false,
      updated_at: expect.any(String),
    });
    expect(eq).toHaveBeenCalledWith('id', 'card-1');
    expect(select).toHaveBeenCalledWith('id');
  });

  it('throws DatabaseError when the database fails', async () => {
    mockFrom.mockReturnValue({
      update: () => ({
        eq: () => ({
          select: () => ({
            maybeSingle: () => Promise.resolve({ data: null, error: pgError }),
          }),
        }),
      }),
    });

    await expect(
      HeroCardService.toggleHeroCardVisibility({ id: 'card-1', is_visible: true })
    ).rejects.toThrow(DatabaseError);
  });

  it('throws BusinessLogicError when no row was updated', async () => {
    mockFrom.mockReturnValue({
      update: () => ({
        eq: () => ({
          select: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }),
        }),
      }),
    });

    const attempt = HeroCardService.toggleHeroCardVisibility({ id: 'gone', is_visible: true });
    await expect(attempt).rejects.toThrow(BusinessLogicError);
    await expect(
      HeroCardService.toggleHeroCardVisibility({ id: 'gone', is_visible: true })
    ).rejects.toThrow(/Nothing was saved. This hero card/);
  });
});

const HERO_CARD_COLUMNS =
  'id, slug, title, subtitle, body, cta_label, cta_url, background_color, text_color, accent_color, image_url, icon_name, is_visible, sort_order, target_type, target_id, card_type, metadata, created_at, updated_at';

const makeCard = (overrides: Partial<HeroCard> = {}): HeroCard => ({
  id: 'card-1',
  slug: 'spring-champions',
  title: 'Spring Champions',
  subtitle: null,
  body: null,
  cta_label: null,
  cta_url: null,
  background_color: '#000000',
  text_color: '#ffffff',
  accent_color: null,
  image_url: null,
  icon_name: null,
  is_visible: true,
  sort_order: 1,
  target_type: 'none',
  target_id: null,
  card_type: 'champions',
  metadata: { champions: { 'div-a': 'team-1' } },
  created_at: '2026-04-01T00:00:00Z',
  updated_at: '2026-04-01T00:00:00Z',
  ...overrides,
});

describe("HeroCardService pins today's behaviour", () => {
  describe('parseHeroCardRow', () => {
    it('keeps every column and returns metadata that passes the card-type check', () => {
      const row = makeCard();

      expect(HeroCardService.parseHeroCardRow(row)).toEqual(row);
    });

    it('throws ValidationError when champions metadata is not a map of strings', () => {
      const row = makeCard({ metadata: { champions: { 'div-a': 7 } } });

      expect(() => HeroCardService.parseHeroCardRow(row)).toThrow(ValidationError);
    });
  });

  describe('fetchVisibleHeroCards', () => {
    it('reads visible cards in sort order and parses each row', async () => {
      const rows = [makeCard(), makeCard({ id: 'card-2', card_type: 'standard', metadata: {} })];
      const order = vi.fn().mockResolvedValue({ data: rows, error: null });
      const eq = vi.fn(() => ({ order }));
      const select = vi.fn(() => ({ eq }));
      mockFrom.mockReturnValue({ select });

      const result = await HeroCardService.fetchVisibleHeroCards();

      expect(mockFrom).toHaveBeenCalledWith('hero_cards');
      expect(select).toHaveBeenCalledWith(HERO_CARD_COLUMNS);
      expect(eq).toHaveBeenCalledWith('is_visible', true);
      expect(order).toHaveBeenCalledWith('sort_order', { ascending: true });
      expect(result).toEqual(rows);
    });

    it('returns an empty list when the database returns no data', async () => {
      mockFrom.mockReturnValue({
        select: () => ({
          eq: () => ({ order: () => Promise.resolve({ data: null, error: null }) }),
        }),
      });

      await expect(HeroCardService.fetchVisibleHeroCards()).resolves.toEqual([]);
    });

    it('throws DatabaseError when the database fails', async () => {
      mockFrom.mockReturnValue({
        select: () => ({
          eq: () => ({ order: () => Promise.resolve({ data: null, error: pgError }) }),
        }),
      });

      await expect(HeroCardService.fetchVisibleHeroCards()).rejects.toThrow(DatabaseError);
    });
  });

  // One bad row used to reject the whole list: the home page section showed
  // an error that "Try again" could never fix, and the admin tab said "No
  // hero cards yet". The bad row is now logged and left out.
  describe('a card with invalid metadata', () => {
    const good = makeCard({ id: 'good' });
    const bad = makeCard({ id: 'bad', metadata: { champions: { 'div-a': 7 } } as never });

    it('is left out of the home page list, and the other cards still load', async () => {
      mockFrom.mockReturnValue({
        select: () => ({
          eq: () => ({ order: () => Promise.resolve({ data: [bad, good], error: null }) }),
        }),
      });

      await expect(HeroCardService.fetchVisibleHeroCards()).resolves.toEqual([good]);
      expect(mockErrorLog).toHaveBeenCalledWith(
        expect.stringContaining('invalid metadata'),
        'bad',
        expect.any(ValidationError)
      );
    });

    // The admin must see the bad card to fix or delete it, and its slug must
    // stay in the list so "Duplicate" does not pick it.
    it('stays in the admin list, marked for repair with its raw metadata', async () => {
      mockFrom.mockReturnValue({
        select: () => ({ order: () => Promise.resolve({ data: [good, bad], error: null }) }),
      });

      await expect(HeroCardService.fetchAllHeroCards()).resolves.toEqual([
        good,
        { ...bad, needs_repair: true },
      ]);
      expect(mockErrorLog).toHaveBeenCalledTimes(1);
    });

    it('is also marked for repair when its metadata is null', async () => {
      const nullRow = makeCard({ id: 'null', metadata: null as never });
      mockFrom.mockReturnValue({
        select: () => ({ order: () => Promise.resolve({ data: [nullRow, good], error: null }) }),
      });

      await expect(HeroCardService.fetchAllHeroCards()).resolves.toEqual([
        { ...nullRow, needs_repair: true },
        good,
      ]);
    });
  });

  describe('fetchAllHeroCards', () => {
    it('reads every card, hidden ones too, in sort order', async () => {
      const rows = [makeCard({ is_visible: false })];
      const order = vi.fn().mockResolvedValue({ data: rows, error: null });
      const select = vi.fn(() => ({ order }));
      mockFrom.mockReturnValue({ select });

      const result = await HeroCardService.fetchAllHeroCards();

      expect(mockFrom).toHaveBeenCalledWith('hero_cards');
      expect(select).toHaveBeenCalledWith(HERO_CARD_COLUMNS);
      expect(order).toHaveBeenCalledWith('sort_order', { ascending: true });
      expect(result).toEqual(rows);
    });

    it('returns an empty list when the database returns no data', async () => {
      mockFrom.mockReturnValue({
        select: () => ({ order: () => Promise.resolve({ data: null, error: null }) }),
      });

      await expect(HeroCardService.fetchAllHeroCards()).resolves.toEqual([]);
    });

    it('throws DatabaseError when the database fails', async () => {
      mockFrom.mockReturnValue({
        select: () => ({ order: () => Promise.resolve({ data: null, error: pgError }) }),
      });

      await expect(HeroCardService.fetchAllHeroCards()).rejects.toThrow(DatabaseError);
    });
  });

  describe('createHeroCard', () => {
    it('inserts one card and returns the saved row (select() has no column list today)', async () => {
      const { id: _id, created_at: _created, updated_at: _updated, ...formData } = makeCard();
      const saved = makeCard();
      const single = vi.fn().mockResolvedValue({ data: saved, error: null });
      const select = vi.fn(() => ({ single }));
      const insert = vi.fn(() => ({ select }));
      mockFrom.mockReturnValue({ insert });

      const result = await HeroCardService.createHeroCard(formData);

      expect(mockFrom).toHaveBeenCalledWith('hero_cards');
      expect(insert).toHaveBeenCalledWith([formData]);
      expect(select).toHaveBeenCalledWith();
      expect(single).toHaveBeenCalled();
      expect(result).toEqual(saved);
    });

    it('throws DatabaseError when the database fails', async () => {
      const { id: _id, created_at: _created, updated_at: _updated, ...formData } = makeCard();
      mockFrom.mockReturnValue({
        insert: () => ({
          select: () => ({ single: () => Promise.resolve({ data: null, error: pgError }) }),
        }),
      });

      await expect(HeroCardService.createHeroCard(formData)).rejects.toThrow(DatabaseError);
    });
  });

  describe('updateHeroCard', () => {
    const mockUpdateChain = (result: { data: unknown; error: unknown }) => {
      const single = vi.fn().mockResolvedValue(result);
      const select = vi.fn(() => ({ single }));
      const eq = vi.fn(() => ({ select }));
      const update = vi.fn((_payload: Record<string, unknown>) => ({ eq }));
      mockFrom.mockReturnValue({ update });
      return { update, eq, select, single };
    };

    it('sends the new metadata and a fresh updated_at when metadata is given', async () => {
      const saved = makeCard({ title: 'Fall Champions' });
      const { update, eq, select } = mockUpdateChain({ data: saved, error: null });
      const metadata = { champions: { 'div-a': 'team-2' } };

      const result = await HeroCardService.updateHeroCard({
        id: 'card-1',
        title: 'Fall Champions',
        metadata,
      });

      expect(mockFrom).toHaveBeenCalledWith('hero_cards');
      expect(update).toHaveBeenCalledWith({
        title: 'Fall Champions',
        metadata,
        updated_at: expect.any(String),
      });
      expect(eq).toHaveBeenCalledWith('id', 'card-1');
      expect(select).toHaveBeenCalledWith();
      expect(result).toEqual(saved);
    });

    it('leaves metadata out of the update when it is not given', async () => {
      const { update } = mockUpdateChain({ data: makeCard(), error: null });

      await HeroCardService.updateHeroCard({ id: 'card-1', sort_order: 3 });

      expect(update).toHaveBeenCalledWith({ sort_order: 3, updated_at: expect.any(String) });
      expect(update.mock.calls[0]?.[0]).not.toHaveProperty('metadata');
    });

    it('throws DatabaseError when the database fails', async () => {
      mockUpdateChain({ data: null, error: pgError });

      await expect(HeroCardService.updateHeroCard({ id: 'card-1', title: 'X' })).rejects.toThrow(
        DatabaseError
      );
    });
  });

  describe('deleteHeroCard', () => {
    it('deletes the chosen card by id', async () => {
      const eq = vi.fn().mockResolvedValue({ error: null });
      const del = vi.fn(() => ({ eq }));
      mockFrom.mockReturnValue({ delete: del });

      await HeroCardService.deleteHeroCard('card-1');

      expect(mockFrom).toHaveBeenCalledWith('hero_cards');
      expect(del).toHaveBeenCalled();
      expect(eq).toHaveBeenCalledWith('id', 'card-1');
    });

    it('throws DatabaseError when the database fails', async () => {
      mockFrom.mockReturnValue({
        delete: () => ({ eq: () => Promise.resolve({ error: pgError }) }),
      });

      await expect(HeroCardService.deleteHeroCard('card-1')).rejects.toThrow(DatabaseError);
    });
  });

  describe('fetchChampionTeams', () => {
    it('returns an empty list without a query when there are no champion ids', async () => {
      await expect(HeroCardService.fetchChampionTeams([])).resolves.toEqual([]);
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it('reads the name and image of each champion team', async () => {
      const teams = [{ id: 'team-1', name: 'Bag Slingers', image_url: null }];
      const inFn = vi.fn().mockResolvedValue({ data: teams, error: null });
      const select = vi.fn(() => ({ in: inFn }));
      mockFrom.mockReturnValue({ select });

      const result = await HeroCardService.fetchChampionTeams(['team-1', 'team-2']);

      expect(mockFrom).toHaveBeenCalledWith('teams');
      expect(select).toHaveBeenCalledWith('id, name, image_url');
      expect(inFn).toHaveBeenCalledWith('id', ['team-1', 'team-2']);
      expect(result).toEqual(teams);
    });

    it('returns an empty list when the database returns no data', async () => {
      mockFrom.mockReturnValue({
        select: () => ({ in: () => Promise.resolve({ data: null, error: null }) }),
      });

      await expect(HeroCardService.fetchChampionTeams(['team-1'])).resolves.toEqual([]);
    });

    it('throws DatabaseError when the database fails', async () => {
      mockFrom.mockReturnValue({
        select: () => ({ in: () => Promise.resolve({ data: null, error: pgError }) }),
      });

      await expect(HeroCardService.fetchChampionTeams(['team-1'])).rejects.toThrow(DatabaseError);
    });
  });

  describe('fetchTeamsForChampions', () => {
    // The service awaits the query itself, so the mock is a promise with neq() on it.
    const mockTeamsQuery = (result: { data: unknown; error: unknown }) => {
      const query = Object.assign(Promise.resolve(result), {
        neq: vi.fn((): unknown => query),
      });
      const order = vi.fn(() => query);
      const select = vi.fn(() => ({ order }));
      mockFrom.mockReturnValue({ select });
      return { select, order, neq: query.neq };
    };

    it('reads every team by name when no division is hidden', async () => {
      const teams = [
        { id: 'team-1', name: 'Bag Slingers' },
        { id: 'team-2', name: 'Corn Stars' },
      ];
      const { select, order, neq } = mockTeamsQuery({ data: teams, error: null });

      const result = await HeroCardService.fetchTeamsForChampions([]);

      expect(mockFrom).toHaveBeenCalledWith('teams');
      expect(select).toHaveBeenCalledWith('id, name');
      expect(order).toHaveBeenCalledWith('name');
      expect(neq).not.toHaveBeenCalled();
      expect(result).toEqual(teams);
    });

    it('leaves out each hidden division with one neq filter per division', async () => {
      const { neq } = mockTeamsQuery({ data: [], error: null });

      await HeroCardService.fetchTeamsForChampions(['div-hidden-1', 'div-hidden-2']);

      expect(neq).toHaveBeenCalledTimes(2);
      expect(neq).toHaveBeenNthCalledWith(1, 'division_id', 'div-hidden-1');
      expect(neq).toHaveBeenNthCalledWith(2, 'division_id', 'div-hidden-2');
    });

    it('returns an empty list when the database returns no data', async () => {
      mockTeamsQuery({ data: null, error: null });

      await expect(HeroCardService.fetchTeamsForChampions([])).resolves.toEqual([]);
    });

    it('throws DatabaseError when the database fails', async () => {
      mockTeamsQuery({ data: null, error: pgError });

      await expect(HeroCardService.fetchTeamsForChampions(['div-hidden-1'])).rejects.toThrow(
        DatabaseError
      );
    });
  });
});
