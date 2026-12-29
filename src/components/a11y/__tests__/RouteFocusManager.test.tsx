import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
import { afterEach, describe, expect, it, vi } from 'vitest';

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

/** A control outside the page, like the app's header: it stays on screen. */
const NavButton: React.FC<{ to?: string; label: string }> = ({ to, label }) => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => (to ? navigate(to) : navigate(-1))}>
      {label}
    </button>
  );
};

/** A list page with a link that only changes its own address (a filter). */
const FilterPage: React.FC = () => {
  const navigate = useNavigate();
  return (
    <>
      <h1>Schedule</h1>
      <Link to="/schedule?night=next">Next night</Link>
      <button type="button" onClick={() => navigate('/standings')}>
        Open standings
      </button>
    </>
  );
};

const FilterHarness: React.FC = () => {
  const mainRef = useRef<HTMLElement>(null);
  return (
    <main ref={mainRef} id="main-content" tabIndex={-1} data-testid="main">
      <Routes>
        <Route path="/schedule" element={<FilterPage />} />
        <Route path="/standings" element={<BackPage />} />
      </Routes>
      <RouteFocusManager mainRef={mainRef} />
    </main>
  );
};

/** Another page that links to a team the Schedule also lists. */
const RosterPage: React.FC = () => (
  <>
    <h1>Roster</h1>
    <Link to="/teams/pin-pals">Pin Pals roster</Link>
  </>
);

/** A button that opens a dialog with a team link in it. Back finds the dialog closed. */
const DialogPage: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <h1>Compare</h1>
      <Link to="/teams/pin-pals">Pin Pals</Link>
      <button type="button" id="open-matches" onClick={() => setIsOpen(true)}>
        14 decided matches
      </button>
      {isOpen && (
        <div role="dialog" data-return-to="open-matches">
          <Link to="/teams/pin-pals">Pin Pals in the list</Link>
        </div>
      )}
    </>
  );
};

/** A page that opens with its dialog. `holds`: it keeps the focus for the link. */
const OpenDialogPage: React.FC<{ holds: boolean }> = ({ holds }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => dialogRef.current?.focus(), []);
  return (
    <>
      <Link to="/teams/pin-pals">Pin Pals</Link>
      <div role="dialog" ref={dialogRef} tabIndex={-1} data-holds-focus={holds || undefined}>
        <Link to="/teams/pin-pals" id="in-list" data-return-to="in-list">
          Pin Pals in the list
        </Link>
      </div>
    </>
  );
};

const DialogHarness: React.FC = () => {
  const mainRef = useRef<HTMLElement>(null);
  return (
    <main ref={mainRef} id="main-content" tabIndex={-1} data-testid="main">
      <Routes>
        <Route path="/compare" element={<DialogPage />} />
        <Route path="/compare/matches" element={<OpenDialogPage holds />} />
        <Route path="/compare/other" element={<OpenDialogPage holds={false} />} />
        <Route path="/teams/:slug" element={<TeamPage />} />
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

    it('focuses the button that opened the dialog the link was in', async () => {
      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={['/compare']}>
          <DialogHarness />
        </MemoryRouter>
      );

      await user.click(screen.getByRole('button', { name: '14 decided matches' }));
      await user.click(screen.getByRole('link', { name: 'Pin Pals in the list' }));
      await screen.findByRole('heading', { name: 'Team' });
      await user.click(screen.getByRole('button', { name: 'Go back' }));

      // Not the page's own link to the same team.
      await waitFor(() =>
        expect(screen.getByRole('button', { name: '14 decided matches' })).toHaveFocus()
      );
    });

    it('focuses the link itself when Back finds its dialog open', async () => {
      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={['/compare/matches']}>
          <DialogHarness />
        </MemoryRouter>
      );

      await user.click(screen.getByRole('link', { name: 'Pin Pals in the list' }));
      await screen.findByRole('heading', { name: 'Team' });
      await user.click(screen.getByRole('button', { name: 'Go back' }));

      await waitFor(() =>
        expect(screen.getByRole('link', { name: 'Pin Pals in the list' })).toHaveFocus()
      );
    });

    it('leaves the focus on any other dialog, such as an open pop-up', async () => {
      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={['/compare/other']}>
          <DialogHarness />
        </MemoryRouter>
      );

      await user.click(screen.getByRole('link', { name: 'Pin Pals in the list' }));
      await screen.findByRole('heading', { name: 'Team' });
      await user.click(screen.getByRole('button', { name: 'Go back' }));

      expect(await screen.findByRole('dialog')).toHaveFocus();
      expect(screen.getByRole('link', { name: 'Pin Pals in the list' })).not.toHaveFocus();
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

    describe('edge cases', () => {
      afterEach(() => {
        vi.useRealTimers();
        // Earlier tests leave a browser router's entry in the history.
        window.history.replaceState(null, '', '/');
      });

      it('ignores a link opened in a new tab with Ctrl', async () => {
        window.history.replaceState(null, '', '/');
        // The browser opens the new tab; this page stays where it is.
        const keepPage = (event: MouseEvent) => event.preventDefault();
        document.addEventListener('click', keepPage);
        render(
          <MemoryRouter initialEntries={['/schedule']}>
            <ListHarness />
            <NavButton to="/standings" label="Open standings" />
          </MemoryRouter>
        );

        fireEvent.click(screen.getByRole('link', { name: 'Pin Pals' }), { ctrlKey: true });
        expect(screen.getByRole('heading', { name: 'Schedule' })).toBeInTheDocument();

        // The reader then leaves by a control that is not a link.
        fireEvent.click(screen.getByRole('button', { name: 'Open standings' }));
        await screen.findByRole('heading', { name: 'Standings' });
        fireEvent.click(screen.getByRole('button', { name: 'Go back' }));

        const pinPals = await screen.findByRole('link', { name: 'Pin Pals' });
        expect(pinPals).not.toHaveFocus();
        document.removeEventListener('click', keepPage);
      });

      it('leaves focus where the reader put it on the way back', async () => {
        window.history.replaceState(null, '', '/');
        const user = userEvent.setup();
        render(
          <MemoryRouter initialEntries={['/schedule']}>
            <ListHarness />
            <NavButton label="Header back" />
          </MemoryRouter>
        );

        await user.click(screen.getByRole('link', { name: 'Pin Pals' }));
        await screen.findByRole('heading', { name: 'Team' });
        // The header's Back button stays on screen and keeps focus.
        await user.click(screen.getByRole('button', { name: 'Header back' }));

        const pinPals = await screen.findByRole('link', { name: 'Pin Pals' });
        expect(screen.getByRole('button', { name: 'Header back' })).toHaveFocus();
        expect(pinPals).not.toHaveFocus();
      });

      it('still finds the link when another script left a non-text key in the history', async () => {
        window.history.replaceState({ key: 42 }, '', '/');
        const user = userEvent.setup();
        render(
          <MemoryRouter initialEntries={['/schedule']}>
            <ListHarness />
          </MemoryRouter>
        );

        await user.click(screen.getByRole('link', { name: 'Pin Pals' }));
        await screen.findByRole('heading', { name: 'Team' });
        await user.click(screen.getByRole('button', { name: 'Go back' }));

        await waitFor(() => expect(screen.getByRole('link', { name: 'Pin Pals' })).toHaveFocus());
      });

      it('ignores a click sent to the document itself', async () => {
        window.history.replaceState(null, '', '/');
        const onError = vi.fn();
        window.addEventListener('error', onError);
        const user = userEvent.setup();
        render(
          <MemoryRouter initialEntries={['/schedule']}>
            <ListHarness />
          </MemoryRouter>
        );

        await user.click(screen.getByRole('link', { name: 'Pin Pals' }));
        await screen.findByRole('heading', { name: 'Team' });
        document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await user.click(screen.getByRole('button', { name: 'Go back' }));

        await waitFor(() => expect(screen.getByRole('link', { name: 'Pin Pals' })).toHaveFocus());
        expect(onError).not.toHaveBeenCalled();
        window.removeEventListener('error', onError);
      });

      it('leaves the focus in a dialog that opened with the page', async () => {
        window.history.replaceState(null, '', '/');
        const user = userEvent.setup();
        const DialogPage = () => (
          <div role="dialog" data-state="open">
            <button type="button" ref={(button) => button?.focus()}>
              In the dialog
            </button>
          </div>
        );
        const Harness = () => {
          const mainRef = useRef<HTMLElement>(null);
          return (
            <main ref={mainRef} tabIndex={-1}>
              <Routes>
                <Route path="/schedule" element={<Link to="/compare">Compare</Link>} />
                <Route path="/compare" element={<DialogPage />} />
              </Routes>
              <RouteFocusManager mainRef={mainRef} />
            </main>
          );
        };
        render(
          <MemoryRouter initialEntries={['/schedule']}>
            <Harness />
          </MemoryRouter>
        );
        await user.click(screen.getByRole('link', { name: 'Compare' }));
        await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

        expect(screen.getByRole('button', { name: 'In the dialog' })).toHaveFocus();
      });

      it('finds the link again after a reload on the next page', async () => {
        window.history.replaceState(null, '', '/');
        const user = userEvent.setup();
        const first = render(
          <MemoryRouter initialEntries={['/schedule']}>
            <ListHarness />
          </MemoryRouter>
        );
        await user.click(screen.getByRole('link', { name: 'Pin Pals' }));
        await screen.findByRole('heading', { name: 'Team' });
        // The reload empties the app's memory. The entry keeps its own note.
        first.unmount();
        render(
          <MemoryRouter initialEntries={['/schedule', '/teams/pin-pals']} initialIndex={1}>
            <ListHarness />
          </MemoryRouter>
        );
        await user.click(screen.getByRole('button', { name: 'Go back' }));

        await waitFor(() => expect(screen.getByRole('link', { name: 'Pin Pals' })).toHaveFocus());
      });

      it.each([
        ['at once', false],
        ['after a reload on the next page', true],
      ])('forgets an old press when the reader left without a link: Back %s', async (_, reload) => {
        window.history.replaceState(null, '', '/');
        const user = userEvent.setup();
        const page = (entries: string[]) => (
          <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
            <NavButton to="/standings" label="Search result" />
            <ListHarness />
          </MemoryRouter>
        );
        const first = render(page(['/schedule']));
        await user.click(screen.getByRole('link', { name: 'Pin Pals' }));
        await user.click(await screen.findByRole('button', { name: 'Go back' }));
        await waitFor(() => expect(screen.getByRole('link', { name: 'Pin Pals' })).toHaveFocus());

        await user.click(screen.getByRole('button', { name: 'Search result' }));
        await screen.findByRole('heading', { name: 'Standings' });
        if (reload) {
          first.unmount();
          render(page(['/schedule', '/standings']));
        }
        await user.click(screen.getByRole('button', { name: 'Go back' }));

        await screen.findByRole('link', { name: 'Pin Pals' });
        expect(document.body).toHaveFocus();
      });

      it('does not file a press that only changed the page address', async () => {
        window.history.replaceState(null, '', '/');
        const user = userEvent.setup();
        render(
          <MemoryRouter initialEntries={['/schedule']}>
            <FilterHarness />
          </MemoryRouter>
        );

        // Same page, new address: the reader has not left the Schedule yet.
        await user.click(screen.getByRole('link', { name: 'Next night' }));
        await user.click(screen.getByRole('button', { name: 'Open standings' }));
        await screen.findByRole('heading', { name: 'Standings' });
        await user.click(screen.getByRole('button', { name: 'Go back' }));

        const nextNight = await screen.findByRole('link', { name: 'Next night' });
        expect(nextNight).not.toHaveFocus();
        expect(document.body).toHaveFocus();
      });

      it('stops looking after about three seconds', () => {
        window.history.replaceState(null, '', '/');
        vi.useFakeTimers();
        render(
          <MemoryRouter initialEntries={['/schedule']}>
            <ListHarness delayMs={5000} />
          </MemoryRouter>
        );
        act(() => {
          vi.advanceTimersByTime(5000);
        });

        fireEvent.click(screen.getByRole('link', { name: 'Pin Pals' }));
        fireEvent.click(screen.getByRole('button', { name: 'Go back' }));
        expect(screen.getByText('Loading')).toBeInTheDocument();

        // The page takes five seconds to draw its links; the search ends first.
        act(() => {
          vi.advanceTimersByTime(5000);
        });
        expect(screen.getByRole('link', { name: 'Pin Pals' })).toBeInTheDocument();
        // Time for one more try, had the search not stopped.
        act(() => {
          vi.advanceTimersByTime(1000);
        });

        expect(screen.getByRole('link', { name: 'Pin Pals' })).not.toHaveFocus();
      });

      it('stops looking when the reader moves on before the link appears', () => {
        window.history.replaceState(null, '', '/');
        vi.useFakeTimers();
        render(
          <MemoryRouter initialEntries={['/schedule']}>
            <ListHarness delayMs={5000} />
            <Routes>
              <Route path="/roster" element={<RosterPage />} />
              <Route path="*" element={null} />
            </Routes>
            <Link to="/roster">Roster</Link>
          </MemoryRouter>
        );
        act(() => {
          vi.advanceTimersByTime(5000);
        });

        fireEvent.click(screen.getByRole('link', { name: 'Pin Pals' }));
        fireEvent.click(screen.getByRole('button', { name: 'Go back' }));
        expect(screen.getByText('Loading')).toBeInTheDocument();
        // Still waiting for the Schedule's links, the reader opens the Roster.
        fireEvent.click(screen.getByRole('link', { name: 'Roster' }));
        act(() => {
          vi.advanceTimersByTime(1000);
        });

        // The old search must not land on the Roster's link to the same team.
        expect(screen.getByRole('link', { name: 'Pin Pals roster' })).not.toHaveFocus();
        expect(screen.getByTestId('main')).toHaveFocus();
      });
    });
  });
});
