import { act, render, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';

import { RouteTitleFallback } from '../RouteTitleFallback';

const titles = () => [...document.head.querySelectorAll('title')].map((title) => title.textContent);

/** Render the fallback beside a page that may or may not have its own title. */
const renderAt = (path: string) => {
  const router = createMemoryRouter(
    [
      {
        path: '/teams',
        element: (
          <>
            <RouteTitleFallback />
            <title>Our own team title</title>
          </>
        ),
      },
      { path: '*', element: <RouteTitleFallback /> },
    ],
    { initialEntries: [path] }
  );
  return { router, ...render(<RouterProvider router={router} />) };
};

describe('RouteTitleFallback', () => {
  it.each([
    ['/admin/teams', 'Admin Dashboard | 717REC'],
    ['/forgot-password', 'Forgot Password | 717REC'],
    ['/no-such-page', 'Page Not Found | 717REC'],
  ])('names %s, a page with no title of its own', (path, title) => {
    renderAt(path);
    expect(titles()).toEqual([title]);
  });

  it('leaves one title when the page has its own', async () => {
    renderAt('/teams');
    await waitFor(() => expect(titles()).toEqual(['Our own team title']));
  });

  it('keeps exactly one title through navigation both ways', async () => {
    const { router } = renderAt('/admin/teams');

    await act(() => router.navigate('/teams'));
    await waitFor(() => expect(titles()).toEqual(['Our own team title']));

    await act(() => router.navigate('/admin/scores'));
    await waitFor(() => expect(titles()).toEqual(['Admin Dashboard | 717REC']));
  });

  it('returns when a page drops its title with no route change', async () => {
    renderAt('/admin/teams');
    const pageTitle = document.createElement('title');
    pageTitle.textContent = 'Loaded';
    document.head.append(pageTitle);
    await waitFor(() => expect(titles()).toEqual(['Loaded']));

    pageTitle.remove();
    await waitFor(() => expect(titles()).toEqual(['Admin Dashboard | 717REC']));
  });
});
