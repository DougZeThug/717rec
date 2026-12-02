import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => mockFrom(table) },
}));

import { DatabaseError, NotFoundError } from '@/types/errors';

import { ScoreholioLiveService } from '../ScoreholioLiveService';

type Result = { data: unknown; error: unknown };

/** A chain where every builder call returns itself and maybeSingle resolves. */
const chain = (result: Result) => {
  const builder: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const name of ['select', 'update', 'eq', 'limit']) {
    builder[name] = vi.fn(() => builder);
  }
  builder.maybeSingle = vi.fn(() => Promise.resolve(result));
  return builder;
};

const row = {
  id: 's1',
  enabled: true,
  title: 'Draw',
  dashboard_url: 'https://scoreholio.com/d',
  bracket_url: null,
  court_urls: ['https://scoreholio.com/c1'],
  overlay_game_id: 'g1',
  overlay_courts: null,
  updated_at: '2026-12-02T00:00:00Z',
};

const dbError = { message: 'boom', code: '42501' };

describe('ScoreholioLiveService', () => {
  beforeEach(() => {
    mockFrom.mockReset();
  });

  it('maps the settings row and defaults null courts to an empty list', async () => {
    mockFrom.mockReturnValue(chain({ data: row, error: null }));
    const settings = await ScoreholioLiveService.fetchSettings();
    expect(mockFrom).toHaveBeenCalledWith('scoreholio_live_settings');
    expect(settings).toEqual({
      id: 's1',
      enabled: true,
      title: 'Draw',
      dashboardUrl: 'https://scoreholio.com/d',
      bracketUrl: null,
      courtUrls: ['https://scoreholio.com/c1'],
      overlayGameId: 'g1',
      overlayCourts: [],
      updatedAt: '2026-12-02T00:00:00Z',
    });
  });

  it('returns null when the page is off (no row)', async () => {
    mockFrom.mockReturnValue(chain({ data: null, error: null }));
    await expect(ScoreholioLiveService.fetchSettings()).resolves.toBeNull();
  });

  it('throws when loading settings fails', async () => {
    mockFrom.mockReturnValue(chain({ data: null, error: dbError }));
    await expect(ScoreholioLiveService.fetchSettings()).rejects.toBeInstanceOf(DatabaseError);
  });

  it('saves settings and uses the default title when the title is blank', async () => {
    const builder = chain({ data: row, error: null });
    mockFrom.mockReturnValue(builder);
    await ScoreholioLiveService.updateSettings({
      id: 's1',
      enabled: true,
      title: '   ',
      dashboardUrl: null,
      bracketUrl: null,
      courtUrls: [],
      overlayGameId: 'g1',
      overlayCourts: [1, 2],
    });
    expect(builder.update).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Live Blind Draw', overlay_courts: [1, 2] })
    );
    expect(builder.eq).toHaveBeenCalledWith('id', 's1');
  });

  it('throws NotFound when the settings row to save is missing', async () => {
    mockFrom.mockReturnValue(chain({ data: null, error: null }));
    await expect(
      ScoreholioLiveService.updateSettings({
        id: 'x',
        enabled: false,
        title: 'T',
        dashboardUrl: null,
        bracketUrl: null,
        courtUrls: [],
        overlayGameId: null,
        overlayCourts: [],
      })
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('throws when saving settings fails', async () => {
    mockFrom.mockReturnValue(chain({ data: null, error: dbError }));
    await expect(
      ScoreholioLiveService.updateSettings({
        id: 's1',
        enabled: false,
        title: 'T',
        dashboardUrl: null,
        bracketUrl: null,
        courtUrls: [],
        overlayGameId: null,
        overlayCourts: [],
      })
    ).rejects.toBeInstanceOf(DatabaseError);
  });

  it('reads the public overlay key, or null when hidden', async () => {
    mockFrom.mockReturnValue(chain({ data: { overlay_key: 'sh_ovl_abc' }, error: null }));
    await expect(ScoreholioLiveService.fetchPublicOverlayKey()).resolves.toBe('sh_ovl_abc');
    mockFrom.mockReturnValue(chain({ data: null, error: null }));
    await expect(ScoreholioLiveService.fetchPublicOverlayKey()).resolves.toBeNull();
    mockFrom.mockReturnValue(chain({ data: null, error: dbError }));
    await expect(ScoreholioLiveService.fetchPublicOverlayKey()).rejects.toBeInstanceOf(
      DatabaseError
    );
  });

  it('reads the admin overlay key row', async () => {
    mockFrom.mockReturnValue(chain({ data: { id: 'k1', overlay_key: null }, error: null }));
    await expect(ScoreholioLiveService.fetchOverlayKey()).resolves.toEqual({
      id: 'k1',
      overlayKey: null,
    });
    mockFrom.mockReturnValue(chain({ data: null, error: null }));
    await expect(ScoreholioLiveService.fetchOverlayKey()).resolves.toBeNull();
    mockFrom.mockReturnValue(chain({ data: null, error: dbError }));
    await expect(ScoreholioLiveService.fetchOverlayKey()).rejects.toBeInstanceOf(DatabaseError);
  });

  it('trims the overlay key and saves a blank key as null', async () => {
    const builder = chain({ data: { id: 'k1' }, error: null });
    mockFrom.mockReturnValue(builder);
    await ScoreholioLiveService.updateOverlayKey('k1', '  sh_ovl_x  ');
    expect(builder.update).toHaveBeenCalledWith({ overlay_key: 'sh_ovl_x' });
    await ScoreholioLiveService.updateOverlayKey('k1', '   ');
    expect(builder.update).toHaveBeenLastCalledWith({ overlay_key: null });
  });

  it('throws when the overlay key save fails or finds no row', async () => {
    mockFrom.mockReturnValue(chain({ data: null, error: dbError }));
    await expect(ScoreholioLiveService.updateOverlayKey('k1', 'sh_ovl_x')).rejects.toBeInstanceOf(
      DatabaseError
    );
    mockFrom.mockReturnValue(chain({ data: null, error: null }));
    await expect(ScoreholioLiveService.updateOverlayKey('k1', 'sh_ovl_x')).rejects.toBeInstanceOf(
      NotFoundError
    );
  });
});
