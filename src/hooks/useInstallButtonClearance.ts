import { useEffect } from 'react';

/** Marks the footer's last pixel (Footer.tsx). */
export const INSTALL_CLEAR_ANCHOR = 'data-install-clear-anchor';
/** Set on <body> while that pixel is on screen (src/styles/base.css). */
export const INSTALL_CLEAR_FLAG = 'data-install-clear';

/**
 * Lets the floating install button (Progressier, injected into <body>) show on
 * Home only while the page is scrolled to its end.
 *
 * The button floats at the bottom right. Anywhere else on the page it covered
 * Top Teams, match rows and their buttons. The footer keeps empty room for it
 * at the very end of the page (base.css), so the button is clear of content
 * exactly when the footer's last pixel is on screen. That works for every
 * screen size and page length, with no fixed offset.
 *
 * Without IntersectionObserver the flag is never set and the floating button
 * stays hidden. Install is still in the phone menu.
 */
export function useInstallButtonClearance(): void {
  useEffect(() => {
    const anchor = document.querySelector(`[${INSTALL_CLEAR_ANCHOR}]`);
    if (!anchor || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry?.isIntersecting) document.body.setAttribute(INSTALL_CLEAR_FLAG, '');
      else document.body.removeAttribute(INSTALL_CLEAR_FLAG);
    });
    observer.observe(anchor);

    return () => {
      observer.disconnect();
      document.body.removeAttribute(INSTALL_CLEAR_FLAG);
    };
  }, []);
}
