import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PAGE_FRAME } from '@/components/layout/pageFrame';
import useScrollRestoration from '@/hooks/useScrollRestoration';

import History from '../History';

const mockUseIsMobile = vi.fn();
const mockHistoryState = vi.fn();

vi.mock('react-helmet-async', () => ({
  Helmet: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => mockUseIsMobile() }));
vi.mock('@/hooks/useScrollRestoration', () => ({ default: vi.fn() }));
const mockIsReturnToHistory = vi.hoisted(() => vi.fn(() => false));
vi.mock('@/components/history/useScrollToLinkedSeason', () => ({
  isReturnToHistory: mockIsReturnToHistory,
}));

vi.mock('@/components/layout/PageLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/layout/PageHeader', () => ({
  default: ({ title, description }: { title: string; description?: string }) => (
    <header>
      <h1>{title}</h1>
      {description ? <p>{description}</p> : null}
    </header>
  ),
}));
vi.mock('@/components/history/HistoryPageContent', () => ({
  default: () => {
    const state = mockHistoryState();
    if (state.isLoading) return <p>Loading history...</p>;
    if (state.isEmpty) return <p>No historical data available</p>;
    return <p>Season history content</p>;
  },
}));

const createTestQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

const renderPage = (entry = '/history') => {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[entry]}>
        <History />
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe('History page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsReturnToHistory.mockReturnValue(false);
    mockUseIsMobile.mockReturnValue(false);
    mockHistoryState.mockReturnValue({ isLoading: false, isEmpty: false });
  });

  it('shows loading state', () => {
    mockHistoryState.mockReturnValue({ isLoading: true, isEmpty: false });
    renderPage();
    expect(screen.getByText('Loading history...')).toBeInTheDocument();
  });

  it('shows happy path render for desktop', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Season History' })).toBeInTheDocument();
    expect(screen.getByText('Season history content')).toBeInTheDocument();
  });

  it('puts the saved scroll position back on a plain visit', () => {
    renderPage();
    expect(useScrollRestoration).toHaveBeenCalledWith('/history', true);
  });

  it('lets a fresh link to one season win over the saved scroll position', () => {
    renderPage('/history#season-abc');
    expect(useScrollRestoration).toHaveBeenCalledWith('/history', false);
  });

  it('puts the saved scroll position back on a return to a season link', () => {
    mockIsReturnToHistory.mockReturnValue(true);
    renderPage('/history#season-abc');
    expect(useScrollRestoration).toHaveBeenCalledWith('/history', true);
  });

  it('shows empty-state branch when history content is unavailable', () => {
    mockHistoryState.mockReturnValue({ isLoading: false, isEmpty: true });
    renderPage();
    expect(screen.getByText('No historical data available')).toBeInTheDocument();
  });

  // Phone polish wave 6: the title used to sit outside the padded container,
  // so on a phone it started at a different edge from the cards below.
  it('puts the page title in the same frame as the content, with no breadcrumb above it', () => {
    mockUseIsMobile.mockReturnValue(true);
    mockHistoryState.mockReturnValue({ isLoading: false, isEmpty: true });
    renderPage();

    const frame = screen.getByRole('heading', { name: 'Season History' }).closest('.max-w-7xl');
    expect(frame).toHaveClass(...PAGE_FRAME.split(' '));
    expect(frame).toContainElement(screen.getByText('No historical data available'));
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).not.toBeInTheDocument();
  });
});
