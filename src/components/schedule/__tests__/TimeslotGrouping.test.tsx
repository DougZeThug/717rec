import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { TeamTimeslot } from '@/types';

const theme = vi.hoisted(() => ({ isWinterTheme: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalThemeBase: () => theme,
}));

import TimeslotGrouping from '../TimeslotGrouping';

const makeTeamTimeslot = (overrides: Partial<TeamTimeslot> = {}): TeamTimeslot => ({
  id: 'ts-1',
  match_date: '2026-07-04',
  timeslot: '10:00 AM',
  team_id: 'team-1',
  created_at: '2026-06-01T00:00:00.000Z',
  is_back_to_back: false,
  is_double_header: false,
  pair_slot: null,
  match_sequence: null,
  teams: {
    id: 'team-1',
    name: 'Wolves',
    logo_url: null,
    image_url: null,
    divisionName: 'Gold',
  },
  ...overrides,
});

const renderWithRouter = (ui: ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('TimeslotGrouping', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    theme.isWinterTheme = false;
  });

  it('renders the loading state while data is loading', () => {
    renderWithRouter(<TimeslotGrouping groupedTimeslots={{}} isLoading />);

    expect(screen.getByText('Loading timeslots...')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('renders the empty state when there are no timeslots', () => {
    renderWithRouter(<TimeslotGrouping groupedTimeslots={{}} isLoading={false} />);

    expect(screen.getByText('No timeslots scheduled for this date.')).toBeInTheDocument();
    // The card radius token: square on paper, 12px in winter (the old rounded-xl).
    const box = screen.getByText('No timeslots scheduled for this date.').parentElement;
    expect(box).toHaveClass('rounded-card');
    expect(box).not.toHaveClass('rounded-xl');
  });

  it('keeps the literal gradient classes on the timeslot card (the winter theme matches them)', () => {
    const grouped: Record<string, TeamTimeslot[]> = { '10:00 AM': [makeTeamTimeslot()] };

    renderWithRouter(<TimeslotGrouping groupedTimeslots={grouped} isLoading={false} />);

    const card = screen.getByText('10:00 AM').closest('[class*="from-muted"]');
    expect(card).toHaveClass('bg-gradient-to-br', 'from-muted', 'to-card');
  });

  it('renders the timeslot header and team rows for grouped data', () => {
    const grouped: Record<string, TeamTimeslot[]> = {
      '10:00 AM': [
        makeTeamTimeslot({ id: 'ts-1', team_id: 'team-1' }),
        makeTeamTimeslot({
          id: 'ts-2',
          team_id: 'team-2',
          teams: {
            id: 'team-2',
            name: 'Hawks',
            logo_url: null,
            image_url: null,
            divisionName: 'Silver',
          },
        }),
      ],
    };

    renderWithRouter(<TimeslotGrouping groupedTimeslots={grouped} isLoading={false} />);

    // Timeslot header + team count badge.
    expect(screen.getByText('10:00 AM')).toBeInTheDocument();
    expect(screen.getByText('2 teams')).toBeInTheDocument();

    // Team names render (both mobile + desktop layouts render in jsdom).
    expect(screen.getAllByText('Wolves').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Hawks').length).toBeGreaterThan(0);
  });

  it('collapses and expands the timeslot section when the header is clicked', () => {
    const grouped: Record<string, TeamTimeslot[]> = {
      '10:00 AM': [makeTeamTimeslot({ id: 'ts-1', team_id: 'team-1' })],
    };

    renderWithRouter(<TimeslotGrouping groupedTimeslots={grouped} isLoading={false} />);

    // First (and only) timeslot is expanded by default, so content is visible.
    expect(screen.getAllByText('Wolves').length).toBeGreaterThan(0);

    const trigger = screen.getByText('10:00 AM').closest('button');
    expect(trigger).not.toBeNull();

    // Collapse: Radix unmounts the CollapsibleContent when closed (no animation in jsdom).
    fireEvent.click(trigger as HTMLButtonElement);
    expect(screen.queryByText('Wolves')).not.toBeInTheDocument();

    // Expand again: content returns.
    fireEvent.click(trigger as HTMLButtonElement);
    expect(screen.getAllByText('Wolves').length).toBeGreaterThan(0);
  });

  const byeGroup = (): Record<string, TeamTimeslot[]> => ({
    BYE: [
      makeTeamTimeslot({
        id: 'ts-bye',
        team_id: 'team-3',
        timeslot: 'BYE',
        teams: {
          id: 'team-3',
          name: 'Bears',
          logo_url: null,
          image_url: null,
          divisionName: 'Bronze',
        },
      }),
    ],
  });

  it('renders bye-week teams with the BYE WEEK header', () => {
    const grouped = byeGroup();

    renderWithRouter(<TimeslotGrouping groupedTimeslots={grouped} isLoading={false} />);

    expect(screen.getByText('BYE WEEK')).toBeInTheDocument();
    const bearsMatches = screen.getAllByText('Bears');
    expect(bearsMatches.length).toBeGreaterThan(0);
    // Bye-week rows carry the "Not playing this week" caption (desktop layout).
    expect(screen.getByText('Not playing this week')).toBeInTheDocument();
  });

  // A second bye row is striped for the theme, a team with no name reads
  // "Unknown Team", and the BYE WEEK header folds the section.
  it.each([
    [false, 'bg-orange-100/50'],
    [true, 'bg-orange-900/20'],
  ])('stripes the second bye row and folds the bye section (winter %s)', (winter, stripe) => {
    theme.isWinterTheme = winter;
    const grouped = byeGroup();
    grouped.BYE.push(
      makeTeamTimeslot({
        id: 'ts-bye-2',
        team_id: 'team-4',
        timeslot: 'BYE',
        teams: { id: 'team-4', name: '', logo_url: null, image_url: null, divisionName: '' },
      })
    );
    const { container } = renderWithRouter(
      <TimeslotGrouping groupedTimeslots={grouped} isLoading={false} />
    );

    expect(container.querySelector(`[class~="${stripe}"]`)).toBeInTheDocument();
    expect(screen.getAllByText('Unknown Team').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByText('BYE WEEK').closest('button') as HTMLButtonElement);
    expect(screen.queryByText('Not playing this week')).not.toBeInTheDocument();
  });

  // orange-600 on the bye rows was about 3:1. The theme's primary text reads
  // at 5.9:1 or better; winter keeps its own orange.
  it.each([
    [false, 'text-primary-text', 'text-orange-600'],
    [true, 'text-orange-400', 'text-primary-text'],
  ])('colours the bye caption for the theme (winter %s)', (winter, colour, notColour) => {
    theme.isWinterTheme = winter;
    renderWithRouter(<TimeslotGrouping groupedTimeslots={byeGroup()} isLoading={false} />);

    expect(screen.getByText('Not playing this week')).toHaveClass(colour);
    expect(screen.getByText('Not playing this week')).not.toHaveClass(notColour);
  });
});
