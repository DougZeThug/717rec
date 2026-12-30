import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { BracketState } from '@/constants/brackets';
import type { PlayoffBracket, Team } from '@/types/playoffTypes';
import type { PathStep, TeamPath } from '@/utils/playoffs/teamPath';

import BracketDetail from '../BracketDetail';

type Participant = { id: number; name: string | null; position: number | null };

const env = vi.hoisted(() => ({
  theme: 'light',
  isAdmin: false,
  participants: [] as Participant[] | undefined,
  standings: undefined as unknown[] | undefined,
  useFinalStandings: vi.fn(),
}));

vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: env.theme }) }));
vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({ isAdminAccessGranted: env.isAdmin }),
}));
vi.mock('@/hooks/brackets/useBracketParticipants', () => ({
  useBracketParticipants: () => ({ data: env.participants }),
}));
vi.mock('@/hooks/brackets/useFinalStandings', () => ({
  useFinalStandings: (...args: unknown[]) => {
    env.useFinalStandings(...args);
    return { data: env.standings, isLoading: false };
  },
}));
vi.mock('@/components/playoffs/BracketView', () => ({
  default: ({ teams }: { teams: unknown[] }) => (
    <div data-testid="bracket-view">{teams.length} teams</div>
  ),
}));
vi.mock('@/components/playoffs/ChampionDisplay', () => ({
  default: () => <div data-testid="champion-display" />,
}));
// The dialogs show what they were given, so a test can read what an admin sees.
vi.mock('../SeedingUpdateDialog', () => ({
  SeedingUpdateDialog: (props: {
    open: boolean;
    bracketName: string;
    bracketState: string;
    currentParticipants: { id: number; name: string }[];
  }) =>
    props.open ? (
      <div role="dialog" aria-label="Update seeding">
        <p>Name: [{props.bracketName}]</p>
        <p>State: {props.bracketState}</p>
        <ul>
          {props.currentParticipants.map((p) => (
            <li key={p.id}>[{p.name}]</li>
          ))}
        </ul>
      </div>
    ) : null,
}));
vi.mock('../admin/RearrangeBracketDialog', () => ({
  default: ({ open }: { open: boolean }) =>
    open ? <div role="dialog" aria-label="Rearrange teams" /> : null,
}));
vi.mock('../admin/EditBracketDialog', () => ({
  default: ({ onOpenChange }: { onOpenChange: (open: boolean) => void }) => (
    <div role="dialog" aria-label="Edit bracket">
      <button type="button" onClick={() => onOpenChange(false)}>
        Close
      </button>
    </div>
  ),
}));
vi.mock('../admin/BracketAdminToolbar', () => ({
  default: (props: {
    onRearrange: () => void;
    onUpdateSeeding: () => void;
    onEdit: () => void;
  }) => (
    <div>
      <button type="button" onClick={props.onRearrange}>
        Rearrange Teams
      </button>
      <button type="button" onClick={props.onUpdateSeeding}>
        Update Seeding
      </button>
      <button type="button" onClick={props.onEdit}>
        Edit Bracket
      </button>
    </div>
  ),
}));

beforeEach(() => {
  env.theme = 'light';
  env.isAdmin = false;
  env.participants = [];
  env.standings = undefined;
});

const bracket = (state: BracketState): PlayoffBracket =>
  ({
    id: 'b1',
    name: 'Competitive Playoffs',
    division: 'Competitive',
    format: 'Double Elimination',
    state,
    champion: null,
    matches: [],
  }) as unknown as PlayoffBracket;

const renderDetail = (
  state: BracketState,
  {
    seasonInPlay = true,
    liveUpdates = false,
  }: { seasonInPlay?: boolean; liveUpdates?: boolean } = {}
) =>
  render(
    <BracketDetail
      bracketId="b1"
      bracket={bracket(state)}
      teams={[]}
      bracketLoading={false}
      seasonInPlay={seasonInPlay}
      liveUpdates={liveUpdates}
    />
  );

describe('BracketDetail status line, above the bracket', () => {
  const status = () => screen.queryByTestId('bracket-status');

  it('reads "Live" on a bracket being played this season, not "In_progress"', () => {
    renderDetail('in_progress');

    expect(status()).toHaveTextContent(/^Live$/);
    expect(screen.queryByText(/In_progress/i)).not.toBeInTheDocument();
  });

  it('adds "updates as scores come in" while the realtime channel is open', () => {
    renderDetail('in_progress', { liveUpdates: true });

    expect(status()).toHaveTextContent('Live· updates as scores come in');
  });

  it('reads "Upcoming · not started" before the first match this season', () => {
    renderDetail('pending');

    expect(status()).toHaveTextContent('Upcoming· not started');
  });

  it('reads "Final results" on a finished bracket, in any season', () => {
    renderDetail('completed', { seasonInPlay: false });

    expect(status()).toHaveTextContent(/^Final results$/);
  });

  it.each(['in_progress', 'pending'] as const)(
    'says nothing about play on an unfinished %s bracket from another season',
    (state) => {
      renderDetail(state, { seasonInPlay: false, liveUpdates: true });

      expect(status()).not.toBeInTheDocument();
      expect(screen.queryByText(/Live|Upcoming|Pending/)).not.toBeInTheDocument();
    }
  );

  // The old "Live updates enabled" pill was a role="status" region; the live
  // text took its place, so a screen reader still hears the connection change.
  it('announces a connection drop and restore on a live bracket', () => {
    const { rerender } = renderDetail('in_progress', { liveUpdates: true });
    const region = screen.getByRole('status');
    expect(region).toHaveTextContent(/^Live· updates as scores come in$/u);

    const redraw = (liveUpdates: boolean) =>
      rerender(
        <BracketDetail
          bracketId="b1"
          bracket={bracket('in_progress')}
          teams={[]}
          bracketLoading={false}
          seasonInPlay
          liveUpdates={liveUpdates}
        />
      );

    // The same region stays in the page, so the change in its text is read.
    redraw(false);
    expect(screen.getByRole('status')).toBe(region);
    expect(region).toHaveTextContent(/^Live$/);

    redraw(true);
    expect(screen.getByRole('status')).toBe(region);
    expect(region).toHaveTextContent(/^Live· updates as scores come in$/u);
  });

  it.each([
    ['completed', 'Final results'],
    ['pending', 'Upcoming'],
  ] as const)('does not announce the fixed %s line', (state, label) => {
    renderDetail(state, { liveUpdates: true });

    expect(status()).toHaveTextContent(label);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('sits above the bracket name and the bracket', () => {
    renderDetail('in_progress');

    const line = screen.getByTestId('bracket-status');
    const title = screen.getByText('Competitive Playoffs');
    expect(line.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

const step = (round: string, name: string, isWon: boolean, score: string | null): PathStep => ({
  id: `${round} ${name}`,
  round,
  opponent: { name, logoUrl: null },
  isWon,
  score,
});
const DOGS: TeamPath = {
  teamId: 'dogs',
  teamName: 'Hole Enchilada Dogs',
  logoUrl: null,
  steps: [
    step('Winners Semi-Final', 'Corn Kitties', true, '2–0'),
    step('Winners Final', 'Here for Fireball', true, '2–0'),
    step('Grand Final', 'Here for Fireball', true, '2–1'),
  ],
};
const KITTIES: TeamPath = {
  teamId: 'kitties',
  teamName: 'Corn Kitties',
  logoUrl: null,
  steps: [step('Winners Semi-Final', 'Hole Enchilada Dogs', false, '0–2')],
};

/** A finished bracket with a verified champion. */
const renderFinished = (props: Partial<React.ComponentProps<typeof BracketDetail>> = {}) =>
  render(
    <BracketDetail
      bracketId="b1"
      bracket={bracket('completed')}
      teams={[]}
      bracketLoading={false}
      championPath={DOGS}
      teamPaths={[KITTIES, DOGS]}
      onShowTeam={vi.fn()}
      {...props}
    />
  );

const isBefore = (one: HTMLElement, two: HTMLElement) =>
  Boolean(one.compareDocumentPosition(two) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('BracketDetail on a finished bracket', () => {
  const headline = () =>
    screen.queryByRole('heading', { name: 'Hole Enchilada Dogs take the title.' });
  const picker = () => screen.getByRole('combobox', { name: 'Show another team' });

  it('leads with the champion and the final, then the path, then the drawing', () => {
    renderFinished();

    const title = headline() as HTMLElement;
    const final = screen.getByText(/^Beat/);
    const path = screen.getByRole('region', { name: 'Match by match' });
    expect(final).toHaveTextContent('Beat Here for Fireball 2–1 in the grand final.');
    expect(within(path).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('Competitive Playoffs').tagName).toBe('P');
    expect(isBefore(title, final) && isBefore(final, path)).toBe(true);
    expect(isBefore(path, screen.getByTestId('bracket-view'))).toBe(true);
    expect(screen.getByRole('button', { name: 'Full bracket' })).toBeInTheDocument();
    // One champion is enough: not again under the drawing.
    expect(screen.queryByTestId('champion-display')).not.toBeInTheDocument();
  });

  it.each([
    ['Grand Final - Round 2', '2–0', 'Beat Bulls 2–0 in the second grand final.'],
    ['Final Round', '2–1', 'Beat Bulls 2–1 in the final.'],
    // A forfeit: a winner, and no games to print.
    ['Grand Final', null, 'Beat Bulls in the grand final.'],
  ])('tells a title won in the %s (%s)', (round, score, words) => {
    renderFinished({ championPath: { ...DOGS, steps: [step(round, 'Bulls', true, score)] } });
    expect(screen.getByText(/^Beat/)).toHaveTextContent(words);
  });

  it('names nobody when the result is not certain, and keeps the rest', () => {
    renderFinished({ championPath: null, isInReview: true });

    expect(screen.getByText('The result is under review.')).toBeInTheDocument();
    expect(screen.queryByText(/take the title/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('champion-display')).not.toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Competitive Playoffs' })).toBeInTheDocument();
    expect(screen.getByTestId('bracket-view')).toBeInTheDocument();
    expect(picker()).toHaveDisplayValue('Choose a team');
  });

  it('keeps the stored champion when the old draw has no result for its final', () => {
    renderFinished({ championPath: null });

    expect(screen.queryByText(/under review|take the title/)).not.toBeInTheDocument();
    expect(screen.getByTestId('champion-display')).toBeInTheDocument();
    expect(picker()).toHaveDisplayValue('Choose a team');
  });

  it('leads with the team of the address, champion or not', () => {
    const { unmount } = renderFinished({ teamPath: KITTIES });
    expect(screen.getByRole('region', { name: 'Corn Kitties, match by match' })).toBeVisible();
    expect(headline()).not.toBeInTheDocument();
    expect(picker()).toHaveDisplayValue('Corn Kitties');
    expect(screen.getByTestId('champion-display')).toBeInTheDocument();
    unmount();

    renderFinished({ teamPath: DOGS });
    expect(
      screen.getByRole('region', { name: 'Hole Enchilada Dogs, match by match' })
    ).toBeVisible();
    expect(headline()).not.toBeInTheDocument();
  });

  it('keeps an uncertain champion off the page of a team too', () => {
    renderFinished({ championPath: null, isInReview: true, teamPath: KITTIES });

    expect(screen.getByRole('region', { name: 'Corn Kitties, match by match' })).toBeVisible();
    expect(screen.getByText('The result is under review.')).toBeInTheDocument();
    expect(screen.queryByTestId('champion-display')).not.toBeInTheDocument();
  });

  it('offers every team, and the champion’s view first', async () => {
    const onShowTeam = vi.fn();
    const { rerender } = renderFinished({ onShowTeam });
    expect(
      within(picker())
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['The champion', 'Corn Kitties', 'Hole Enchilada Dogs']);
    picker().focus();
    await userEvent.selectOptions(picker(), 'Corn Kitties');
    expect(onShowTeam).toHaveBeenCalledExactlyOnceWith('kitties');

    // The same field stays on the page, so the focus stays in it.
    rerender(
      <BracketDetail
        bracketId="b1"
        bracket={bracket('completed')}
        teams={[]}
        bracketLoading={false}
        championPath={DOGS}
        teamPath={KITTIES}
        teamPaths={[KITTIES, DOGS]}
        onShowTeam={onShowTeam}
      />
    );
    expect(picker()).toHaveFocus();
    await userEvent.selectOptions(picker(), 'The champion');
    expect(onShowTeam).toHaveBeenLastCalledWith('');
  });

  it.each(['in_progress', 'pending'] as const)('changes nothing on a %s bracket', (state) => {
    renderFinished({ bracket: bracket(state), championPath: null });

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByText(/under review/)).not.toBeInTheDocument();
    expect(screen.queryByText('Full bracket')).not.toBeInTheDocument();
    expect(screen.getByTestId('champion-display')).toBeInTheDocument();
  });
});

describe('BracketDetail final standings', () => {
  const row = {
    placement: 1,
    wins: 3,
    losses: 0,
    game_wins: 6,
    game_losses: 1,
    teams: { id: 'team-1', name: 'Alpha Cornholers', logo_url: null, image_url: null },
  };
  const jump = () => screen.queryByRole('button', { name: 'Final standings' });

  it('come after the bracket and the champion', () => {
    env.standings = [row];
    renderFinished({ teamPath: KITTIES });

    const heading = screen.getByRole('heading', { name: 'Final Standings' });
    for (const before of ['bracket-view', 'champion-display']) {
      const position = screen.getByTestId(before).compareDocumentPosition(heading);
      expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('are one press away: the button scrolls to them and moves the focus there', async () => {
    env.standings = [row];
    renderDetail('completed');
    const heading = screen.getByRole('heading', { name: 'Final Standings' });
    const scrollIntoView = vi.fn();
    heading.scrollIntoView = scrollIntoView;

    await userEvent.click(jump() as HTMLElement);

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(heading).toHaveFocus();
  });

  it('get no button when a finished bracket has no rows', () => {
    env.standings = [];
    renderDetail('completed');

    expect(jump()).not.toBeInTheDocument();
    expect(screen.queryByText('Final Standings')).not.toBeInTheDocument();
  });

  it('are neither asked for nor shown before the bracket is finished', () => {
    env.standings = [row];
    renderDetail('in_progress');

    expect(env.useFinalStandings).toHaveBeenCalledWith('b1', false);
    expect(jump()).not.toBeInTheDocument();
    expect(screen.queryByText('Final Standings')).not.toBeInTheDocument();
  });
});

describe('BracketDetail before the bracket loads', () => {
  // The spinner was raw blue on the paper page; it is the label grey now.
  it('shows a grey spinner', () => {
    const { container } = render(
      <BracketDetail bracketId="b1" bracket={null} teams={[]} bracketLoading />
    );

    const spinner = container.querySelector('.animate-spin');
    expect(spinner).toHaveClass('text-muted-foreground');
    expect(spinner).not.toHaveClass('text-blue-500');
  });
});

describe('BracketDetail card', () => {
  const card = (container: HTMLElement) => container.querySelector('#bracket-b1');

  it('uses the light card wash only on the light theme', () => {
    const { container, unmount } = renderDetail('pending');
    expect(card(container)).toHaveClass('from-white');
    unmount();

    env.theme = 'dark';
    const dark = renderDetail('pending');
    expect(card(dark.container)).not.toHaveClass('from-white');
  });

  it('draws a neutral top rule when the bracket has no division', () => {
    const noDivision = { ...bracket('pending'), division: null } as unknown as PlayoffBracket;
    const { container } = render(
      <BracketDetail bracketId="b1" bracket={noDivision} teams={[]} bracketLoading={false} />
    );

    expect(card(container)).toHaveClass('border-t-muted-foreground/50');
  });

  it('prints a space before the year when the stored name has none', () => {
    const stored = { ...bracket('pending'), name: 'Competitive Fall2026' };
    render(<BracketDetail bracketId="b1" bracket={stored} teams={[]} bracketLoading={false} />);

    expect(screen.getByRole('heading', { name: 'Competitive Fall 2026' })).toBeInTheDocument();
  });

  it('shows a spinner in place of the bracket while it loads', () => {
    const { container } = render(
      <BracketDetail bracketId="b1" bracket={bracket('pending')} teams={[]} bracketLoading />
    );

    expect(screen.getByText('Competitive Playoffs')).toBeInTheDocument();
    expect(container.querySelector('.animate-spin')).toHaveClass('text-primary');
    expect(screen.queryByTestId('bracket-view')).not.toBeInTheDocument();
    expect(screen.queryByTestId('champion-display')).not.toBeInTheDocument();
  });

  it('still draws the bracket before the team list arrives', () => {
    render(
      <BracketDetail
        bracketId="b1"
        bracket={bracket('pending')}
        teams={undefined as unknown as Team[]}
        bracketLoading={false}
      />
    );

    expect(screen.getByTestId('bracket-view')).toHaveTextContent('0 teams');
  });

  it('hides the admin tools from a visitor', () => {
    renderDetail('pending');

    expect(screen.queryByRole('button', { name: 'Update Seeding' })).not.toBeInTheDocument();
  });
});

describe('BracketDetail admin tools', () => {
  beforeEach(() => {
    env.isAdmin = true;
  });

  it('opens seeding with the current teams, a blank name kept blank', async () => {
    env.participants = [
      { id: 1, name: 'Wolves', position: 1 },
      { id: 2, name: null, position: 2 },
    ];
    const user = userEvent.setup();
    renderDetail('in_progress');

    expect(screen.queryByRole('dialog', { name: 'Update seeding' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Update Seeding' }));

    const dialog = screen.getByRole('dialog', { name: 'Update seeding' });
    expect(dialog).toHaveTextContent('Name: [Competitive Playoffs]');
    expect(dialog).toHaveTextContent('State: in_progress');
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '[Wolves]',
      '[]',
    ]);
  });

  it('treats a bracket with no name or state as a pending one with a blank name', async () => {
    env.participants = undefined;
    const bare = { ...bracket('pending'), name: null, state: null } as unknown as PlayoffBracket;
    const user = userEvent.setup();
    render(<BracketDetail bracketId="b1" bracket={bare} teams={[]} bracketLoading={false} />);

    await user.click(screen.getByRole('button', { name: 'Update Seeding' }));

    const dialog = screen.getByRole('dialog', { name: 'Update seeding' });
    expect(dialog).toHaveTextContent('Name: []');
    expect(dialog).toHaveTextContent('State: pending');
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    // No state means no status tag in the title.
    expect(screen.queryByText(/Pending|Upcoming/)).not.toBeInTheDocument();
  });

  it('opens the rearrange dialog', async () => {
    const user = userEvent.setup();
    renderDetail('pending');

    await user.click(screen.getByRole('button', { name: 'Rearrange Teams' }));

    expect(screen.getByRole('dialog', { name: 'Rearrange teams' })).toBeInTheDocument();
  });

  it('mounts the edit dialog only while it is open', async () => {
    const user = userEvent.setup();
    renderDetail('pending');

    expect(screen.queryByRole('dialog', { name: 'Edit bracket' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit Bracket' }));
    expect(screen.getByRole('dialog', { name: 'Edit bracket' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Edit bracket' })).not.toBeInTheDocument();
  });
});

describe('BracketDetail, for a link about one team', () => {
  const teamPath = {
    teamId: 'dogs',
    teamName: 'Hole Enchilada Dogs',
    logoUrl: null,
    steps: [
      {
        id: 'm1',
        round: 'Winners Final',
        opponent: { name: 'Here for Fireball', logoUrl: null },
        isWon: true,
        score: '2–0',
      },
      { id: 'm2', round: 'Grand Final', opponent: null, isWon: null, score: null },
    ],
  };
  const renderPath = () =>
    render(
      <BracketDetail
        bracketId="b1"
        bracket={bracket('in_progress')}
        teams={[]}
        bracketLoading={false}
        teamPath={teamPath}
      />
    );

  it('puts the matches of the team before the full bracket', () => {
    renderPath();
    const path = screen.getByRole('region', { name: 'Hole Enchilada Dogs, match by match' });
    expect(within(path).getAllByRole('listitem')[0]).toHaveTextContent(
      'Winners Final: beat Here for Fireball 2–0.'
    );
    expect(within(path).getAllByRole('listitem')[1]).toHaveTextContent(
      'Grand Final: opponent not decided yet.'
    );
    expect(
      path.compareDocumentPosition(screen.getByTestId('bracket-view')) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('jumps to the full bracket and moves the focus there', async () => {
    const scrollIntoView = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    renderPath();
    await userEvent.click(screen.getByRole('button', { name: 'Full bracket' }));
    expect(scrollIntoView).toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Full bracket' })).toHaveFocus();
  });

  it('shows neither for an ordinary link', () => {
    renderDetail('in_progress');
    expect(screen.queryByText(/match by match/)).not.toBeInTheDocument();
    expect(screen.queryByText('Full bracket')).not.toBeInTheDocument();
  });
});
