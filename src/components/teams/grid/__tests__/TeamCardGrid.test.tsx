import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { openRadixTrigger } from '@/test/radix';
import { Team } from '@/types';
import type { TeamSeasonResult } from '@/types/teamAdvancedStats';

import { LastSeasonContext, type LastSeasonLookup } from '../../shared/useLastSeasonRecord';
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

    it('leaves Power out for a team with no power score yet', () => {
      renderCard({ team: makeTeam({ power_score: null }) });

      expect(screen.getByText('5-2')).toBeInTheDocument();
      expect(screen.queryByText('Power')).not.toBeInTheDocument();
      expect(screen.queryByText('—')).not.toBeInTheDocument();
    });

    it('prints the number labels in plain sentence case', () => {
      renderCard();

      for (const label of ['Record', 'Power']) {
        expect(screen.getByText(label)).toHaveClass('text-muted-foreground');
        expect(screen.getByText(label)).not.toHaveClass('uppercase');
      }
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

  // Off-season: no team has a result this season (v_team_details reads 0-0 and
  // no score), so the Teams page hands the cards each team's last season.
  describe('with no result this season', () => {
    const offSeason = makeTeam({ wins: 0, losses: 0, power_score: null });
    const fall = (overrides: Partial<TeamSeasonResult> = {}): TeamSeasonResult => ({
      seasonId: 's-fall',
      seasonName: 'Fall 2026',
      divisionName: 'Competitive',
      matchWins: 12,
      matchLosses: 4,
      gameWins: 26,
      gameLosses: 11,
      powerScore: 71.25,
      playoffRank: null,
      isChampion: false,
      isRunnerUp: false,
      ...overrides,
    });
    const renderWith = (lookup: LastSeasonLookup, team: Team = offSeason) =>
      render(
        <MemoryRouter>
          <LastSeasonContext.Provider value={lookup}>
            <TeamCardGrid team={team} />
          </LastSeasonContext.Provider>
        </MemoryRouter>
      );
    const answered = (season?: TeamSeasonResult): LastSeasonLookup => ({
      byTeam: new Map(season ? [['t1', season]] : []),
      failed: false,
    });

    it.each([false, true])(
      'shows last season by name with its record, never 0-0 (phone: %s)',
      (phone) => {
        isMobile = phone;
        renderWith(answered(fall()));

        expect(screen.getByText('Fall 2026')).toBeInTheDocument();
        expect(screen.getByText('12–4')).toBeInTheDocument();
        expect(screen.queryByText('0-0')).not.toBeInTheDocument();
      }
    );

    // The season name heads the record and the score, so the score reads as
    // last season's.
    it("shows last season's Power Score under the season name", () => {
      renderWith(answered(fall()));

      const season = screen.getByText('Fall 2026').parentElement;
      expect(season).toHaveTextContent('Fall 202612–4Power 71.3');
      expect(screen.queryByText('Record')).not.toBeInTheDocument();
    });

    it.each([
      ['the score is unknown', answered(fall({ powerScore: null }))],
      ['the season was only ties', answered(fall({ matchWins: 0, matchLosses: 0 }))],
      ['the team is new', answered()],
      ['the read is loading', { byTeam: undefined, failed: false }],
      ['the read failed', { byTeam: undefined, failed: true }],
    ])('leaves Power out when %s', (_why, lookup) => {
      renderWith(lookup);

      expect(screen.queryByText('Power')).not.toBeInTheDocument();
      expect(screen.queryByText('—')).not.toBeInTheDocument();
    });

    it.each([false, true])('shows a season of only ties as ties only (phone: %s)', (phone) => {
      isMobile = phone;
      renderWith(answered(fall({ matchWins: 0, matchLosses: 0, powerScore: null })));

      expect(screen.getByText('Fall 2026')).toBeInTheDocument();
      expect(screen.getByText('Ties only')).toBeInTheDocument();
      expect(screen.queryByText(/0[-–]0/u)).not.toBeInTheDocument();
    });

    it.each([false, true])('names a team with no past season a new team (phone: %s)', (phone) => {
      isMobile = phone;
      renderWith(answered());

      expect(screen.getByText('New team')).toBeInTheDocument();
      expect(screen.getByText('No games yet')).toBeInTheDocument();
    });

    it.each([false, true])('holds the record slot while the read loads (phone: %s)', (phone) => {
      isMobile = phone;
      const { container } = renderWith({ byTeam: undefined, failed: false });

      expect(screen.getByText('Record')).toBeInTheDocument();
      expect(container.querySelector('.paper-skel')).not.toBeNull();
      expect(screen.queryByText('0-0')).not.toBeInTheDocument();
      expect(screen.queryByText('New team')).not.toBeInTheDocument();
    });

    it.each([false, true])(
      'says the record is unavailable when the read failed (phone: %s)',
      (phone) => {
        isMobile = phone;
        renderWith({ byTeam: undefined, failed: true });

        expect(screen.getByText('Record')).toBeInTheDocument();
        expect(screen.getByText('Unavailable')).toBeInTheDocument();
        expect(screen.queryByText('0-0')).not.toBeInTheDocument();
      }
    );

    it('leaves a team with a result this season unchanged', () => {
      renderWith(answered(fall()), makeTeam());

      expect(screen.getByText('5-2')).toBeInTheDocument();
      expect(screen.getByText('72.5')).toBeInTheDocument();
      expect(screen.queryByText('Fall 2026')).not.toBeInTheDocument();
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

  describe('the team picture', () => {
    it.each([false, true])('shows the initials when there is no picture (phone: %s)', (phone) => {
      isMobile = phone;
      renderCard({ team: makeTeam({ imageUrl: null, logoUrl: null }) });

      expect(screen.getByText('BF')).toBeInTheDocument();
    });

    // The name link is the card's one tab stop, as on the list card.
    it('links the picture too, outside the tab order and hidden from screen readers', () => {
      const { container } = renderCard();

      const links = container.querySelectorAll('a[href="/teams/bag-fumblers"]');
      expect(links).toHaveLength(2);
      expect(links[0]).toHaveAttribute('tabindex', '-1');
      expect(links[0]).toHaveAttribute('aria-hidden', 'true');
      expect(screen.getAllByRole('link')).toHaveLength(1);
    });
  });
});
