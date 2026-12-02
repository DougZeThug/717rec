import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Settings {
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

const blank: Settings = {
  id: 's1',
  enabled: false,
  title: 'Live Blind Draw',
  dashboardUrl: null,
  bracketUrl: null,
  courtUrls: [],
  overlayGameId: null,
  overlayCourts: [],
  updatedAt: 't1',
};

const state = vi.hoisted(() => ({
  settings: null as unknown,
  settingsLoading: false,
  keyRow: null as { id: string; overlayKey: string | null } | null,
  isSaving: false,
  saveAll: vi.fn(),
}));

vi.mock('@/hooks/useScoreholioLive', () => ({
  useScoreholioLiveSettings: () => ({ data: state.settings, isLoading: state.settingsLoading }),
  useScoreholioOverlayKey: () => ({ data: state.keyRow, isLoading: false }),
  useScoreholioLiveMutations: () => ({
    saveAll: state.saveAll,
    saveSettings: vi.fn(),
    saveOverlayKey: vi.fn(),
    isSaving: state.isSaving,
  }),
}));
vi.mock('@/components/live-blind-draw/LiveBlindDrawView', () => ({
  LiveBlindDrawView: ({ settings }: { settings: { title: string } }) => (
    <div>preview view {settings.title}</div>
  ),
}));

import LiveBlindDrawAdminTab from '../LiveBlindDrawAdminTab';

const ui = () => (
  <MemoryRouter>
    <LiveBlindDrawAdminTab />
  </MemoryRouter>
);
const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('LiveBlindDrawAdminTab form', () => {
  beforeEach(() => {
    state.settings = { ...blank };
    state.settingsLoading = false;
    state.keyRow = { id: 'k1', overlayKey: null };
    state.isSaving = false;
    state.saveAll.mockReset();
    state.saveAll.mockReturnValue(Promise.resolve());
  });

  it('shows a loading message', () => {
    state.settingsLoading = true;
    render(ui());
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('shows an error when the settings row is missing', () => {
    state.settings = null;
    render(ui());
    expect(screen.getByText('Live blind draw settings are missing.')).toBeInTheDocument();
  });

  it('saves every field the admin types', async () => {
    render(ui());
    type(/Page title/, 'Thursday Draw');
    type(/Tournament dashboard link/, 'https://app.scoreholio.com/d');
    type(/Bracket link/, 'https://app.scoreholio.com/b');
    type(/Court stream widget links/, 'https://app.scoreholio.com/c1');
    type(/Scoreholio tournament ID/, 'game9');
    type(/Court numbers/, '3, 4');
    click(/save/i);
    await act(() => Promise.resolve());
    expect(state.saveAll).toHaveBeenCalledWith({
      settings: {
        id: 's1',
        enabled: false,
        title: 'Thursday Draw',
        dashboardUrl: 'https://app.scoreholio.com/d',
        bracketUrl: 'https://app.scoreholio.com/b',
        courtUrls: ['https://app.scoreholio.com/c1'],
        overlayGameId: 'game9',
        overlayCourts: [3, 4],
      },
      key: null,
    });
  });

  it('refuses to turn the page on with nothing to show', () => {
    render(ui());
    fireEvent.click(screen.getByRole('switch'));
    click(/save/i);
    expect(
      screen.getByText('Add at least one Scoreholio link before you turn the page on.')
    ).toBeInTheDocument();
    expect(state.saveAll).not.toHaveBeenCalled();
  });

  it('shows a bad link as an error and does not save', () => {
    render(ui());
    type(/Tournament dashboard link/, 'https://evil.example.com');
    click(/save/i);
    expect(screen.getByText(/must be an https link on scoreholio.com/)).toBeInTheDocument();
    expect(state.saveAll).not.toHaveBeenCalled();
  });

  it('stays on screen when the save fails', async () => {
    state.saveAll.mockRejectedValue(new Error('down'));
    render(ui());
    type(/Page title/, 'Typed before failure');
    click(/save/i);
    await act(() => Promise.resolve());
    expect(state.saveAll).toHaveBeenCalledTimes(1);
    // The failure is caught (the mutation shows the error toast), so the form
    // keeps what the admin typed and shows no second, form-level error.
    expect(screen.getByLabelText(/Page title/)).toHaveValue('Typed before failure');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows and hides the overlay key', () => {
    render(ui());
    const input = screen.getByLabelText(/Overlay key/);
    expect(input).toHaveAttribute('type', 'password');
    click(/show key/i);
    expect(input).toHaveAttribute('type', 'text');
    click(/hide key/i);
    expect(input).toHaveAttribute('type', 'password');
  });

  it('preview asks for a link when there is nothing to show', () => {
    render(ui());
    click(/^preview$/i);
    expect(screen.getByText(/Add a Scoreholio link, or the Overlay key/)).toBeInTheDocument();
    click(/hide preview/i);
    expect(screen.queryByText(/Add a Scoreholio link, or the Overlay key/)).toBeNull();
  });

  it('preview asks for a valid key when only court cards are set', () => {
    render(ui());
    type(/Scoreholio tournament ID/, 'game9');
    type(/Court numbers/, '1');
    type(/Overlay key/, 'sh_live_secret');
    click(/^preview$/i);
    expect(screen.getByText(/Add a valid Overlay key/)).toBeInTheDocument();
    expect(screen.queryByText(/preview view/)).toBeNull();
  });

  it('preview shows the live view with a valid key and court cards', () => {
    render(ui());
    type(/Scoreholio tournament ID/, 'game9');
    type(/Court numbers/, '1');
    type(/Overlay key/, 'sh_ovl_ok');
    click(/^preview$/i);
    expect(screen.getByText('preview view Live Blind Draw')).toBeInTheDocument();
  });

  it('preview shows a bad link error', () => {
    render(ui());
    type(/Bracket link/, 'http://app.scoreholio.com/b');
    click(/^preview$/i);
    expect(screen.getByText(/Bracket link must be an https link/)).toBeInTheDocument();
  });

  it('keeps the typed form while a save runs, then reloads saved values', () => {
    const { rerender } = render(ui());
    type(/Page title/, 'Typed');
    state.isSaving = true;
    state.settings = { ...blank, title: 'Saved', updatedAt: 't2' };
    rerender(ui());
    expect(screen.getByLabelText(/Page title/)).toHaveValue('Typed');
    state.isSaving = false;
    rerender(ui());
    expect(screen.getByLabelText(/Page title/)).toHaveValue('Saved');
  });
});
