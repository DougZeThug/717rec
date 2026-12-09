import { Award, Calendar, Trophy, Users } from 'lucide-react';
import React, { useMemo } from 'react';

import { NavItem } from '@/components/navigation/NavItem';
import { PaperStamp } from '@/components/ui/PaperStamp';
import { useIsMobile } from '@/hooks/useMobile';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';
import { ICON_SIZES } from '@/styles/icon-system';
import { confirmLeavingClick } from '@/utils/unsavedChanges';

const BottomNav = React.memo(() => {
  const isMobile = useIsMobile();
  // Use base theme hook - no homepage dependency needed
  const { isWinterTheme } = useSeasonalThemeBase();

  // Memoize navItems to prevent recreating on each render.
  // Winter keeps the Lucide icons. Every other theme uses the stamped icons
  // of the paper look; the selected tab gets the orange stamp (paper.css).
  const navItems = useMemo(
    () => [
      {
        path: '/stats',
        label: 'Standings',
        icon: isWinterTheme ? (
          <Award size={ICON_SIZES.xl} />
        ) : (
          <PaperStamp icon="standings" rotate={-4} />
        ),
      },
      {
        path: '/schedule',
        label: 'Schedule',
        icon: isWinterTheme ? (
          <Calendar size={ICON_SIZES.xl} />
        ) : (
          <PaperStamp icon="schedule" rotate={3} />
        ),
      },
      {
        path: '/teams',
        label: 'Teams',
        icon: isWinterTheme ? (
          <Users size={ICON_SIZES.xl} />
        ) : (
          <PaperStamp icon="teams" rotate={-2} />
        ),
      },
      {
        path: '/playoffs',
        label: 'Playoffs',
        icon: isWinterTheme ? (
          <Trophy size={ICON_SIZES.xl} />
        ) : (
          <PaperStamp icon="trophy" rotate={5} />
        ),
      },
    ],
    [isWinterTheme]
  );

  if (!isMobile) {
    return null;
  }

  return (
    <nav
      aria-label="Main sections"
      className={cn(
        'fixed bottom-0 left-0 right-0 z-40',
        'pb-[calc(env(safe-area-inset-bottom,0px)+12px)]',
        // Default theme
        !isWinterTheme && [
          'bg-background',
          'border-t border-border',
          'shadow-[0_-1px_3px_rgba(0,0,0,0.05)] dark:shadow-[0_-1px_3px_rgba(0,0,0,0.2)]',
        ],
        // Winter theme - ice glass
        isWinterTheme && 'bottom-nav-winter',
        !isWinterTheme && 'paper-stamp-tabs'
      )}
    >
      <div className="flex justify-around items-center max-w-md mx-auto h-16">
        {navItems.map((item) => (
          <NavItem
            key={item.path}
            to={item.path}
            label={item.label}
            icon={item.icon}
            // This bar is pinned to the bottom of every admin screen on a
            // phone, which is where scores get typed. One stray tap used to
            // take the lot.
            onClick={confirmLeavingClick}
            className={cn(
              'flex-1 px-2 py-1.5 text-sm',
              'flex flex-col items-center justify-center'
            )}
          />
        ))}
      </div>
    </nav>
  );
});

BottomNav.displayName = 'BottomNav';

export default BottomNav;
