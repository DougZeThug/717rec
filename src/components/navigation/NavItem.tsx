import { LucideProps } from 'lucide-react';
import React, { cloneElement, isValidElement, ReactElement, useCallback, useMemo } from 'react';
import { Link, useLocation } from 'react-router';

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
          'flex items-center justify-center transition-all duration-300 touch-manipulation',
          'relative text-center',
          'min-h-[44px] min-w-[44px] px-3 py-2',
          isActive
            ? 'text-primary-text dark:text-white'
            : 'text-muted-foreground hover:text-foreground',
          className
        )}
        aria-current={isActive ? 'page' : undefined}
      >
        <div className="flex flex-col items-center relative z-10">
          {styledIcon && (
            <div
              className={cn(
                'mb-1 transition-transform duration-200 ease-out will-change-transform',
                isActive && 'scale-110 text-primary-text'
              )}
            >
              {styledIcon}
            </div>
          )}
          {label && (
            <span
              className={cn('text-xs transition-all', isActive ? 'font-semibold' : 'font-normal')}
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
            'bg-primary'
          )}
        />
      </Link>
    );
  }
);

NavItem.displayName = 'NavItem';
