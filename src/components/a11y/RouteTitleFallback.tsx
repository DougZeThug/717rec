import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router';

import { getPageViewTitle } from '@/utils/routeName';

/**
 * Names the browser tab whenever the page on screen brings no title of its own:
 * the admin and password pages, and the loading, error and not-found views of
 * the others. WCAG 2.4.2 needs a title on every one of them.
 *
 * It steps aside as soon as a page adds its own title, so the head never holds
 * two. It watches the head because a page can swap a titled view for an
 * untitled one with no route change.
 */
export const RouteTitleFallback = () => {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    const { head } = document;
    const fallback = document.createElement('title');
    fallback.textContent = getPageViewTitle(pathname);

    /** Show the fallback only while no other title is in the head. */
    const sync = () => {
      const pageHasTitle = [...head.querySelectorAll('title')].some((title) => title !== fallback);
      if (pageHasTitle) fallback.remove();
      else if (!fallback.isConnected) head.append(fallback);
    };

    sync();
    const observer = new MutationObserver(sync);
    observer.observe(head, { childList: true });
    return () => {
      observer.disconnect();
      fallback.remove();
    };
  }, [pathname]);

  return null;
};
