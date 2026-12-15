import React, { ReactNode } from 'react';

import { useIsMobile } from '@/hooks/useMobile';
import { cn } from '@/lib/utils';
import { animations } from '@/styles/design-system';

interface PageLayoutProps {
  children: ReactNode;
  className?: string;
}

/**
 * Standardized page layout component used across all main application pages.
 * Every page sits on the quiet paper ground (src/styles/paper.css).
 */
const PageLayout: React.FC<PageLayoutProps> = ({ children, className = '' }) => {
  const isMobile = useIsMobile();

  return (
    <div
      className={cn(
        'min-h-screen supports-[height:100dvh]:min-h-dvh transition-colors duration-300 overflow-x-clip',
        'paper-ground',
        // The footer that follows already clears the phone tab bar, so this does
        // not need to (it used to add 5rem, which stacked with the footer's).
        isMobile ? 'py-3 pb-6' : 'py-5 pb-6',
        'px-1 sm:px-3 md:px-4 lg:px-5',
        animations.fadeIn,
        className
      )}
    >
      {/*
        Content wrapper. This used to be a second <main id="main-content">, which
        produced two <main> landmarks (the other lives in App.tsx). The single
        <main> now lives in App.tsx and carries the id="main-content" that the
        "Skip to main content" link targets, so this stays a plain <div>.
      */}
      <div className="max-w-full w-full relative z-10">{children}</div>
    </div>
  );
};

export default PageLayout;
