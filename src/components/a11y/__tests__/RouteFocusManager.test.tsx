import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useEffect, useRef, useState } from 'react';
import {
  createBrowserRouter,
  Link,
  MemoryRouter,
  Outlet,
  Route,
  RouterProvider,
  Routes,
  useNavigate,
} from 'react-router';
import { describe, expect, it } from 'vitest';

import { RouteFocusManager } from '../RouteFocusManager';

const Harness: React.FC = () => {
  const mainRef = useRef<HTMLElement>(null);
  const navigate = useNavigate();

  return (
    <>
      <button type="button" onClick={() => navigate('/standings')}>
        standings
      </button>
      <button type="button" onClick={() => navigate(-1)}>
        back
      </button>
      <main ref={mainRef} id="main-content" tabIndex={-1} data-testid="main">
        <Routes>
          <Route path="/" element={<h1>Home</h1>} />
          <Route path="/standings" element={<h1>Standings</h1>} />
        </Routes>
        <RouteFocusManager mainRef={mainRef} />
      </main>
    </>
  );
};

/** A page that only draws its team links once its data "arrives". */
const TeamList: React.FC<{ delayMs: number }> = ({ delayMs }) => {
  const [loaded, setLoaded] = useState(delayMs === 0);
  useEffect(() => {
    if (delayMs === 0) return undefined;
    const timer = window.setTimeout(() => setLoaded(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  if (!loaded) return <p>Loading</p>;
  return (
    <>
      <h1>Schedule</h1>
      <Link to="/teams/rail-riders">Rail Riders logo</Link>
      <Link to="/teams/rail-riders">Rail Riders</Link>
      <Link to="/teams/pin-pals">Pin Pals</Link>
    </>
  );
};

const TeamPage: React.FC = () => {
  const navigate = useNavigate();
  return (
    <>
      <h1>Team</h1>
      <button type="button" onClick={() => navigate(-1)}>
        Go back
      </button>
      <button type="button" onClick={() => navigate('/standings')}>
        Standings
      </button>
    </>
  );
};

/** A page that tidies its own address as soon as it opens, as the Schedule does. */
const TidyPage: React.FC = () => {
  const navigate = useNavigate();
  useEffect(() => {
    navigate('/tidy?date=2026-09-03', { replace: true });
  }, [navigate]);
  return <h1>Tidy</h1>;
};

const BackPage: React.FC = () => {
  const navigate = useNavigate();
  return (
    <>
      <h1>Standings</h1>
      <button type="button" onClick={() => navigate(-1)}>
        Go back
      </button>
    </>
  );
};

const ListHarness: React.FC<{ delayMs?: number }> = ({ delayMs = 0 }) => {
  const mainRef = useRef<HTMLElement>(null);
  return (
    <main ref={mainRef} id="main-content" tabIndex={-1} data-testid="main">
      <Routes>
        <Route path="/schedule" element={<TeamList delayMs={delayMs} />} />
        <Route path="/teams/:slug" element={<TeamPage />} />
        <Route path="/standings" element={<BackPage />} />
        <Route path="/tidy" element={<TidyPage />} />
      </Routes>
      <RouteFocusManager mainRef={mainRef} />
    </main>
  );
};

describe('RouteFocusManager', () => {
  it('does not move focus on initial render', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Harness />
      </MemoryRouter>
    );

    expect(screen.getByTestId('main')).not.toHaveFocus();
  });

  it('moves focus to the main landmark after PUSH navigation', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <Harness />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: 'standings' }));

    await waitFor(() => {
      expect(screen.getByTestId('main')).toHaveFocus();
    });
  });

  it('does not steal focus after POP navigation', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <Harness />
      </MemoryRouter>
    );

    const standingsButton = screen.getByRole('button', { name: 'standings' });
    await user.click(standingsButton);
    await waitFor(() => expect(screen.getByTestId('main')).toHaveFocus());

    const backButton = screen.getByRole('button', { name: 'back' });
    backButton.focus();
    await user.keyboard('{Enter}');

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument());
    expect(screen.getByTestId('main')).not.toHaveFocus();
    expect(backButton).toHaveFocus();
  });

  it('still focuses the main landmark when the new page tidies its address', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/teams/pin-pals']}>
        <ListHarness />
        <Link to="/tidy">Tidy page</Link>
      </MemoryRouter>
    );

    await user.click(screen.getByRole('link', { name: 'Tidy page' }));

    await waitFor(() => expect(screen.getByTestId('main')).toHaveFocus());
  });

  describe('on Back', () => {
    it('hands focus back to the link the reader pressed to leave the page', async () => {
      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={['/schedule']}>
          <ListHarness />
        </MemoryRouter>
      );

      await user.click(screen.getByRole('link', { name: 'Pin Pals' }));
      await waitFor(() => expect(screen.getByTestId('main')).toHaveFocus());

      await user.click(screen.getByRole('button', { name: 'Go back' }));

      await waitFor(() => expect(screen.getByRole('link', { name: 'Pin Pals' })).toHaveFocus());
    });

    it('picks the same one of two links that share an address', async () => {
      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={['/schedule']}>
          <ListHarness />
        </MemoryRouter>
      );

      await user.click(screen.getByRole('link', { name: 'Rail Riders' }));
      await waitFor(() =>
        expect(screen.getByRole('heading', { name: 'Team' })).toBeInTheDocument()
      );
      await user.click(screen.getByRole('button', { name: 'Go back' }));

      await waitFor(() => expect(screen.getByRole('link', { name: 'Rail Riders' })).toHaveFocus());
    });

    it('waits for a page that draws its links after its data arrives', async () => {
      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={['/schedule']}>
          <ListHarness delayMs={250} />
        </MemoryRouter>
      );

      await user.click(await screen.findByRole('link', { name: 'Pin Pals' }));
      await waitFor(() =>
        expect(screen.getByRole('heading', { name: 'Team' })).toBeInTheDocument()
      );
      await user.click(screen.getByRole('button', { name: 'Go back' }));

      expect(screen.getByText('Loading')).toBeInTheDocument();
      await waitFor(() => expect(screen.getByRole('link', { name: 'Pin Pals' })).toHaveFocus(), {
        timeout: 2000,
      });
    });

    it('finds the link when the page tidied its address just before the press', async () => {
      // The Schedule writes an opened slot to its address with `replace`, which
      // gives the entry a new key. The router writes that key to the browser
      // history at once; React draws it a moment later. A press in between was
      // filed under the old key, so Back (to the new key) found nothing.
      window.history.replaceState(null, '', '/schedule');
      const Shell: React.FC = () => {
        const mainRef = useRef<HTMLElement>(null);
        return (
          <main ref={mainRef} id="main-content" tabIndex={-1} data-testid="main">
            <Outlet />
            <RouteFocusManager mainRef={mainRef} />
          </main>
        );
      };
      const router = createBrowserRouter([
        {
          element: <Shell />,
          children: [
            { path: '/schedule', element: <TeamList delayMs={0} /> },
            { path: '/teams/:slug', element: <TeamPage /> },
          ],
        },
      ]);
      const user = userEvent.setup();
      render(<RouterProvider router={router} />);
      await screen.findByRole('link', { name: 'Pin Pals' });

      // The tidy write as the router makes it, before React has drawn it.
      const state: unknown = window.history.state;
      window.history.replaceState(
        { ...(typeof state === 'object' ? state : null), key: 'tidied' },
        '',
        '/schedule?slot=open'
      );

      await user.click(screen.getByRole('link', { name: 'Pin Pals' }));
      await screen.findByRole('heading', { name: 'Team' });
      await user.click(screen.getByRole('button', { name: 'Go back' }));

      await waitFor(() => expect(router.state.location.key).toBe('tidied'));
      await waitFor(() => expect(screen.getByRole('link', { name: 'Pin Pals' })).toHaveFocus());
      router.dispose();
    });

    it('restores nothing when the reader left the page without a link', async () => {
      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={['/teams/pin-pals']}>
          <ListHarness />
        </MemoryRouter>
      );

      await user.click(screen.getByRole('button', { name: 'Standings' }));
      await waitFor(() => expect(screen.getByTestId('main')).toHaveFocus());
      await user.click(screen.getByRole('button', { name: 'Go back' }));

      await waitFor(() =>
        expect(screen.getByRole('heading', { name: 'Team' })).toBeInTheDocument()
      );
      expect(screen.getByRole('button', { name: 'Standings' })).not.toHaveFocus();
      expect(document.body).toHaveFocus();
    });
  });
});
