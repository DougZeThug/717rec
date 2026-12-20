import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { HeadToHeadData } from '@/hooks/useBatchHeadToHead';

import { MatchHeadToHead } from '../MatchHeadToHead';

const baseProps = {
  team1Name: 'Thunder Cats',
  team2Name: 'Storm Hawks',
  isBatchLoading: false,
};

const makeH2H = (overrides: Partial<HeadToHeadData> = {}): HeadToHeadData => ({
  team1Wins: 0,
  team2Wins: 0,
  totalMatches: 0,
  team1GameWins: 0,
  team2GameWins: 0,
  isFirstMeeting: false,
  ...overrides,
});

describe('MatchHeadToHead', () => {
  it('renders the skeleton loading state while batch data is loading', () => {
    const { container } = render(
      <MatchHeadToHead {...baseProps} prefetchedData={null} isBatchLoading />
    );

    // Skeleton uses the h-4 w-32 classes the component passes in.
    expect(container.querySelector('.h-4.w-32')).not.toBeNull();
    expect(screen.queryByText('H2H:')).not.toBeInTheDocument();
  });

  it('renders nothing when prefetched data is null', () => {
    const { container } = render(<MatchHeadToHead {...baseProps} prefetchedData={null} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders the leading team, series score, and rivalry tag for a close series', () => {
    render(
      <MatchHeadToHead
        {...baseProps}
        prefetchedData={makeH2H({ team1Wins: 3, team2Wins: 2, totalMatches: 5 })}
      />
    );

    expect(screen.getByText('H2H:')).toBeInTheDocument();
    // team1 leads (3 > 2), so team1Name is highlighted.
    expect(screen.getByText('Thunder Cats')).toBeInTheDocument();
    expect(screen.getByText(/leads the series 3–2/u)).toBeInTheDocument();
    // 3-2 over 5 games => close series => "Rivalry" tag.
    expect(screen.getByText('Rivalry')).toBeInTheDocument();
  });

  // Plain words: an even series is "even", not "tied" (a tie is a match result).
  it('calls an even series even', () => {
    render(
      <MatchHeadToHead
        {...baseProps}
        prefetchedData={makeH2H({ team1Wins: 2, team2Wins: 2, totalMatches: 4 })}
      />
    );

    expect(screen.getByText('Series even, 2–2')).toBeInTheDocument();
    expect(screen.queryByText(/tied/u)).not.toBeInTheDocument();
  });

  it('renders "First meeting" for first-meeting data with no rivalry tag', () => {
    render(
      <MatchHeadToHead
        {...baseProps}
        prefetchedData={makeH2H({ isFirstMeeting: true, totalMatches: 0 })}
      />
    );

    expect(screen.getByText('H2H:')).toBeInTheDocument();
    expect(screen.getByText('First meeting')).toBeInTheDocument();
    expect(screen.queryByText('Rivalry')).not.toBeInTheDocument();
  });

  it('updates the displayed H2H text when re-rendered with different data', () => {
    const { rerender } = render(
      <MatchHeadToHead
        {...baseProps}
        prefetchedData={makeH2H({ team1Wins: 3, team2Wins: 2, totalMatches: 5 })}
      />
    );

    expect(screen.getByText(/leads the series 3–2/u)).toBeInTheDocument();

    rerender(
      <MatchHeadToHead
        {...baseProps}
        prefetchedData={makeH2H({ isFirstMeeting: true, totalMatches: 0 })}
      />
    );

    expect(screen.getByText('First meeting')).toBeInTheDocument();
    expect(screen.queryByText(/leads the series 3–2/u)).not.toBeInTheDocument();
  });
});
