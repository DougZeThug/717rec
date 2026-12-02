import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const saveAll = vi.fn().mockResolvedValue(null);
const settings = {
  id: 's1',
  enabled: false,
  title: 'Live Blind Draw',
  dashboardUrl: null,
  bracketUrl: null,
  courtUrls: [],
  overlayGameId: 'game1',
  overlayCourts: [1, 2],
  updatedAt: 't1',
};
let keyRow: { id: string; overlayKey: string | null } = { id: 'k1', overlayKey: null };

vi.mock('@/hooks/useScoreholioLive', () => ({
  useScoreholioLiveSettings: () => ({ data: settings, isLoading: false }),
  useScoreholioOverlayKey: () => ({ data: keyRow, isLoading: false }),
  useScoreholioLiveMutations: () => ({
    saveAll,
    saveSettings: vi.fn(),
    saveOverlayKey: vi.fn(),
    isSaving: false,
  }),
}));
vi.mock('@/components/live-blind-draw/LiveBlindDrawView', () => ({
  LiveBlindDrawView: () => <div>preview view</div>,
}));

import LiveBlindDrawAdminTab from '../LiveBlindDrawAdminTab';

const renderTab = () =>
  render(
    <MemoryRouter>
      <LiveBlindDrawAdminTab />
    </MemoryRouter>
  );
const turnOn = () => fireEvent.click(screen.getByRole('switch'));
const save = () => fireEvent.click(screen.getByRole('button', { name: /save/i }));

describe('LiveBlindDrawAdminTab save rules', () => {
  beforeEach(() => {
    keyRow = { id: 'k1', overlayKey: null };
    saveAll.mockClear();
  });

  it('refuses to turn on court cards without an overlay key', () => {
    renderTab();
    turnOn();
    save();
    expect(screen.getByText(/Add the Overlay key, or a Scoreholio link/)).toBeInTheDocument();
    expect(saveAll).not.toHaveBeenCalled();
  });

  it('refuses a read or read/write key', () => {
    renderTab();
    fireEvent.change(screen.getByLabelText(/Overlay key/), { target: { value: 'sh_live_abc' } });
    save();
    expect(screen.getByText(/Never paste a read or read\/write key\./)).toBeInTheDocument();
    expect(saveAll).not.toHaveBeenCalled();
  });

  it('saves the new key and the settings in one step', () => {
    renderTab();
    fireEvent.change(screen.getByLabelText(/Overlay key/), { target: { value: 'sh_ovl_abc' } });
    turnOn();
    save();
    expect(saveAll).toHaveBeenCalledWith({
      settings: expect.objectContaining({ id: 's1', enabled: true, overlayGameId: 'game1' }),
      key: { id: 'k1', key: 'sh_ovl_abc' },
    });
  });

  it('does not resend an unchanged key', () => {
    keyRow = { id: 'k1', overlayKey: 'sh_ovl_saved' };
    renderTab();
    save();
    expect(saveAll).toHaveBeenCalledWith(expect.objectContaining({ key: null }));
  });
});
