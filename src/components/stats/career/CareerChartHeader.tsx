import { ChevronDown } from 'lucide-react';
import { useTheme } from 'next-themes';
import React from 'react';

import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { useIsMobile } from '@/hooks/useMobile';
import { cn } from '@/lib/utils';

import {
  CAREER_HEADER_CLASSES,
  careerCardClasses,
  careerHeaderPadding,
  careerTitleClasses,
} from './careerCardStyles';

/** The clickable card header: title and the open/close arrow. */
export const CareerChartHeader: React.FC<{
  isMobile: boolean;
  isOpen: boolean;
}> = ({ isMobile, isOpen }) => (
  <CardHeader
    className={cn(
      careerHeaderPadding(isMobile),
      CAREER_HEADER_CLASSES,
      'rounded-t-lg cursor-pointer hover:bg-muted/50 transition-colors'
    )}
  >
    <div className="flex items-center justify-between">
      <div className="text-left">
        <CardTitle
          as="div"
          className={cn(careerTitleClasses(isMobile))}
          style={{ letterSpacing: '0.5px' }}
        >
          Career Power Score Trends
        </CardTitle>
      </div>
      <ChevronDown className={cn('size-5 transition-transform', isOpen && 'rotate-180')} />
    </div>
  </CardHeader>
);

/**
 * The trends card as it first appears: closed, header only.
 *
 * The card always starts closed, so this is the exact size it will have. It
 * stands in while the chart code and the season data load. A tall grey box
 * here used to shrink to this header once the data came, which pulled Career
 * Statistics up the page on every cold load (most of the page's layout shift).
 */
export const CareerChartPlaceholder: React.FC = () => {
  const isMobile = useIsMobile();
  const { resolvedTheme } = useTheme();
  return (
    <div className="mb-4" aria-busy="true">
      <Card
        className={cn(
          'border-t-2 shadow-lg',
          careerCardClasses({ isLight: resolvedTheme === 'light' })
        )}
      >
        {/* Same h2 > block wrapper as the real card, so the heights match. */}
        <h2>
          <div className="block w-full">
            <CareerChartHeader isMobile={isMobile} isOpen={false} />
          </div>
        </h2>
      </Card>
    </div>
  );
};
