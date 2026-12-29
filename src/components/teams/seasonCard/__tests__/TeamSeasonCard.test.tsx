import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Team } from '@/types';
import {
  buildSeasonCard,
  type SeasonCard,
  type SeasonCardResult,
} from '@/utils/seasonCard/buildSeasonCard';

const useSeasonCard = vi.fn();
const capture = vi.fn();
const download = vi.fn();
vi.mock('@/hooks/teams/useSeasonCard', () => ({
  useSeasonCard: (...args: unknown[]) => useSeasonCard(...args),
}));
vi.mock('@/components/admin/weekly-content/export/useGraphicExport', () => ({
  useGraphicExport: () => ({ capture, download }),
}));
vi.mock('@/components/admin/weekly-content/export/inlineImages', () => ({
  buildLogoResolver: async () => () => null,
}));

import TeamSeasonCard from '../TeamSeasonCard';

const SAVED = 'Picture made. The download started: look in your downloads.';
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const TEAM = { id: 'us', name: 'Corn Kitties' } as Team;
const match = (id: string, result: 'W' | 'L') => ({
  id,
  seasonId: 'fall',
  opponentId: 'dogs',
  opponentName: 'Hole Enchilada Dogs',
  opponentLogoUrl: null,
  roundName: null,
  result,
  games: [result === 'W' ? 2 : 0, result === 'W' ? 0 : 2] as [number, number],
  date: `2026-10-0${id}T00:30:00+00:00`,
  playoff: null,
});
const CARD: SeasonCard = {
  teamName: 'Corn Kitties',
  nameToday: null,
  seasonId: 'fall',
  seasonName: 'Fall 2026',
  divisionName: 'Recreational',
  finish: '5th in the playoffs',
  parts: { regular: '1–1', playoffs: null },
  total: '1–1',
  matches: [match('1', 'L'), match('2', 'W')],
  options: [
    {
      key: 'first-win',
      label: 'First win',
      headline: 'The first win was a sweep.',
      text: 'Corn Kitties beat Hole Enchilada Dogs 2–0.',
      treatment: 'strip',
      matchIds: ['2'],
      event: '2',
      link: { label: 'Open the series', to: '/compare?team1=us&team2=dogs&matches=all' },
    },
    {
      key: 'record',
      label: 'Plain record',
      headline: '1–1 in Fall 2026.',
      text: 'Corn Kitties finished 1–1 in the regular season.',
      treatment: 'strip',
      matchIds: [],
      link: null,
    },
  ],
};

const Address = () => <p data-testid="address">{useLocation().search}</p>;
const page = (search: string) => (
  <MemoryRouter initialEntries={[`/teams/us${search}`]}>
    <TeamSeasonCard
      team={TEAM}
      season="last"
      header={<h1>Page header</h1>}
      figures={(isUnderCard) => <p>{isUnderCard ? 'Figures under a card' : 'All figures'}</p>}
    />
    <Address />
  </MemoryRouter>
);
const show = (
  result: SeasonCardResult | null,
  search = '?card=last',
  error: Error | null = null
) => {
  useSeasonCard.mockReturnValue({ result, error, refetch: vi.fn().mockResolvedValue([]) });
  return render(page(search));
};
const showCard = (search?: string) => show({ kind: 'card', card: CARD }, search);
const address = () => screen.getByTestId('address').textContent;
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

const stubShare = (share: unknown, canShare = () => true) => {
  Object.defineProperty(navigator, 'share', { value: share, configurable: true });
  Object.defineProperty(navigator, 'canShare', { value: canShare, configurable: true });
};

beforeEach(() => {
  capture.mockReset().mockResolvedValue(PNG);
  download.mockReset();
});
afterEach(() => {
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'canShare');
});

describe('TeamSeasonCard', () => {
  it('shows the full record beside the words, and the results as text', () => {
    showCard();
    expect(screen.getByRole('article', { name: 'Corn Kitties' })).toHaveTextContent(
      '5th in the playoffs'
    );
    expect(screen.getByText('The first win was a sweep.')).toBeInTheDocument();
    expect(screen.getByText('Regular season by date: loss, win (this one).')).toBeInTheDocument();
    expect(screen.getByText('Match 2 of 2 · regular season')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the series' })).toHaveAttribute(
      'href',
      '/compare?team1=us&team2=dogs&matches=all'
    );
    expect(screen.getByRole('link', { name: 'Season standings' })).toHaveAttribute(
      'href',
      '/history#season-fall'
    );
  });

  it('is the header of the page: one name, one record, the figures below', () => {
    showCard();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Corn Kitties' })).toBeInTheDocument();
    expect(screen.getAllByText('All')).toHaveLength(1);
    expect(screen.getByText('Figures under a card')).toBeInTheDocument();
  });

  it('lets the team pick the plain record, and pins the season and the words in the address', async () => {
    showCard('?card=last&from=group-chat&event=old');
    // Reading the card changes nothing: only a choice does.
    expect(address()).toBe('?card=last&from=group-chat&event=old');
    const picker = screen.getByLabelText('What the card says');
    await userEvent.selectOptions(picker, 'Plain record');
    expect(address()).toBe('?card=fall&from=group-chat&moment=record');
    await userEvent.selectOptions(picker, 'First win');
    expect(address()).toBe('?card=fall&from=group-chat&moment=first-win&event=2');
    await userEvent.selectOptions(picker, 'Plain record');
    expect(screen.getByText('1–1 in Fall 2026.')).toBeInTheDocument();
    expect(screen.queryByText('The first win was a sweep.')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open the series' })).not.toBeInTheDocument();
  });

  it('opens a shared link on its moment, or says that the moment is gone', () => {
    const { unmount } = showCard('?card=fall&moment=record');
    expect(screen.getByText('1–1 in Fall 2026.')).toBeInTheDocument();
    expect(screen.queryByText(/does not have it now/)).not.toBeInTheDocument();
    unmount();
    showCard('?card=fall&moment=week-3');
    expect(screen.getByText(/does not have it now/)).toHaveTextContent('The league on week 3');
    expect(screen.getByText('1–1 in Fall 2026.')).toBeInTheDocument();
  });

  it('shows the record, not another win, when the linked win was corrected away', async () => {
    showCard('?card=fall&moment=first-win&event=1');
    expect(screen.queryByText('The first win was a sweep.')).not.toBeInTheDocument();
    expect(screen.getByText('1–1 in Fall 2026.')).toBeInTheDocument();
    expect(screen.getByText(/^This link showed “First win”/)).toHaveTextContent(
      'the match against Hole Enchilada Dogs. That match now counts as a loss.'
    );
    // The new first win is still there to pick, and picking it ends the note.
    await userEvent.selectOptions(screen.getByLabelText('What the card says'), 'First win');
    expect(screen.getByText('The first win was a sweep.')).toBeInTheDocument();
    expect(screen.queryByText(/^This link showed/)).not.toBeInTheDocument();
  });

  it.each<[SeasonCardResult, RegExp]>([
    [{ kind: 'open', seasonName: 'Winter 2027' }, /Winter 2027 is still being played/],
    [{ kind: 'none' }, /no finished season/],
  ])('says why there is no card: %o', (result, text) => {
    show(result);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    // The normal top of the page stays, so the page still names its team.
    expect(screen.getByRole('heading', { name: 'Page header' })).toBeInTheDocument();
    expect(screen.getByText('All figures')).toBeInTheDocument();
  });

  it('keeps the page and offers another try when the read fails', () => {
    show(null, '?card=last', new Error('down'));
    expect(screen.getByRole('heading', { name: 'Page header' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });
});

describe('what leaves the page', () => {
  it('carries a disputed finish through the page, clipboard and actual export component', async () => {
    const season = {
      id: 'fall',
      name: 'Fall 2026',
      startDate: '2026-10-01',
      isOver: true,
      divisionName: 'Recreational',
      matchWins: 5,
      matchLosses: 1,
      isChampion: true,
      isRunnerUp: false,
      playoffRank: 1,
    };
    const result = buildSeasonCard(
      {
        season,
        seasons: [season],
        editions: [],
        champions: { us: 'Recreational' },
        droppedOut: ['dogs'],
        brackets: {},
        matches: [
          ...['1', '2', '3', '4'].map((id) => match(id, 'W')),
          match('5', 'L'),
          {
            ...match('6', 'L'),
            date: null,
            games: [1, 2],
            playoff: { group: 'finals', round: 2, position: 1, isFinal: true, bracketId: 'main' },
          },
        ],
      },
      'us',
      [
        { ...TEAM, logoUrl: null, isListed: true },
        { id: 'dogs', name: 'Hole Enchilada Dogs', logoUrl: null, isListed: false },
      ]
    );
    let drawn = '';
    capture.mockImplementation(async (node: HTMLElement) => {
      drawn = node.textContent ?? '';
      return PNG;
    });
    show(result, '?card=fall&moment=title');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Copy text and link' }));
    const copied = await navigator.clipboard.readText();
    await user.click(screen.getByRole('button', { name: 'Save picture' }));
    await screen.findByText(SAVED);
    for (const surface of [screen.getByRole('article').textContent, copied, drawn]) {
      expect(surface).toContain('5–1');
      expect(surface).toContain('finish is unverified');
      expect(surface).not.toMatch(/champion|runner-up|enchilada/i);
    }
    expect(copied).toContain('?card=fall&moment=record');
  });

  it('saves the picture under the team and the season', async () => {
    showCard();
    await press('Save picture');
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    expect(download).toHaveBeenCalledWith(PNG, 'corn-kitties-fall-2026');
    // The same words again need no second capture; other words do.
    await press('Save picture');
    expect(capture).toHaveBeenCalledTimes(1);
    await userEvent.selectOptions(screen.getByLabelText('What the card says'), 'record');
    expect(screen.queryByText(SAVED)).not.toBeInTheDocument();
    await press('Save picture');
    await waitFor(() => expect(capture).toHaveBeenCalledTimes(2));
  });

  it('draws the words of the press, also when the reader picks others meanwhile', async () => {
    const drawn: string[] = [];
    let finish: (dataUrl: string) => void = () => undefined;
    capture.mockImplementation((node: HTMLElement) => {
      drawn.push(node.textContent ?? '');
      return new Promise<string>((resolve) => {
        finish = resolve;
      });
    });
    showCard();
    await press('Save picture');
    await userEvent.selectOptions(screen.getByLabelText('What the card says'), 'record');
    await waitFor(() => expect(capture).toHaveBeenCalledTimes(1));
    expect(drawn[0]).toContain('The first win was a sweep.');
    expect(screen.getByText('Making the picture…')).toBeInTheDocument();
    // A second press waits for the first picture.
    await press('Save picture');
    expect(capture).toHaveBeenCalledTimes(1);
    await act(async () => finish(PNG));
    await press('Save picture');
    await waitFor(() => expect(capture).toHaveBeenCalledTimes(2));
    expect(drawn[1]).toContain('1–1 in Fall 2026.');
    await act(async () => finish(PNG));
  });

  it('makes a new picture when a correction swaps two results', async () => {
    const { rerender } = showCard();
    await press('Save picture');
    await screen.findByText(SAVED);
    const swapped = { ...CARD, matches: [match('1', 'W'), match('2', 'L')] };
    useSeasonCard.mockReturnValue({ result: { kind: 'card', card: swapped }, error: null });
    rerender(page('?card=last'));
    await press('Save picture');
    await waitFor(() => expect(capture).toHaveBeenCalledTimes(2));
  });

  it('copies the words and an address with the team id', async () => {
    showCard();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Copy text and link' }));
    expect(await screen.findByText('Text and link copied.')).toBeInTheDocument();
    const text = await navigator.clipboard.readText();
    expect(text.split('\n').slice(0, -1)).toEqual([
      'Corn Kitties · Fall 2026',
      'The first win was a sweep.',
    ]);
    expect(text).toContain('/teams/us?card=fall&moment=first-win&event=2');
  });

  it('still works in words when the picture fails', async () => {
    capture.mockRejectedValue(new Error('canvas'));
    showCard();
    await press('Save picture');
    expect(await screen.findByText(/picture could not be made/)).toBeInTheDocument();
    expect(download).not.toHaveBeenCalled();

    const share = vi.fn().mockResolvedValue(undefined);
    stubShare(share);
    showCard();
    await userEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share.mock.calls[0][0]).not.toHaveProperty('files');
    expect(await screen.findByText(/^Sent as text and a link\./)).toBeInTheDocument();
  });

  it('has no Share button where the browser cannot share', () => {
    showCard();
    expect(screen.queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();
  });

  it('shares the picture with its words, only after a press', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    stubShare(share);
    showCard();
    await act(async () => undefined);
    expect(share).not.toHaveBeenCalled();
    await press('Share');
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const [sent] = share.mock.calls[0];
    expect(sent.files[0]).toMatchObject({ name: 'corn-kitties-fall-2026.png', type: 'image/png' });
    expect(sent.text).toContain('The first win was a sweep.');
    expect(sent.url).toContain('/teams/us?card=fall&moment=first-win&event=2');
  });

  it.each<[string, string, string]>([
    ['the phone wants a new press', 'NotAllowedError', 'The picture is ready. Press Share again.'],
    ['the reader closes the sheet', 'AbortError', ''],
    ['sharing breaks', 'DataError', 'Sharing did not open. Copy the text and link instead.'],
  ])('when %s, it says %s → "%s"', async (_why, name, text) => {
    const share = vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name }));
    stubShare(share);
    showCard();
    await press('Share');
    await waitFor(() => expect(share).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(text || /^$/));
  });
});
