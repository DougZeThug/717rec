import { AnimatePresence, m } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';

import { Button } from '@/components/ui/button';
import { animatedStart } from '@/lib/motionFeaturesLoaded';

import NavActions from './NavActions';
import NavLinks from './NavLinks';

const PANEL_ID = 'mobile-navigation-panel';

/**
 * The narrow-screen navigation menu.
 *
 * This is a disclosure, not a dialog: the panel opens under the top bar. On
 * the paper top bar it is a full-width panel
 * that lies over the top of the page (`paper-menu-panel` in paper.css). It therefore uses `aria-expanded` and
 * `aria-controls` rather than a dialog role, and it does not trap focus. It
 * does move focus into the panel when it opens, close on Escape, and return
 * focus to the button afterwards.
 */
const MobileMenu: React.FC = React.memo(() => {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Tracks whether the last close was driven by the keyboard, so focus is
  // returned to the button only when a keyboard user asked for it.
  const returnFocusRef = useRef(false);

  // Close menu on route change
  useEffect(() => {
    setIsOpen(false);
  }, [location.pathname]);

  // Memoize toggle handler
  const toggleMenu = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

  // Memoize close handler for NavLinks
  const handleLinkClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  // Escape closes the menu and gives the button its focus back.
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      returnFocusRef.current = true;
      setIsOpen(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Move focus into the panel on open, and back to the button on an Escape close.
  useEffect(() => {
    if (isOpen) {
      document.getElementById(PANEL_ID)?.querySelector<HTMLElement>('a, button')?.focus();
    } else if (returnFocusRef.current) {
      returnFocusRef.current = false;
      triggerRef.current?.focus();
    }
  }, [isOpen]);

  return (
    <div className="lg:hidden" style={{ minWidth: '120px', minHeight: '44px' }}>
      <div className="flex items-center justify-end gap-2">
        <NavActions size="sm" />
        <Button
          ref={triggerRef}
          variant="ghost"
          size="icon"
          className="text-white min-h-11 min-w-11"
          onClick={toggleMenu}
          aria-label={isOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={isOpen}
          aria-controls={PANEL_ID}
          style={{ width: '44px', height: '44px' }}
        >
          <m.div
            layout={false}
            animate={{ rotate: isOpen ? 90 : 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            {isOpen ? <X className="size-6" /> : <Menu className="size-6" />}
          </m.div>
        </Button>
      </div>

      <AnimatePresence>
        {isOpen && (
          <m.div
            id={PANEL_ID}
            // paper-menu-panel: on the paper top bar this opens as a full-width
            // poster list under the bar (paper.css).
            className="paper-menu-panel lg:hidden overflow-hidden"
            // maxHeight, as before, not height: it is only a ceiling that lets
            // the panel grow into view. The real cap is the scroll box inside.
            // Before the animation features arrive the panel would stay at
            // this hidden start (a tap early in a slow load opened an invisible
            // menu), so it then shows at once with no grow-in.
            initial={animatedStart({ opacity: 0, maxHeight: 0 })}
            animate={{ opacity: 1, maxHeight: '100vh' }}
            exit={{ opacity: 0, maxHeight: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            {/* The outer box clips while it animates open. This inner box scrolls
                once it is open: a fixed 500px cap used to cut off the last links
                (Admin) when the list was taller, and on a short phone held on its
                side. 5rem leaves room for the top bar. With large text the bar
                wraps to two rows (nav under 20rem), so leave 8rem. On a very
                short screen (a phone on its side) 8rem of large text is more
                than the screen, so keep at least a quarter of it, which still
                fits under the bar. */}
            <div className="pt-2 pb-3 space-y-1 max-h-[calc(100vh-5rem)] supports-[height:100dvh]:max-h-[calc(100dvh-5rem)] @max-[20rem]:max-h-[max(calc(100vh-8rem),25vh)] @max-[20rem]:supports-[height:100dvh]:max-h-[max(calc(100dvh-8rem),25dvh)] overflow-y-auto overscroll-contain">
              <NavLinks isMobile onLinkClick={handleLinkClose} />
              {/* Install entry. The install service (Progressier, loaded once
                  the first page has its data) finds any element with the class
                  progressier-install-button and runs the install on a tap.
                  It replaces everything inside the button with its own text
                  (data-install, or data-installed once the app is installed),
                  so React must render nothing inside it: React children here
                  would be removed under React and crash a later re-render.
                  The row stays hidden until the service marks it
                  `initialized`, and paper.css styles the service's text like
                  the NavLinks rows. */}
              <button
                type="button"
                className="progressier-install-button flex items-center w-full min-h-11 px-4 py-3 text-sm font-medium text-white hover:bg-white/10 rounded-md transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-cornhole-navy"
                data-icons="false"
                data-install="Install app"
                data-installed="Open app"
              />
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
});

MobileMenu.displayName = 'MobileMenu';

export default MobileMenu;
