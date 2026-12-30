import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';

import { expectNoAxeViolations } from '@/test/a11y';
import type { NamedMatch } from '@/utils/seasonCard/buildSeasonCard';
import type { CardPresentation, ResultRow } from '@/utils/seasonCard/presentCard';

import SeasonCardResults from '../SeasonCardResults';

const match = (id: string) => ({ id, result: 'W', playoff: null }) as NamedMatch;
const row = (id: string, extra: Partial<ResultRow> = {}): ResultRow => ({
  id,
  opponentName: `Team ${id}`,
  opponentLogoUrl: null,
  isNamed: true,
  round: 'October 8',
  seed: null,
  verb: 'Won',
  prize: null,
  isDecider: false,
  isKey: false,
  score: '2–0',
  spoken: `October 8: Us beat Team ${id} 2–0.`,
  href: `/compare?match=${id}`,
  ...extra,
});
const RUN = {
  label: 'See the two wins',
  parts: [{ title: null, rows: [row('a'), row('b', { href: null, isNamed: false })] }],
};
const TURN = {
  label: 'See the start and the rest',
  parts: [
    { title: 'The start: 0–1', rows: [row('a')] },
    { title: 'Playoffs: 1–0', rows: [row('b')] },
  ],
};
const shown = (proof: CardPresentation['proof']) =>
  ({
    strip: { regular: [match('a'), match('b')], playoffs: [], marked: ['a', 'b'], spoken: 'Wins.' },
    rows: [],
    number: null,
    proof,
  }) as unknown as CardPresentation;
const tree = (proof: CardPresentation['proof']) => (
  <MemoryRouter>
    <SeasonCardResults shown={shown(proof)} />
  </MemoryRouter>
);
const button = (name: string) => screen.getByRole('button', { name });

// Every test in this file shares one browser history entry.
beforeEach(() => window.history.replaceState(null, ''));

describe('the matches behind a strip', () => {
  it('stay closed until the reader asks, by key too, and link to the exact match', async () => {
    const { container } = render(tree(RUN));
    expect(button(RUN.label)).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();

    await userEvent.tab();
    expect(button(RUN.label)).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(button(RUN.label)).toHaveAttribute('aria-expanded', 'true');
    expect(button(RUN.label)).toHaveFocus();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    // A match the card may not link to is still told.
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/compare?match=a');
    await expectNoAxeViolations(container);

    await userEvent.keyboard('{Enter}');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('name each part of a season that turned', async () => {
    render(tree(TURN));
    await userEvent.click(button(TURN.label));
    const playoffs = screen.getByRole('list', { name: 'Playoffs: 1–0' });
    expect(within(playoffs).getByRole('link')).toHaveAttribute('href', '/compare?match=b');
  });

  it('are open again when the reader comes back to the entry', async () => {
    const { unmount } = render(tree(RUN));
    await userEvent.click(button(RUN.label));
    unmount();
    render(tree(RUN));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('close when the reader picks another story', async () => {
    const { rerender } = render(tree(RUN));
    await userEvent.click(button(RUN.label));
    rerender(tree(TURN));
    expect(button(TURN.label)).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('are not offered without a pattern', () => {
    render(tree(null));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
