import { render, screen } from '@testing-library/react';
import React from 'react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockUseSettings = vi.fn();
vi.mock('@/hooks/useScoreholioLive', () => ({
  useScoreholioLiveSettings: () => mockUseSettings(),
  useScoreholioPublicOverlayKey: () => ({ data: null }),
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
});
