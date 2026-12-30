import {
  BarChart3,
  Calendar,
  Clock,
  HelpCircle,
  Home,
  Mail,
  MessageSquare,
  Shield,
  Trophy,
  Users,
} from 'lucide-react';
import React, { useCallback, useMemo } from 'react';
import { NavLink, useLocation } from 'react-router';

import { useAdminAccess } from '@/hooks/useAdminAccess';
import { cn } from '@/lib/utils';
import { ICON_SIZES, ICON_STROKE } from '@/styles/icon-system';
import { isAdminConsolePath } from '@/utils/adminPath';
import { prefetchRoute } from '@/utils/routePrefetch';
import { confirmLeavingClick } from '@/utils/unsavedChanges';

/** The desktop links that show their names at every width. */
const KEEPS_NAME = new Set(['/teams', '/schedule', '/stats']);

interface NavLinksProps {
  isMobile?: boolean;
  onLinkClick?: () => void;
}

const NavLinks: React.FC<NavLinksProps> = React.memo(({ isMobile = false, onLinkClick }) => {
  const { isAdminAccessGranted, isLoading: adminCheckLoading } = useAdminAccess();
  const { pathname } = useLocation();
  const activeClass = 'bg-white/20 text-white';
  // Held back until the profile has loaded, so Admin does not appear late.
  const showAdminLink = isAdminAccessGranted && !adminCheckLoading;
  // The row holds nine links, three account controls, the search button and, for
  // an admin, Admin, inside a container that stops growing at 1368px. Teams,
  // Schedule and Standings always show their names (KEEPS_NAME). The other names
  // need about 1280px, and 1400 with Admin: until then only the icon shows, with
  // the name left for screen readers and the tooltip. Wide padding needs 1400,
  // and never fits with Admin. Rem widths, so a larger browser text size moves
  // the steps with the text. Each class is written out whole so that Tailwind
  // finds it.
  const desktopFit = showAdminLink
    ? {
        padding: 'px-2',
        icon: 'min-[87.5rem]:mr-2',
        label: 'max-[87.5rem]:sr-only',
      }
    : { padding: 'px-2 min-[87.5rem]:px-3', icon: 'xl:mr-2', label: 'max-xl:sr-only' };
  const parts = (href: string) => {
    if (isMobile) return { icon: 'mr-3', label: 'text-base' };
    return KEEPS_NAME.has(href) ? { icon: 'mr-2', label: undefined } : desktopFit;
  };
  const baseClass = isMobile
    ? 'flex items-center w-full px-4 py-3 text-sm font-medium text-white hover:bg-white/10 rounded-md transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-cornhole-navy'
    : `inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=open]:bg-accent data-[state=open]:text-muted-foreground hover:bg-accent hover:text-muted-foreground h-9 ${desktopFit.padding}`;

  // Memoize handler to prevent recreating on each render
  const handleLinkClick = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
      // Inside the console, Admin has nowhere to go: `/admin` reopens the
      // section already on screen, and the redirect unmounts it on the way,
      // taking any unsaved work with it. See `isAdminConsolePath`.
      if (href === '/admin' && isAdminConsolePath(pathname)) {
        event.preventDefault();
        return;
      }
      // Every other link really does leave. The console shares this header with
      // the public pages, so these were the quickest way to lose unsaved work
      // without being asked. Returning early keeps the phone menu open too.
      if (!confirmLeavingClick(event)) return;
      onLinkClick?.();
    },
    [onLinkClick, pathname]
  );

  // Memoize navItems to prevent recreating on each render
  const navItems = useMemo(() => {
    const items = [
      { href: '/', label: 'Home', icon: Home },
      { href: '/teams', label: 'Teams', icon: Users },
      { href: '/schedule', label: 'Schedule', icon: Calendar },
      { href: '/stats', label: 'Standings', icon: BarChart3 },
      { href: '/playoffs', label: 'Playoffs', icon: Trophy },
      { href: '/history', label: 'History', icon: Clock },

      { href: '/message-board', label: 'Messages', icon: MessageSquare },
      { href: '/help', label: 'Help', icon: HelpCircle },
      { href: '/contact', label: 'Contact', icon: Mail },
    ];

    // X-03: the Admin Panel used to be reachable from the user menu and nowhere
    // else. This list is rendered both across the header and inside the phone
    // hamburger, so one entry here puts it in the primary navigation on both.
    if (showAdminLink) {
      items.push({ href: '/admin', label: 'Admin', icon: Shield });
    }

    return items;
  }, [showAdminLink]);

  return (
    <>
      {navItems.map((item) => (
        <NavLink
          key={item.label}
          to={item.href}
          onClick={(event) => handleLinkClick(event, item.href)}
          onMouseEnter={() => prefetchRoute(item.href)}
          onFocus={() => prefetchRoute(item.href)}
          onTouchStart={() => prefetchRoute(item.href)}
          // The icon-only desktop pills have no visible name, so give a mouse
          // user one on hover.
          title={isMobile ? undefined : item.label}
          className={({ isActive }) => cn(baseClass, isActive ? activeClass : undefined)}
        >
          {({ isActive }) => (
            <>
              <item.icon
                size={ICON_SIZES.md}
                strokeWidth={isActive ? ICON_STROKE.bold : ICON_STROKE.normal}
                className={parts(item.href).icon}
              />
              <span className={parts(item.href).label}>{item.label}</span>
            </>
          )}
        </NavLink>
      ))}
    </>
  );
});

NavLinks.displayName = 'NavLinks';

export default NavLinks;
