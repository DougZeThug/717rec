import React, { ReactNode } from 'react';

import { useIsMobile } from '@/hooks/useMobile';
import { useThemeConsistency } from '@/hooks/useThemeConsistency';
import { cn } from '@/lib/utils';
import { animations, gradients } from '@/styles/design-system';
import { assertNever } from '@/utils/assertNever';

interface PageLayoutProps {
  children: ReactNode;
  withBackground?: boolean;
  className?: string;
  /** Kept so existing callers still compile. It changed nothing for a long time. */
  compact?: boolean;
  gradientVariant?: 'default' | 'blueOrange';
  /** Paint the page with the quiet paper texture (src/styles/paper.css). */
  paper?: boolean;
}

/**
 * Standardized page layout component used across all main application pages
 */
const PageLayout: React.FC<PageLayoutProps> = ({
  children,
  withBackground = true,
  className = '',
  gradientVariant = 'blueOrange',
  paper = false,
}) => {
  const { isDark } = useThemeConsistency();
  const isMobile = useIsMobile();
  const showPaper = paper && withBackground;

  const getGradientClass = () => {
    if (!withBackground) return '';
    if (showPaper) return 'paper-ground';

    switch (gradientVariant) {
      case 'blueOrange':
        return gradients.section.blueOrangeSubtle;
      case 'default':
        return 'cornhole-bg';
      default:
        // skipcq: TCV-001 -- unreachable: the switch is exhaustive and TS enforces it.
        return assertNever(gradientVariant, 'gradient variant');
    }
  };

  return (
    <div
      className={cn(
        'min-h-screen supports-[height:100dvh]:min-h-dvh transition-colors duration-300 overflow-x-clip',
        getGradientClass(),
        // The footer that follows already clears the phone tab bar, so this does
        // not need to (it used to add 5rem, which stacked with the footer's).
        isMobile ? 'py-3 pb-6' : 'py-5 pb-6',
        'px-1 sm:px-3 md:px-4 lg:px-5',
        animations.fadeIn,
        className
      )}
      style={withBackground && !isDark && !showPaper ? { background: '#f8f8f8' } : {}}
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
