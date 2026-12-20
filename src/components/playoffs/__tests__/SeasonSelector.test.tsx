import { render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import SeasonSelector from '../SeasonSelector';

const { mockUseSeasons } = vi.hoisted(() => ({ mockUseSeasons: vi.fn() }));

vi.mock('@/hooks/useSeasons', () => ({ useSeasons: () => mockUseSeasons() }));

const seasons = [
  { id: 's1', name: 'Fall 2026', is_active: true },
  { id: 's2', name: 'Spring 2026', is_active: false },
];

describe('SeasonSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing while seasons load', () => {
    mockUseSeasons.mockReturnValue({ data: undefined, isLoading: true });
    const { container } = render(
      <SeasonSelector selectedSeasonId={null} onSeasonChange={vi.fn()} />
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when there is only one season to pick', () => {
    mockUseSeasons.mockReturnValue({ data: [seasons[0]], isLoading: false });
    const { container } = render(<SeasonSelector selectedSeasonId="s1" onSeasonChange={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('labels the picker with the season it shows', () => {
    mockUseSeasons.mockReturnValue({ data: seasons, isLoading: false });
    render(<SeasonSelector selectedSeasonId="s1" onSeasonChange={vi.fn()} />);

    expect(screen.getByLabelText('Season:')).toBeInTheDocument();
  });

  // jsdom does no layout, so this pins the classes. The picker is 44px tall; it shrinks to 40px
  // from md up only with a mouse, so a touch tablet keeps the 44px tap size.
  it('is 44px tall, and 40px only from md up with a mouse', () => {
    mockUseSeasons.mockReturnValue({ data: seasons, isLoading: false });
    render(<SeasonSelector selectedSeasonId="s1" onSeasonChange={vi.fn()} />);

    const picker = screen.getByLabelText('Season:');
    expect(picker).toHaveClass('h-11', 'md:pointer-fine:h-10');
    expect(picker).not.toHaveClass('md:h-10');
  });

  it('shows the name of the selected season', () => {
    mockUseSeasons.mockReturnValue({ data: seasons, isLoading: false });
    render(<SeasonSelector selectedSeasonId="s2" onSeasonChange={vi.fn()} />);

    expect(screen.getByLabelText('Season:')).toHaveTextContent('Spring 2026');
  });

  // With no season chosen the page lists every season's brackets (the archive).
  it('says "All seasons" when no season is chosen', () => {
    mockUseSeasons.mockReturnValue({ data: seasons, isLoading: false });
    render(<SeasonSelector selectedSeasonId={null} onSeasonChange={vi.fn()} />);

    expect(screen.getByLabelText('Season:')).toHaveTextContent('All seasons');
  });

  it('falls back to the "Select season" hint when the id is not a real season', () => {
    mockUseSeasons.mockReturnValue({ data: seasons, isLoading: false });
    render(<SeasonSelector selectedSeasonId="typo-id" onSeasonChange={vi.fn()} />);

    expect(screen.getByLabelText('Season:')).toHaveTextContent('Select season');
  });

  // The Playoffs page mounts the selector twice. Each copy needs its own id, or
  // the label of one points at the other.
  it('gives each mounted copy its own id so every label points at its own picker', () => {
    mockUseSeasons.mockReturnValue({ data: seasons, isLoading: false });
    render(
      <>
        <SeasonSelector selectedSeasonId="s1" onSeasonChange={vi.fn()} />
        <SeasonSelector selectedSeasonId="s1" onSeasonChange={vi.fn()} />
      </>
    );

    const [first, second] = screen.getAllByLabelText('Season:');
    expect(first.id).not.toBe(second.id);
  });
});
