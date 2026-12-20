import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockUseSettings = vi.fn();
const mockUseKey = vi.fn((): { data: string | null; isLoading: boolean } => ({
  data: null,
  isLoading: false,
}));
vi.mock('@/hooks/useScoreholioLive', () => ({
  useScoreholioLiveSettings: () => mockUseSettings(),
  useScoreholioPublicOverlayKey: () => mockUseKey(),
}));
vi.mock('@/components/live-blind-draw/LiveCourtScores', () => ({
  LiveCourtScores: ({ gameId }: { gameId: string }) => <div>native scores {gameId}</div>,
}));
vi.mock('@/components/layout/PageLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import LiveBlindDraw from '../LiveBlindDraw';

const base = {
  id: '1',
  enabled: true,
  title: 'Thursday Blind Draw',
  dashboardUrl: 'https://app.scoreholio.com/dash',
  bracketUrl: null,
  courtUrls: [],
  updatedAt: '',
};

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter>
        <LiveBlindDraw />
      </MemoryRouter>
    </HelmetProvider>
  );

describe('LiveBlindDraw page', () => {
  beforeEach(() => mockUseSettings.mockReset());

  it('shows the empty state when the page is off (row hidden)', () => {
    mockUseSettings.mockReturnValue({ data: null, isLoading: false, isError: false });
    renderPage();
    expect(screen.getByText('No live blind draw right now')).toBeInTheDocument();
    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.getByRole('link', { name: /next Thursday blind draw/i })).toHaveAttribute(
      'href',
      '/'
    );
  });

  it('shows the empty state when on but no link is set', () => {
    mockUseSettings.mockReturnValue({
      data: { ...base, dashboardUrl: null },
      isLoading: false,
      isError: false,
    });
    renderPage();
    expect(screen.getByText('No live blind draw right now')).toBeInTheDocument();
  });

  it('embeds the official dashboard and offers the Scoreholio link when on', () => {
    mockUseSettings.mockReturnValue({ data: base, isLoading: false, isError: false });
    renderPage();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Thursday Blind Draw' })
    ).toBeInTheDocument();
    expect(document.querySelector('iframe')?.getAttribute('src')).toBe(base.dashboardUrl);
    expect(screen.getByRole('link', { name: /open in scoreholio/i })).toHaveAttribute(
      'href',
      base.dashboardUrl
    );
  });

  it('shows live court cards when only the overlay setup and key are present', () => {
    mockUseKey.mockReturnValue({ data: 'sh_ovl_abc', isLoading: false });
    mockUseSettings.mockReturnValue({
      data: { ...base, dashboardUrl: null, overlayGameId: 'g1', overlayCourts: [1, 2] },
      isLoading: false,
      isError: false,
    });
    renderPage();
    expect(screen.getByText('native scores g1')).toBeInTheDocument();
  });

  it('keeps the empty state when overlay setup has no key', () => {
    mockUseKey.mockReturnValue({ data: null, isLoading: false });
    mockUseSettings.mockReturnValue({
      data: { ...base, dashboardUrl: null, overlayGameId: 'g1', overlayCourts: [1] },
      isLoading: false,
      isError: false,
    });
    renderPage();
    expect(screen.getByText('No live blind draw right now')).toBeInTheDocument();
  });
});

describe('LiveBlindDraw page loading and errors', () => {
  it('shows a loading message while settings load', () => {
    mockUseSettings.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    renderPage();
    expect(screen.getByText('Loading live blind draw…')).toBeInTheDocument();
  });

  it('shows a loading message while the overlay key loads', () => {
    mockUseSettings.mockReturnValue({
      data: { ...base, dashboardUrl: null, overlayGameId: 'g1', overlayCourts: [1] },
      isLoading: false,
      isError: false,
    });
    mockUseKey.mockReturnValueOnce({ data: null, isLoading: true });
    renderPage();
    expect(screen.getByText('Loading live scores…')).toBeInTheDocument();
  });

  it('shows an error when settings fail to load', () => {
    mockUseSettings.mockReturnValue({ data: undefined, isLoading: false, isError: true });
    renderPage();
    expect(screen.getByText('Could not load the live blind draw')).toBeInTheDocument();
  });

  // It said "refresh the page", which on a phone means finding the browser's
  // reload. The page now retries the read itself.
  it('offers Try again after a failed first load, and reads again', async () => {
    const refetch = vi.fn(() => Promise.resolve());
    mockUseSettings.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch });
    renderPage();

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('shows the loading message while Try again runs', () => {
    mockUseSettings.mockReturnValue({
      data: undefined,
      isLoading: false,
      isFetching: true,
      isError: true,
    });
    renderPage();
    expect(screen.getByText('Loading live blind draw…')).toBeInTheDocument();
  });

  // The settings re-read every two minutes. One failed re-read mid-draw used
  // to replace the courts with the error screen.
  it('keeps the courts on screen when a later refresh fails', () => {
    mockUseSettings.mockReturnValue({ data: base, isLoading: false, isError: true });
    renderPage();
    expect(document.querySelector('iframe')?.getAttribute('src')).toBe(base.dashboardUrl);
    expect(screen.queryByText('Could not load the live blind draw')).not.toBeInTheDocument();
  });

  it('keeps "no live blind draw" when a refresh fails on an off page', () => {
    mockUseSettings.mockReturnValue({ data: null, isLoading: false, isError: true });
    renderPage();
    expect(screen.getByText('No live blind draw right now')).toBeInTheDocument();
  });
});
