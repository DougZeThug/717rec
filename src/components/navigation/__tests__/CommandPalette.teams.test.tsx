import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, Route, Routes, useParams } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import CommandPalette from '@/components/navigation/CommandPalette';
import { toTeamSlug } from '@/utils/teamSlug';

import { TEAM_NAMES } from './teamNames';

// The real team query, so the rule that leaves Hidden teams out is under test too.
const fetchTeams = vi.hoisted(() => vi.fn());
vi.mock('@/services/teams/TeamFetchService', () => ({ fetchTeamsWithOptions: fetchTeams }));

vi.mock('@/contexts/auth-context', () => ({ useAuth: () => ({ user: null }) }));

globalThis.ResizeObserver =
  globalThis.ResizeObserver ||
  (class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  } as unknown as typeof ResizeObserver);

const LISTED = TEAM_NAMES.map((name, index) => ({
  id: `team-${index}`,
  name,
  divisionName: 'Intermediate',
}));
const HIDDEN = { id: 'gone', name: 'Zoo Pals', divisionName: 'Hidden' };

const TeamPage = () => <h1>{`Page of ${useParams().slug ?? ''}`}</h1>;

const openPalette = async () => {
  const user = userEvent.setup();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <CommandPalette />
        <Routes>
          <Route path="/" element={null} />
          <Route path="/teams/:slug" element={<TeamPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
  await user.click(screen.getByRole('button', { name: 'Search' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Search' }));
  return { user, dialog, input: dialog.getByRole('combobox') };
};

beforeEach(() => {
  fetchTeams.mockResolvedValue([...LISTED, HIDDEN]);
});

describe('CommandPalette team search', () => {
  it('gives every team an address of its own', () => {
    expect(new Set(TEAM_NAMES.map(toTeamSlug)).size).toBe(TEAM_NAMES.length);
  });

  it.each(TEAM_NAMES)('opens the page of %s with its name and Enter', async (name) => {
    const { user, dialog, input } = await openPalette();
    await dialog.findByText('3 Amigos');

    await user.click(input);
    await user.paste(name.toLowerCase());
    const [first] = dialog.getAllByRole('option');
    expect(first).toHaveTextContent(name);
    expect(first).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Enter}');

    expect(
      await screen.findByRole('heading', { name: `Page of ${toTeamSlug(name)}` })
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows a short list for a short text, and the arrow keys pick from it', async () => {
    const { user, dialog, input } = await openPalette();
    await dialog.findByText('3 Amigos');

    await user.type(input, 'o');
    // Ten teams at most, the row to all teams, and the pages that match.
    const teams = within(dialog.getByRole('group', { name: 'Teams' })).getAllByRole('option');
    expect(teams).toHaveLength(11);

    await user.clear(input);
    await user.type(input, 'hole');
    const [, second] = dialog.getAllByRole('option');
    await user.keyboard('{ArrowDown}');
    expect(second).toHaveAttribute('aria-selected', 'true');
  });

  it('shows the crest of each team, or its first letters', async () => {
    fetchTeams.mockResolvedValue([
      { ...LISTED[0], name: 'Air Mail', logoUrl: '/air-mail.png' },
      { ...LISTED[1], name: 'Bag Bandits' },
    ]);
    const { dialog } = await openPalette();

    const withCrest = await dialog.findByRole('option', { name: /Air Mail/u });
    expect(withCrest.querySelector('img')).toHaveAttribute('src', '/air-mail.png');
    // Decoration: the name of the row still starts with the name of the team.
    const withLetters = dialog.getByRole('option', { name: /^Bag Bandits/u });
    expect(withLetters).toHaveTextContent(/^BB/u);
  });

  // The measured contrast is in e2e/large-text; this pins the class.
  it('prints the division in the colour of the row that is marked', async () => {
    const { dialog } = await openPalette();
    await dialog.findByText('3 Amigos');

    for (const division of dialog.getAllByText('Intermediate')) {
      expect(division).toHaveClass('in-data-[selected=true]:text-inherit');
    }
  });

  it('never finds a Hidden team', async () => {
    const { user, dialog, input } = await openPalette();
    await dialog.findByText('3 Amigos');

    await user.type(input, HIDDEN.name);

    expect(dialog.queryByRole('option')).not.toBeInTheDocument();
    expect(dialog.getByRole('status')).toHaveTextContent('No team or page matches this text.');
  });

  it('starts with an empty field each time', async () => {
    const { user, input } = await openPalette();
    await user.type(input, 'hole');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByRole('combobox')).toHaveValue('');
  });
});

describe('CommandPalette while there is no team list', () => {
  it('says that the teams load, then finds the team that was typed', async () => {
    let answer: (teams: typeof LISTED) => void = () => undefined;
    fetchTeams.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    const { user, dialog, input } = await openPalette();
    await user.type(input, 'Pepperoni Cheesers');
    expect(dialog.getByRole('status')).toHaveTextContent('Loading teams...');

    answer(LISTED);

    const option = await dialog.findByRole('option', { name: /Pepperoni Cheesers/u });
    expect(option).toHaveAttribute('aria-selected', 'true');
    expect(dialog.getByRole('status')).toBeEmptyDOMElement();
  });

  it('marks the first row again when the teams come after the typing', async () => {
    let answer: (teams: typeof LISTED) => void = () => undefined;
    fetchTeams.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    const { user, dialog, input } = await openPalette();
    await user.type(input, 'The');
    expect(dialog.getByRole('option', { selected: true })).toHaveTextContent('Join the League');

    answer(LISTED);
    await dialog.findByRole('group', { name: 'Teams' });

    const [first] = dialog.getAllByRole('option');
    await waitFor(() => expect(first).toHaveAttribute('aria-selected', 'true'));
    expect(first).not.toHaveTextContent('Join the League');
    expect(input).toHaveFocus();
  });

  it.each([
    ['an arrow key', (user: UserEvent) => user.keyboard('{ArrowDown}')],
    ['the End key', (user: UserEvent) => user.keyboard('{End}')],
    ['Ctrl and N', (user: UserEvent) => user.keyboard('{Control>}n{/Control}')],
    ['the mouse', (user: UserEvent) => user.hover(screen.getByText('Compare Teams'))],
  ])('keeps the row that the reader chose with %s when the teams come', async (_with, choose) => {
    let answer: (teams: typeof LISTED) => void = () => undefined;
    fetchTeams.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    const { user, dialog, input } = await openPalette();
    await user.type(input, 'team');
    await choose(user);
    expect(dialog.getByRole('option', { selected: true })).toHaveTextContent('Compare Teams');

    answer(LISTED);
    await dialog.findByRole('group', { name: 'Teams' });

    expect(dialog.getByRole('option', { selected: true })).toHaveTextContent('Compare Teams');
  });

  it('says that the phone is offline, not that the teams still load', async () => {
    onlineManager.setOnline(false);
    try {
      const { dialog } = await openPalette();
      expect(dialog.getByRole('status')).toHaveTextContent(
        'You are offline. The teams load when you are back online.'
      );
      onlineManager.setOnline(true);
      await dialog.findByText('3 Amigos');
      expect(dialog.getByRole('status')).toBeEmptyDOMElement();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('says that the teams did not load, and loads them again', async () => {
    fetchTeams.mockRejectedValueOnce(new Error('down'));
    const { user, dialog, input } = await openPalette();
    await waitFor(() =>
      expect(dialog.getByRole('status')).toHaveTextContent('The teams did not load.')
    );
    // The pages still work.
    expect(dialog.getByText('View Schedule')).toBeInTheDocument();

    await user.type(input, 'Sweat Bandits');
    await user.click(dialog.getByText('Try again'));

    expect(await dialog.findByRole('option', { name: /Sweat Bandits/u })).toBeInTheDocument();
  });

  it('says that no team is listed', async () => {
    fetchTeams.mockResolvedValue([HIDDEN]);
    const { dialog } = await openPalette();
    await waitFor(() =>
      expect(dialog.getByRole('status')).toHaveTextContent('No teams are listed yet.')
    );
  });
});
