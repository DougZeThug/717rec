import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockIsMobile = vi.hoisted(() => ({ value: true }));
// The brackets the team played in, for the seal dialog's "View Fall 2026 bracket".
const mockBrackets = vi.hoisted(() => ({
  value: undefined as Array<{ bracketId: string; seasonId: string; drawable: boolean }> | undefined,
}));

vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => mockIsMobile.value }));
vi.mock('@/hooks/history/useTeamPlayoffBrackets', () => ({
  useTeamPlayoffBrackets: () => ({ data: mockBrackets.value }),
}));

import type { TeamBadgeEvent } from '@/types/badges';

import { TeamBadge } from '../TeamBadge';

const badge = (overrides: Partial<TeamBadgeEvent> = {}): TeamBadgeEvent => ({
  id: 'badge-1',
  team_id: 'team-1',
  badge_type: 'recreational_champion',
  season_id: 'season-1',
  awarded_at: '2025-06-15T12:00:00Z',
  metadata: {},
  is_active: true,
  created_at: '2025-06-15T12:00:00Z',
  ...overrides,
});

describe('TeamBadge on a phone', () => {
  beforeEach(() => {
    mockIsMobile.value = true;
  });

  it('opens a dialog with the badge name and season details when tapped', async () => {
    const user = userEvent.setup();
    const { container } = render(<TeamBadge badge={badge()} />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(container.firstElementChild as HTMLElement);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAccessibleName('Recreational Champion');
    // The line under the title is the season alone: the title is not said twice.
    expect(dialog).toHaveAccessibleDescription('2025');
    expect(dialog).not.toHaveTextContent('2025 Recreational Champion');
  });

  it('uses the season and division saved on the badge in the dialog', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TeamBadge
        badge={badge({
          badge_type: 'intermediate_champion',
          metadata: { division: 'Intermediate High', season: 'Summer 1 2025' },
        })}
      />
    );

    await user.click(container.firstElementChild as HTMLElement);

    // The saved division is finer than the badge type, so the title names it.
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAccessibleName('Intermediate High Champion');
    expect(dialog).toHaveAccessibleDescription('Summer 1 2025');
  });

  it('shows the plain badge description for a non-championship badge', async () => {
    const user = userEvent.setup();
    const { container } = render(<TeamBadge badge={badge({ badge_type: 'hot_streak' })} />);

    await user.click(container.firstElementChild as HTMLElement);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Hot Streak');
    expect(dialog).toHaveTextContent('Currently on a winning streak of 4+ matches');
  });
});

describe('TeamBadge as a keyboard control on a phone', () => {
  beforeEach(() => {
    mockIsMobile.value = true;
  });

  it('is a real button named after the badge', () => {
    render(<TeamBadge badge={badge()} />);

    const button = screen.getByRole('button', { name: 'Recreational Champion' });
    expect(button.tagName).toBe('BUTTON');
    expect(button).toHaveAttribute('type', 'button');
    // Grows the tap area to 44px without changing the drawn size.
    expect(button).toHaveClass('hit-area-44');
  });

  it('shows a focus ring when it takes keyboard focus', () => {
    render(<TeamBadge badge={badge()} />);

    expect(screen.getByRole('button', { name: 'Recreational Champion' })).toHaveClass(
      'focus-visible:ring-2'
    );
  });

  it('is reached with Tab and opens the dialog with Enter', async () => {
    const user = userEvent.setup();
    render(<TeamBadge badge={badge()} />);

    await user.tab();
    expect(screen.getByRole('button', { name: 'Recreational Champion' })).toHaveFocus();

    await user.keyboard('{Enter}');

    expect(await screen.findByRole('dialog')).toHaveAccessibleDescription('2025');
  });

  it('opens the dialog with Space', async () => {
    const user = userEvent.setup();
    render(<TeamBadge badge={badge()} />);

    await user.tab();
    await user.keyboard(' ');

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('gives focus back to the badge when the dialog closes', async () => {
    const user = userEvent.setup();
    render(<TeamBadge badge={badge()} />);

    await user.tab();
    await user.keyboard('{Enter}');
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Recreational Champion' })).toHaveFocus();
  });

  it('stays a plain element when it sits inside a link (interactive off)', async () => {
    const user = userEvent.setup();
    render(
      <a href="/teams/team-1" onClick={(event) => event.preventDefault()}>
        <TeamBadge badge={badge()} interactive={false} />
      </a>
    );

    // Nothing nested inside the link can be pressed or reached by Tab.
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    await user.tab();
    expect(screen.getByRole('link')).toHaveFocus();

    await user.click(screen.getByRole('link').firstElementChild as HTMLElement);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('TeamBadge season descriptions on a phone', () => {
  beforeEach(() => {
    mockIsMobile.value = true;
  });

  it.each([
    ['intermediate_champion', 'Intermediate Champion'],
    ['competitive_runner_up', 'Competitive Runner-Up'],
    ['recreational_third_place', 'Recreational Third Place'],
    ['intermediate_third_place', 'Intermediate Third Place'],
    ['competitive_champion', 'Competitive Champion'],
  ] as const)('titles %s "%s" over the season', async (badgeType, expected) => {
    const user = userEvent.setup();
    const { container } = render(<TeamBadge badge={badge({ badge_type: badgeType })} />);

    await user.click(container.firstElementChild as HTMLElement);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAccessibleName(expected);
    expect(dialog).toHaveAccessibleDescription('2025');
  });
});

describe('TeamBadge on desktop', () => {
  beforeEach(() => {
    mockIsMobile.value = false;
  });

  it('shows no dialog and keeps the badge icon visible', () => {
    const { container } = render(<TeamBadge badge={badge()} />);

    expect(container.querySelector('svg')).not.toBeNull();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a real button named after the badge, with the same focus ring as on a phone', () => {
    render(<TeamBadge badge={badge()} />);

    const button = screen.getByRole('button', { name: 'Recreational Champion' });
    expect(button.tagName).toBe('BUTTON');
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveClass(
      'focus-visible:outline-hidden',
      'focus-visible:ring-2',
      'focus-visible:ring-ring',
      'focus-visible:ring-offset-2'
    );
    // The 44px tap area is phone-only: on desktop neighbouring areas would overlap.
    expect(button).not.toHaveClass('hit-area-44');
  });

  it('is reached with Tab and shows its tooltip on keyboard focus', async () => {
    const user = userEvent.setup();
    render(<TeamBadge badge={badge()} />);

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    await user.tab();

    const button = screen.getByRole('button', { name: 'Recreational Champion' });
    expect(button).toHaveFocus();
    const tooltip = await screen.findByRole('tooltip');
    // The same words as the phone dialog: the title, then the season alone.
    expect(tooltip).toHaveTextContent(/^Recreational Champion\s*2025$/);
    // The tooltip text is also the button's description for a screen reader.
    expect(button).toHaveAttribute('aria-describedby');
  });

  it('closes the tooltip when it loses focus', async () => {
    const user = userEvent.setup();
    render(<TeamBadge badge={badge()} />);

    await user.tab();
    await screen.findByRole('tooltip');
    await user.tab();

    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
  });

  it('closes the tooltip with Escape', async () => {
    const user = userEvent.setup();
    render(<TeamBadge badge={badge()} />);

    await user.tab();
    await screen.findByRole('tooltip');
    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Recreational Champion' })).toHaveFocus();
  });

  it('opens the same dialog as a phone with Enter, a click and Space', async () => {
    const user = userEvent.setup();
    render(<TeamBadge badge={badge()} />);

    await user.tab();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog')).toHaveAccessibleDescription('2025');

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // Focus comes back to the badge, so the keyboard user keeps their place.
    expect(screen.getByRole('button', { name: 'Recreational Champion' })).toHaveFocus();

    await user.keyboard(' ');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Recreational Champion' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('leaves no tooltip on screen when focus comes back after the dialog closes', async () => {
    const user = userEvent.setup();
    render(<TeamBadge badge={badge()} />);

    await user.click(screen.getByRole('button', { name: 'Recreational Champion' }));
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Recreational Champion' })).toHaveFocus();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('stays a plain element with no tab stop when it sits inside a link (interactive off)', async () => {
    const user = userEvent.setup();
    render(
      <a href="/teams/team-1" onClick={(event) => event.preventDefault()}>
        <TeamBadge badge={badge()} interactive={false} />
      </a>
    );

    const link = screen.getByRole('link');
    const plainBadge = link.firstElementChild as HTMLElement;
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(plainBadge.tagName).toBe('DIV');
    expect(plainBadge).not.toHaveAttribute('tabindex');

    // Tab lands on the link and the next Tab leaves it: no stop inside.
    await user.tab();
    expect(link).toHaveFocus();
    await user.tab();
    expect(link).not.toHaveFocus();
    expect(document.body).toHaveFocus();

    // The hover tooltip still works for the pointer.
    await user.hover(plainBadge);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Recreational Champion');

    await user.click(plainBadge);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('TeamBadge paper look', () => {
  beforeEach(() => {
    mockIsMobile.value = false;
  });

  it('draws a paper seal with no gradient circle', () => {
    render(<TeamBadge badge={badge()} />);
    const button = screen.getByRole('button', { name: 'Recreational Champion' });
    expect(button.querySelector('[data-paper-badge="seal"]')).not.toBeNull();
    expect(button.className).not.toContain('bg-gradient-to-br');
    expect(button).not.toHaveClass('rounded-full');
  });

  // The paper look keeps the seal still: no grow on hover.
  it('does not grow on hover', () => {
    render(<TeamBadge badge={badge()} />);
    const button = screen.getByRole('button', { name: 'Recreational Champion' });
    expect(button.className).not.toContain('hover:scale');
  });

  // Two Champion seals from different seasons must not read the same.
  it('adds the saved season to the name, and leaves it out when there is none', () => {
    const { unmount } = render(
      <TeamBadge badge={badge({ metadata: { season_name: 'Fall 2026' } })} />
    );
    expect(
      screen.getByRole('button', { name: 'Recreational Champion, Fall 2026' })
    ).toBeInTheDocument();
    unmount();

    render(<TeamBadge badge={badge({ metadata: { season: 'Summer 1 2025' } })} />);
    expect(
      screen.getByRole('button', { name: 'Recreational Champion, Summer 1 2025' })
    ).toBeInTheDocument();
  });

  // Label in name: the large seal prints "CHAMPION" and "INT HIGH · FALL 2025"
  // (hidden from screen readers), so its button name uses those same words.
  it('names a large seal with the words printed on it', () => {
    const { unmount } = render(
      <TeamBadge
        badge={badge({
          badge_type: 'intermediate_champion',
          metadata: { division_name: 'Intermediate High', season_name: 'Fall 2025' },
        })}
        size="lg"
      />
    );
    const button = screen.getByRole('button', { name: 'Champion, Int High, Fall 2025' });
    expect(button.querySelector('svg text')?.textContent).toBe('CHAMPION');
    expect(button.querySelectorAll('svg text')[1]?.textContent).toBe('INT HIGH · FALL 2025');
    unmount();

    // No saved season: the seal prints the award year, and so does the name.
    render(<TeamBadge badge={badge({ badge_type: 'competitive_runner_up' })} size="lg" />);
    expect(screen.getByRole('button', { name: 'Runner-up, Comp, 2025' })).toBeInTheDocument();
  });

  // A small seal prints no words, so it keeps the full name.
  it('keeps the full name on a small seal', () => {
    render(<TeamBadge badge={badge({ metadata: { season_name: 'Fall 2026' } })} size="sm" />);
    expect(
      screen.getByRole('button', { name: 'Recreational Champion, Fall 2026' })
    ).toBeInTheDocument();
  });

  it('lets a large paper stamp size itself', () => {
    render(<TeamBadge badge={badge({ badge_type: 'hot_streak' })} size="lg" />);
    const button = screen.getByRole('button', { name: 'Hot Streak' });
    expect(button).not.toHaveClass('size-10');
    expect(button).toHaveTextContent('Hot streak');
  });

  it('shows the large stamp in the dialog', async () => {
    mockIsMobile.value = true;
    const user = userEvent.setup();
    render(<TeamBadge badge={badge()} />);
    await user.click(screen.getByRole('button', { name: 'Recreational Champion' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.querySelector('textPath')).not.toBeNull();
  });

  // The dialog prints its title in black poster type; this title's own weight
  // must not undo that.
  it('leaves the dialog title in poster weight', async () => {
    mockIsMobile.value = true;
    const user = userEvent.setup();
    render(<TeamBadge badge={badge()} />);
    await user.click(screen.getByRole('button', { name: 'Recreational Champion' }));
    const title = await screen.findByRole('heading', { name: 'Recreational Champion' });
    expect(title).toHaveClass('font-black', 'text-lg');
    expect(title).not.toHaveClass('font-semibold');
  });
});

// Cuzzo's Clinic (2026-12-19): two Competitive titles saved no season name,
// so both read "Competitive Champion" and both printed the award year, 2025.
// The linked season's name, read with the badge, tells them apart.
describe('two titles of one kind with no season saved on the badge', () => {
  const summer = badge({
    id: 'b-summer',
    badge_type: 'competitive_champion',
    season_id: 's-summer',
    season_name: 'Summer 2 2025',
  });
  const fall = badge({
    id: 'b-fall',
    badge_type: 'competitive_champion',
    season_id: 's-fall',
    season_name: 'Fall 2025',
    awarded_at: '2025-11-20T12:00:00Z',
  });

  beforeEach(() => {
    mockIsMobile.value = true;
  });

  it('names each small seal with its own season', () => {
    render(
      <>
        <TeamBadge badge={summer} />
        <TeamBadge badge={fall} />
      </>
    );
    expect(
      screen.getByRole('button', { name: 'Competitive Champion, Summer 2 2025' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Competitive Champion, Fall 2025' })
    ).toBeInTheDocument();
  });

  it('prints its own season on each large seal, not the award year', () => {
    render(
      <>
        <TeamBadge badge={summer} size="lg" />
        <TeamBadge badge={fall} size="lg" />
      </>
    );
    const printed = (name: string) =>
      screen.getByRole('button', { name }).querySelectorAll('svg text')[1]?.textContent;
    expect(printed('Champion, Comp, Summer 2 2025')).toBe('COMP · SUMMER 2 2025');
    expect(printed('Champion, Comp, Fall 2025')).toBe('COMP · FALL 2025');
  });

  it('names the season in the dialog', async () => {
    const user = userEvent.setup();
    render(<TeamBadge badge={summer} />);
    await user.click(screen.getByRole('button', { name: 'Competitive Champion, Summer 2 2025' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAccessibleDescription('Summer 2 2025');
    expect(dialog.querySelectorAll('svg text')[1]?.textContent).toBe('COMP · SUMMER 2 2025');
  });

  it('prefers the linked season to a different name saved on the badge', () => {
    render(<TeamBadge badge={{ ...summer, metadata: { season_name: 'Old name' } }} />);
    expect(
      screen.getByRole('button', { name: 'Competitive Champion, Summer 2 2025' })
    ).toBeInTheDocument();
  });

  it('keeps the saved season, then the award year, when no season is linked', () => {
    const { unmount } = render(
      <TeamBadge
        badge={{
          ...summer,
          season_id: null,
          season_name: null,
          metadata: { season: 'Spring 2025' },
        }}
        size="lg"
      />
    );
    expect(screen.getByRole('button', { name: 'Champion, Comp, Spring 2025' })).toBeInTheDocument();
    unmount();

    render(<TeamBadge badge={{ ...summer, season_id: null, season_name: null }} size="lg" />);
    expect(screen.getByRole('button', { name: 'Champion, Comp, 2025' })).toBeInTheDocument();
  });
});

// A placing seal says which season's bracket it is from; the dialog links
// there when the bracket can be drawn.
describe('TeamBadge seal dialog bracket link', () => {
  beforeEach(() => {
    mockIsMobile.value = true;
    mockBrackets.value = undefined;
  });

  const openDialog = async (b: TeamBadgeEvent) => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <TeamBadge badge={b} />
      </MemoryRouter>
    );
    await user.click(screen.getByRole('button'));
    return screen.findByRole('dialog');
  };

  it('links a title seal to the bracket the team played in that season', async () => {
    mockBrackets.value = [
      { bracketId: 'bracket-old', seasonId: 'season-0', drawable: true },
      { bracketId: 'bracket-1', seasonId: 'season-1', drawable: true },
    ];
    const dialog = await openDialog(badge({ season_name: 'Fall 2026' }));

    // The button names the season, like the line above it.
    expect(within(dialog).getByRole('link', { name: 'View Fall 2026 bracket' })).toHaveAttribute(
      'href',
      '/playoffs?season=season-1&bracket=bracket-1'
    );
  });

  it('gives a legacy bracket no link, since it cannot be drawn', async () => {
    mockBrackets.value = [{ bracketId: 'bracket-1', seasonId: 'season-1', drawable: false }];
    const dialog = await openDialog(badge());

    expect(within(dialog).queryByRole('link')).not.toBeInTheDocument();
  });

  it('gives no link while the brackets load', async () => {
    const loading = await openDialog(badge());
    expect(within(loading).queryByRole('link')).not.toBeInTheDocument();
  });

  it('never links a streak badge', async () => {
    mockBrackets.value = [{ bracketId: 'bracket-1', seasonId: 'season-1', drawable: true }];
    const dialog = await openDialog(badge({ badge_type: 'hot_streak' }));

    expect(within(dialog).queryByRole('link')).not.toBeInTheDocument();
  });
});
