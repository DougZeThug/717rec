import { LucideProps } from 'lucide-react';
import React, { cloneElement, isValidElement, ReactElement, useCallback, useMemo } from 'react';
import { Link, useLocation } from 'react-router';

import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';
import { ICON_STROKE } from '@/styles/icon-system';
import { pathIsWithin } from '@/utils/pathIsWithin';
import { prefetchRoute } from '@/utils/routePrefetch';

export interface NavItemProps {
  to: string;
  label: string;
  icon?: React.ReactNode;
  isActive?: boolean;
  className?: string;
  /** Takes the event so a caller can cancel the navigation, not only react to it. */
  onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void;
}

export const NavItem: React.FC<NavItemProps> = React.memo(
  ({ to, label, icon, isActive: isActiveProp, className, onClick }) => {
    const location = useLocation();
    const { isWinterTheme } = useSeasonalThemeBase();
    const isActive =
      isActiveProp !== undefined ? isActiveProp : pathIsWithin(location.pathname, to);

    const handlePrefetch = useCallback(() => {
      prefetchRoute(to);
    }, [to]);

    const styledIcon = useMemo(() => {
      if (!isValidElement(icon)) return icon;
      return cloneElement(icon as ReactElement<LucideProps>, {
        strokeWidth: isActive ? ICON_STROKE.bold : ICON_STROKE.light,
      });
    }, [icon, isActive]);

    return (
      <Link
        to={to}
        onClick={onClick}
        onMouseEnter={handlePrefetch}
        onFocus={handlePrefetch}
        onTouchStart={handlePrefetch}
        className={cn(
          'flex items-center justify-center transition-colors duration-300 touch-manipulation',
          'relative text-center',
          'min-h-[44px] min-w-[44px] px-3 py-2',
          !isWinterTheme &&
            (isActive
              ? 'text-primary-text dark:text-white'
              : 'text-muted-foreground hover:text-foreground'),
          isWinterTheme &&
            (isActive ? 'nav-item-winter-active' : 'text-slate-400 hover:text-cyan-200'),
          className
        )}
        aria-current={isActive ? 'page' : undefined}
      >
        {/* Ice-glass pill behind active item (winter only) */}
        {isWinterTheme && isActive && (
          <div className="absolute inset-1 rounded-lg nav-pill-winter" />
        )}

        <div className="flex flex-col items-center relative z-10">
          {styledIcon && (
            <div
              className={cn(
                'mb-1 transition-transform duration-200 ease-out will-change-transform',
                isActive && 'scale-110',
                !isWinterTheme && isActive && 'text-primary-text',
                isWinterTheme &&
                  isActive &&
                  'text-cyan-300 drop-shadow-[0_0_6px_rgba(103,232,249,0.5)]'
              )}
            >
              {styledIcon}
            </div>
          )}
          {label && (
            <span
              className={cn(
                'text-xs transition-colors',
                isActive ? 'font-semibold' : 'font-normal',
                isWinterTheme && isActive && 'text-cyan-200'
              )}
            >
              {label}
            </span>
          )}
        </div>

        {/* Active indicator bar — CSS-only transition instead of framer-motion */}
        <span
          data-nav-indicator
          className={cn(
            'absolute bottom-0 left-0 right-0 mx-auto h-[3px] rounded-full w-2/3',
            'transition-transform duration-200 ease-out origin-center will-change-transform',
            isActive ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0',
            !isWinterTheme && 'bg-primary',
            isWinterTheme && 'nav-indicator-winter'
          )}
        />
      </Link>
    );
  }
);

NavItem.displayName = 'NavItem';
