import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';

import { __resetEntryMemoryForTests, useEntryState, useIsReturnVisit } from '../useEntryState';

const ListPage: React.FC = () => {
  const [search, setSearch] = useEntryState('search', '');
  const isReturn = useIsReturnVisit('list');
  return (
    <>
      <p>{isReturn ? 'Return visit' : 'First visit'}</p>
      <input aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
    </>
  );
};

const open = () => {
  const router = createMemoryRouter(
    [
      { path: '/list', element: <ListPage /> },
      { path: '/other', element: <h1>Other</h1> },
    ],
    { initialEntries: ['/list'] }
  );
  render(<RouterProvider router={router} />);
  return {
    go: (to: string) => act(() => router.navigate(to)),
    replace: (to: string) => act(() => router.navigate(to, { replace: true })),
    back: () => act(() => router.navigate(-1)),
    forward: () => act(() => router.navigate(1)),
  };
};
const search = () => screen.getByRole('textbox', { name: 'Search' });

describe('useEntryState and useIsReturnVisit', () => {
  beforeEach(() => __resetEntryMemoryForTests());

  it('brings the view back on Back, and again on a second Back', async () => {
    const { go, back, forward } = open();
    expect(screen.getByText('First visit')).toBeInTheDocument();
    await userEvent.type(search(), 'jager');

    await go('/other');
    await back();
    expect(search()).toHaveValue('jager');
    expect(screen.getByText('Return visit')).toBeInTheDocument();

    await forward();
    await back();
    expect(search()).toHaveValue('jager');
  });

  it('starts clean on a fresh visit to the same page, and keeps both apart', async () => {
    const { go, back } = open();
    await userEvent.type(search(), 'jager');
    await go('/other');
    await go('/list');

    expect(search()).toHaveValue('');
    expect(screen.getByText('First visit')).toBeInTheDocument();
    await userEvent.type(search(), 'pin');

    await back();
    await back();
    expect(search()).toHaveValue('jager');
  });

  it('gives each entry its own view while the page stays open', async () => {
    const { go, back, forward } = open();
    await userEvent.type(search(), 'jager');
    // The same page again, without its search in the address: nothing is mounted anew.
    await go('/list?tab=1');
    expect(search()).toHaveValue('jager');
    await userEvent.clear(search());
    await userEvent.type(search(), 'pin');

    await back();
    expect(search()).toHaveValue('jager');
    await forward();
    expect(search()).toHaveValue('pin');
  });

  it('keeps the view when the page tidies its own address', async () => {
    const { go, replace, back } = open();
    await userEvent.type(search(), 'jager');
    await replace('/list?tab=1');
    expect(search()).toHaveValue('jager');

    await go('/other');
    await back();
    expect(search()).toHaveValue('jager');
  });
});
