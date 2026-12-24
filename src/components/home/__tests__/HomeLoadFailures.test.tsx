import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SectionError } from '@/components/ui/SectionError';

let mockOnline = true;
vi.mock('@/hooks/useOnlineStatus', () => ({
  useOnlineStatus: () => mockOnline,
}));

import { HomeLoadFailures } from '../IndexSections';

/**
 * A Home section in miniature: one real query, and the compact line when it
 * failed with nothing to show (the rule every Home section follows).
 */
const Section = ({ name, read }: { name: string; read: () => Promise<string> }) => {
  const { data, isError, refetch } = useQuery({ queryKey: ['section', name], queryFn: read });
  if (isError && data === undefined) {
    return (
      <SectionError
        compact
        title={name}
        onRetry={() => {
          refetch().catch(() => undefined);
        }}
      />
    );
  }
  return data ? <p>{data}</p> : null;
};

/** A read that only adds a mark (useReportsInReview): its failure shows nothing. */
const MarkRead = ({ read }: { read: () => Promise<string> }) => {
  const { isError } = useQuery({
    queryKey: ['mark'],
    queryFn: read,
    meta: { silentFailure: true },
  });
  return isError ? <p>mark failed</p> : null;
};

/** Fails the first time, works after that. */
const flaky = (text: string) => {
  let calls = 0;
  return vi.fn(() => {
    calls += 1;
    return calls === 1 ? Promise.reject(new Error('Failed to fetch')) : Promise.resolve(text);
  });
};

const renderHome = (sections: Array<[string, () => Promise<string>]>) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {/* The app's main landmark (App.tsx), which a route change focuses. */}
      <main id="main-content" tabIndex={-1}>
        <HomeLoadFailures>
          {sections.map(([name, read]) => (
            <Section key={name} name={name} read={read} />
          ))}
        </HomeLoadFailures>
        <button type="button">Elsewhere</button>
      </main>
    </QueryClientProvider>
  );

/** Focuses the notice's Try again and presses it, as a keyboard user would. */
const pressTryAgain = () => {
  const button = screen.getByRole('button', { name: /try again/i });
  button.focus();
  fireEvent.click(button);
};

describe('HomeLoadFailures', () => {
  beforeEach(() => {
    mockOnline = true;
  });

  it('leaves one failed section to its own quiet line', async () => {
    renderHome([
      ['Team of the Week', flaky('Team of the Week card')],
      ['Weekly recap', () => Promise.resolve('Weekly recap card')],
    ]);

    expect(await screen.findByRole('status')).toHaveTextContent('Team of the Week couldn’t load.');
    expect(screen.getByText('Weekly recap card')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText('Some league info couldn’t load.')).not.toBeInTheDocument();
  });

  it('does not count a read whose failure hides nothing', async () => {
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <HomeLoadFailures>
          <Section name="Team of the Week" read={flaky('Team of the Week card')} />
          <MarkRead read={flaky('mark')} />
        </HomeLoadFailures>
      </QueryClientProvider>
    );

    expect(await screen.findByText('mark failed')).toBeInTheDocument();
    expect(await screen.findByRole('status')).toHaveTextContent('Team of the Week couldn’t load.');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows one notice for an outage, and its Try again reads only the failed sections', async () => {
    const announcements = flaky('Announcements card');
    const teamOfTheWeek = flaky('Team of the Week card');
    const recap = flaky('Weekly recap card');
    const healthy = vi.fn(() => Promise.resolve('Top teams card'));
    renderHome([
      ['League announcements', announcements],
      ['Team of the Week', teamOfTheWeek],
      ['Weekly recap', recap],
      ['Top teams', healthy],
    ]);

    const notice = await screen.findByRole('alert');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(notice).toHaveTextContent(/^Some league info couldn’t load\.Try again$/u);
    // The sections' own lines are hidden while the notice shows.
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByText(/League announcements couldn’t load/u)).not.toBeInTheDocument();
    expect(screen.getByText('Top teams card')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    // During the retry the notice and its button stay, busy.
    expect(screen.getByRole('button', { name: /try again/i })).toHaveAttribute(
      'aria-disabled',
      'true'
    );

    expect(await screen.findByText('Announcements card')).toBeInTheDocument();
    expect(screen.getByText('Team of the Week card')).toBeInTheDocument();
    expect(screen.getByText('Weekly recap card')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    // Each failed read once more; the healthy one was not read again.
    expect(announcements).toHaveBeenCalledTimes(2);
    expect(teamOfTheWeek).toHaveBeenCalledTimes(2);
    expect(recap).toHaveBeenCalledTimes(2);
    expect(healthy).toHaveBeenCalledTimes(1);
  });

  it('keeps the notice when the retry fails too', async () => {
    const down = () => Promise.reject(new Error('Failed to fetch'));
    renderHome([
      ['League announcements', vi.fn(down)],
      ['Team of the Week', vi.fn(down)],
    ]);

    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /try again/i })).not.toHaveAttribute(
        'aria-disabled'
      )
    );
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  // The notice and its focused button go when the reads are back. Focus used to
  // fall to the page body; it goes to the main landmark, as on a route change.
  it('puts focus on the main landmark when the notice goes after Try again', async () => {
    renderHome([
      ['League announcements', flaky('Announcements card')],
      ['Team of the Week', flaky('Team of the Week card')],
    ]);

    await screen.findByRole('alert');
    pressTryAgain();

    expect(await screen.findByText('Announcements card')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(screen.getByRole('main')).toHaveFocus();
  });

  // One read still down: the notice goes and that section's own line is back.
  it('puts focus on the main landmark when one read still fails after Try again', async () => {
    renderHome([
      ['League announcements', flaky('Announcements card')],
      ['Team of the Week', flaky('Team of the Week card')],
      ['Pending scores', vi.fn(() => Promise.reject(new Error('Failed to fetch')))],
    ]);

    await screen.findByRole('alert');
    pressTryAgain();

    expect(await screen.findByRole('status')).toHaveTextContent('Pending scores couldn’t load.');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('leaves focus alone when the reader moved on during the retry', async () => {
    renderHome([
      ['League announcements', flaky('Announcements card')],
      ['Team of the Week', flaky('Team of the Week card')],
    ]);

    await screen.findByRole('alert');
    pressTryAgain();
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    elsewhere.focus();

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(elsewhere).toHaveFocus();
  });

  // The offline bar under the header is the one notice.
  it('adds no notice offline', async () => {
    mockOnline = false;
    const announcements = flaky('Announcements card');
    renderHome([
      ['League announcements', announcements],
      ['Team of the Week', flaky('Team of the Week card')],
      ['Weekly recap', flaky('Weekly recap card')],
    ]);

    await waitFor(() => expect(announcements).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByText(/couldn’t load/u)).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
