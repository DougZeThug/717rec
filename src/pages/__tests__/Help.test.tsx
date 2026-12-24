import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Help from '../Help';

const mockUseAdminAccess = vi.fn();
const mockHelpState = vi.fn();

vi.mock('react-helmet-async', () => ({
  Helmet: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/hooks/useAdminAccess', () => ({ useAdminAccess: () => mockUseAdminAccess() }));
vi.mock('@/hooks/usePowerScoreWeights', () => ({
  usePowerScoreWeights: () => ({ win: 40, sos: 45, game: 15 }),
}));
vi.mock('@/components/help/HelpQuickLinks', () => ({
  HelpQuickLinks: () => <p>Quick Links</p>,
  HelpStartHere: () => <p>Start Here</p>,
}));
vi.mock('@/components/help/HelpAdminCTA', () => ({ HelpAdminCTA: () => <p>Admin CTA</p> }));
vi.mock('@/components/help/sections/WelcomeSection', () => ({
  WelcomeSection: () => <p>Welcome Section</p>,
}));
vi.mock('@/components/help/sections/StandingsSection', () => ({
  StandingsSection: () => <p>Standings Section</p>,
}));
vi.mock('@/components/help/sections/ScheduleSection', () => ({
  ScheduleSection: () => <p>Schedule Section</p>,
}));
vi.mock('@/components/help/sections/TeamsSection', () => ({
  TeamsSection: () => <p>Teams Section</p>,
}));
vi.mock('@/components/help/sections/PlayoffsSection', () => ({
  PlayoffsSection: () => <p>Playoffs Section</p>,
}));
vi.mock('@/components/help/sections/MessageBoardSection', () => ({
  MessageBoardSection: () => <p>Message Board Section</p>,
}));
vi.mock('@/components/help/sections/HistorySection', () => ({
  HistorySection: () => <p>History Section</p>,
}));
vi.mock('@/components/help/sections/AccessibilitySection', () => ({
  AccessibilitySection: () => <p>Accessibility Section</p>,
}));
vi.mock('@/components/help/sections/FAQSection', () => ({ FAQSection: () => <p>FAQ Section</p> }));
vi.mock('@/components/help/sections/admin/AdminSections', () => ({
  AdminSections: () => {
    const state = mockHelpState();
    if (state.isLoading) return <p>Loading admin help...</p>;
    return <p>Admin Help</p>;
  },
}));
vi.mock('@/components/ui/accordion', () => ({
  Accordion: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const createTestQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

const renderPage = () => {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Help />
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe('Help page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAdminAccess.mockReturnValue({ isAdminAccessGranted: true });
    mockHelpState.mockReturnValue({ isLoading: false });
  });

  it('shows loading state for admin help block', async () => {
    mockHelpState.mockReturnValue({ isLoading: true });
    renderPage();
    expect(await screen.findByText('Loading admin help...')).toBeInTheDocument();
  });

  it('shows happy path render', async () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Help & Getting Started' })).toBeInTheDocument();
    expect(await screen.findByText('Admin Help')).toBeInTheDocument();
  });

  it('puts Start here first, then the topics, then Quick Navigation above the admin card', () => {
    const { container } = renderPage();
    const text = container.textContent ?? '';
    const order = ['Start Here', 'Welcome Section', 'FAQ Section', 'Quick Links', 'Admin CTA'].map(
      (part) => text.indexOf(part)
    );
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('shows non-admin empty/error branch without admin sections', () => {
    mockUseAdminAccess.mockReturnValue({ isAdminAccessGranted: false });
    renderPage();
    expect(screen.queryByText('Admin Help')).not.toBeInTheDocument();
    expect(screen.queryByText('Admin CTA')).not.toBeInTheDocument();
  });
});
