import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { svc, mockToast } = vi.hoisted(() => ({
  svc: {
    fetchSettings: vi.fn(),
    fetchPublicOverlayKey: vi.fn(),
    fetchOverlayKey: vi.fn(),
    updateSettings: vi.fn(),
    updateOverlayKey: vi.fn(),
  },
  mockToast: vi.fn(),
}));

vi.mock('@/services/ScoreholioLiveService', () => ({ ScoreholioLiveService: svc }));
vi.mock('@/hooks/useToast', () => ({ useToast: () => ({ toast: mockToast }) }));

import {
  useScoreholioLiveMutations,
  useScoreholioLiveSettings,
  useScoreholioOverlayKey,
  useScoreholioPublicOverlayKey,
} from '../useScoreholioLive';

const settings = {
  id: 's1',
  enabled: true,
  title: 'T',
  dashboardUrl: null,
  bracketUrl: null,
  courtUrls: [],
  overlayGameId: null,
  overlayCourts: [],
};

const setup = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { wrapper, invalidate };
};

describe('useScoreholioLive hooks', () => {
  beforeEach(() => {
    for (const fn of Object.values(svc)) fn.mockReset();
    mockToast.mockReset();
  });

  it('loads settings', async () => {
    svc.fetchSettings.mockResolvedValue(settings);
    const { wrapper } = setup();
    const { result } = renderHook(() => useScoreholioLiveSettings('admin'), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(settings));
  });

  it('does not load the public key while disabled', () => {
    const { wrapper } = setup();
    renderHook(() => useScoreholioPublicOverlayKey(false), { wrapper });
    expect(svc.fetchPublicOverlayKey).not.toHaveBeenCalled();
  });

  it('loads the public and admin keys when enabled', async () => {
    svc.fetchPublicOverlayKey.mockResolvedValue('sh_ovl_a');
    svc.fetchOverlayKey.mockResolvedValue({ id: 'k1', overlayKey: 'sh_ovl_a' });
    const { wrapper } = setup();
    const pub = renderHook(() => useScoreholioPublicOverlayKey(true), { wrapper });
    const admin = renderHook(() => useScoreholioOverlayKey(true), { wrapper });
    await waitFor(() => expect(pub.result.current.data).toBe('sh_ovl_a'));
    await waitFor(() => expect(admin.result.current.data?.id).toBe('k1'));
  });

  it('saveAll writes the key before the settings', async () => {
    const order: string[] = [];
    svc.updateOverlayKey.mockImplementation(() => {
      order.push('key');
      return Promise.resolve();
    });
    svc.updateSettings.mockImplementation(() => {
      order.push('settings');
      return Promise.resolve();
    });
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useScoreholioLiveMutations(), { wrapper });
    await act(() => result.current.saveAll({ settings, key: { id: 'k1', key: 'sh_ovl_a' } }));
    expect(order).toEqual(['key', 'settings']);
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Saved' }));
  });

  it('saveAll skips the key write when no key change is given', async () => {
    svc.updateSettings.mockReturnValue(Promise.resolve());
    const { wrapper } = setup();
    const { result } = renderHook(() => useScoreholioLiveMutations(), { wrapper });
    await act(() => result.current.saveAll({ settings, key: null }));
    expect(svc.updateOverlayKey).not.toHaveBeenCalled();
  });

  it('saveAll does not save settings when the key save fails, and still reloads', async () => {
    svc.updateOverlayKey.mockRejectedValue(new Error('nope'));
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useScoreholioLiveMutations(), { wrapper });
    await act(async () => {
      await expect(
        result.current.saveAll({ settings, key: { id: 'k1', key: 'sh_ovl_a' } })
      ).rejects.toThrow('nope');
    });
    expect(svc.updateSettings).not.toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
  });

  it('saveSettings and saveOverlayKey call the service and toast', async () => {
    svc.updateSettings.mockResolvedValue(settings);
    svc.updateOverlayKey.mockReturnValue(Promise.resolve());
    const { wrapper } = setup();
    const { result } = renderHook(() => useScoreholioLiveMutations(), { wrapper });
    await act(() => result.current.saveSettings(settings));
    await act(() => result.current.saveOverlayKey({ id: 'k1', key: null }));
    expect(svc.updateSettings).toHaveBeenCalledWith(settings);
    expect(svc.updateOverlayKey).toHaveBeenCalledWith('k1', null);
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Overlay key saved' })
    );
  });

  it('shows an error toast when a single save fails', async () => {
    svc.updateSettings.mockRejectedValue(new Error('bad'));
    svc.updateOverlayKey.mockRejectedValue(new Error('bad'));
    const { wrapper } = setup();
    const { result } = renderHook(() => useScoreholioLiveMutations(), { wrapper });
    await act(async () => {
      await expect(result.current.saveSettings(settings)).rejects.toThrow();
      await expect(result.current.saveOverlayKey({ id: 'k1', key: null })).rejects.toThrow();
    });
    expect(mockToast).toHaveBeenCalledTimes(2);
  });
});
