import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { openRadixTrigger } from '@/test/radix';
import { Team } from '@/types';

import { TeamCardGrid } from '../TeamCardGrid';

let isAdminAccessGranted = false;
let isMobile = false;

vi.mock('framer-motion', () => ({
  m: {
    div: React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
      ({ children, className }, ref) => (
        <div ref={ref} className={className}>
          {children}
        </div>
      )
    ),
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({ isAdminAccessGranted }),
}));
vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => isMobile }));

/** Radix drives the actions menu. */
beforeAll(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

const makeTeam = (overrides: Partial<Team> = {}): Team =>
  ({
    id: 't1',
    name: 'Bag Fumblers',
    wins: 5,
    losses: 2,
    power_score: 72.45,
    divisionName: 'Competitive',
    imageUrl: 'https://example.test/logo.png',
    ...overrides,
  }) as Team;

const renderCard = (props: Partial<React.ComponentProps<typeof TeamCardGrid>> = {}) =>
  render(
    <MemoryRouter>
      <TeamCardGrid team={makeTeam()} {...props} />
    </MemoryRouter>
  );

describe('TeamCardGrid', () => {
  beforeEach(() => {
    isAdminAccessGranted = false;
    isMobile = false;
  });

  describe('what it shows', () => {
    it('names the team and links the name to its page', () => {
      renderCard();

      const heading = screen.getByRole('heading', { name: 'Bag Fumblers' });
      expect(heading).toBeInTheDocument();
      expect(heading.closest('a')).toHaveAttribute('href', '/teams/bag-fumblers');
    });

    // jsdom does no layout, so this pins the classes. A long name ("Burning Holes &
    // Taking Souls", or one long unbroken word) wraps to two lines instead of being cut
    // to one, and the record sits at the foot of the card, level with its neighbours.
    it.each([false, true])('lets a long name wrap to two lines (phone: %s)', (phone) => {
      isMobile = phone;
      renderCard({ team: makeTeam({ name: 'Burning Holes & Taking Souls' }) });

      const heading = screen.getByRole('heading', { name: 'Burning Holes & Taking Souls' });
      expect(heading).toHaveClass('line-clamp-2', '[overflow-wrap:anywhere]');
      expect(heading).not.toHaveClass('truncate');
      expect(heading).toHaveAttribute('title', 'Burning Holes & Taking Souls');
      expect(screen.getByText('5-2').closest('.mt-auto')).not.toBeNull();
    });

    // jsdom does no layout, so this pins the classes. The link was about 25px tall on a phone;
    // hit-area-44 grows the tap area, and the negative margin cancels the padding so the card
    // does not grow.
    it('gives the name link a 44px tap area without moving the card layout', () => {
      renderCard();

      const link = screen.getByRole('heading', { name: 'Bag Fumblers' }).closest('a');
      expect(link).toHaveClass('hit-area-44', 'py-1.5', '-my-1.5');
    });

    it('shows the record and the power score to one decimal', () => {
      renderCard();

      expect(screen.getByText('5-2')).toBeInTheDocument();
      expect(screen.getByText('72.5')).toBeInTheDocument();
    });

    it('shows a dash, not N/A, for a team with no power score yet', () => {
      renderCard({ team: makeTeam({ power_score: null }) });

      expect(screen.getByText('Power').nextElementSibling).toHaveTextContent('—');
      expect(screen.queryByText('N/A')).not.toBeInTheDocument();
    });

    it('shows the division on its badge', () => {
      renderCard();

      expect(screen.getByText('Competitive')).toBeInTheDocument();
    });

    it('leaves the badge off a team with no division', () => {
      renderCard({ team: makeTeam({ divisionName: null }) });

      expect(screen.queryByText('Competitive')).not.toBeInTheDocument();
    });

    it.each([
      ['Competitive', 'competitive'],
      ['Intermediate', 'intermediate'],
      ['Recreational', 'recreational'],
      ['Summer Rec', 'recreational'],
    ])('gives the %s badge its own colour', (divisionName, variant) => {
      renderCard({ team: makeTeam({ divisionName }) });

      // Each division reads its variant off the name, case-insensitively, and
      // anything unrecognised falls back to recreational rather than crashing.
      // (On paper every division tag is ink, so the variant is read off the tag.)
      expect(screen.getByText(divisionName)).toHaveAttribute('data-variant', variant);
    });
  });

  describe('on a phone', () => {
    it('drops to the record alone, with no stats grid and no menu', () => {
      isMobile = true;
      isAdminAccessGranted = true;
      renderCard({ onEdit: vi.fn() });

      expect(screen.getByText('5-2')).toBeInTheDocument();
      expect(screen.queryByText('Power')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Open menu' })).not.toBeInTheDocument();
    });
  });

  describe('the actions menu', () => {
    it('offers only View Details to a visitor', async () => {
      renderCard({ onEdit: vi.fn(), onDelete: vi.fn() });

      await openRadixTrigger(screen.getByRole('button', { name: 'Open menu' }));

      expect(await screen.findByRole('menuitem', { name: /View Details/ })).toBeInTheDocument();
      expect(screen.queryByRole('menuitem', { name: /Edit/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('menuitem', { name: /Delete/ })).not.toBeInTheDocument();
    });

    it('offers Edit and Delete to an admin, and hands back the right team', async () => {
      const user = userEvent.setup();
      const onEdit = vi.fn();
      const onDelete = vi.fn();
      isAdminAccessGranted = true;
      renderCard({ onEdit, onDelete });

      await openRadixTrigger(screen.getByRole('button', { name: 'Open menu' }));
      await user.click(await screen.findByRole('menuitem', { name: /Edit/ }));
      expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }));

      await openRadixTrigger(screen.getByRole('button', { name: 'Open menu' }));
      await user.click(await screen.findByRole('menuitem', { name: /Delete/ }));
      expect(onDelete).toHaveBeenCalledWith('t1');
    });

    // A focused row is an ink bar on paper, so Delete turns cream there, as it
    // did through paper.css.
    it('colours the focused Delete row cream', async () => {
      isAdminAccessGranted = true;
      renderCard({ onDelete: vi.fn() });

      await openRadixTrigger(screen.getByRole('button', { name: 'Open menu' }));

      const deleteRow = await screen.findByRole('menuitem', { name: /Delete/ });
      expect(deleteRow).toHaveClass('text-destructive-text', 'focus:text-paper-cream');
      expect(deleteRow).not.toHaveClass('focus:text-destructive-text');
    });

    it('hides Edit from an admin when the page passed no edit handler', async () => {
      isAdminAccessGranted = true;
      renderCard({ onDelete: vi.fn() });

      await openRadixTrigger(screen.getByRole('button', { name: 'Open menu' }));

      expect(await screen.findByRole('menuitem', { name: /Delete/ })).toBeInTheDocument();
      expect(screen.queryByRole('menuitem', { name: /Edit/ })).not.toBeInTheDocument();
    });
  });

  describe('the card surface', () => {
    const header = (c: HTMLElement) => c.querySelector('.overflow-hidden') as HTMLElement;

    it('washes the header and body in the theme tint on a normal page', () => {
      const { container } = renderCard();

      expect(header(container).className).toContain('bg-gradient-to-br');
      // The sheen behind the name and stats, written once as tokens.
      expect(container.innerHTML).toContain('from-muted to-card');
    });
  });
});
