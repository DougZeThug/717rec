import { Trophy } from 'lucide-react';
import { useTheme } from 'next-themes';
import React from 'react';
import { useLocation, useSearchParams } from 'react-router';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible';
import { ErrorDisplay } from '@/components/ui/error-display';
import { Skeleton } from '@/components/ui/skeleton';
import { useCareerRankings } from '@/hooks/useCareerRankings';
import { useIsMobile } from '@/hooks/useMobile';
import { cn } from '@/lib/utils';
import type { CareerRanking } from '@/types/career';

import { CAREER_CONTENT_CLASSES, careerCardClasses } from './careerCardStyles';
import { CareerRankingsHeader } from './CareerRankingsHeader';
import CareerRankingsTable from './CareerRankingsTable';
import { linkedSortArrival } from './linkedSortArrival';

/** The card shown in place of the whole section when the fetch failed. */
const CareerRankingsError: React.FC<{ onRetry: () => void }> = ({ onRetry }) => (
  <Card className="mb-4">
    <CardHeader>
      <CardTitle as="h2" className="flex items-center gap-2">
        <Trophy className="size-5" />
        Career Statistics
      </CardTitle>
    </CardHeader>
    <CardContent>
      <ErrorDisplay
        variant="inline"
        error="We couldn't load career statistics. Please try again."
        onRetry={onRetry}
      />
    </CardContent>
  </Card>
);

const SKELETON_ROWS = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8'];

/**
 * Grey rows the size of the real first rows (56px cards on a phone, 65px table
 * rows wider), so the card opens at about its real height while the numbers
 * load, instead of as a short spinner that then grows.
 */
const CareerRowsSkeleton: React.FC<{ isMobile: boolean }> = ({ isMobile }) => (
  <div role="status" aria-live="polite">
    <span className="sr-only">Loading career stats...</span>
    <div aria-hidden="true">
      <Skeleton className="mb-2 h-4 w-60 max-w-full" />
      <Skeleton className={cn('mb-2 ml-auto w-36', isMobile ? 'h-[34px]' : 'h-12 w-full')} />
      <div className={cn(isMobile && 'space-y-1.5')}>
        {SKELETON_ROWS.map((key) => (
          <Skeleton
            key={key}
            className={cn('w-full', isMobile ? 'h-14' : 'h-[65px] rounded-none border-b')}
          />
        ))}
      </div>
    </div>
  </div>
);

/** Loading, the table, or the line that says there is nothing yet. */
const CareerRankingsBody: React.FC<{
  isLoading: boolean;
  isMobile: boolean;
  rankings: CareerRanking[] | undefined;
}> = ({ isLoading, isMobile, rankings }) => {
  if (isLoading) return <CareerRowsSkeleton isMobile={isMobile} />;
  if (rankings && rankings.length > 0) {
    return (
      <>
        {/* The team page ranks current teams only, so say who is in this list. */}
        <p className="mb-2 text-xs text-muted-foreground">
          All-time · {rankings.length} {rankings.length === 1 ? 'team' : 'teams'}, past teams
          included
        </p>
        <CareerRankingsTable rankings={rankings} />
      </>
    );
  }
  return (
    <div className="text-center py-12 text-muted-foreground">No career statistics available.</div>
  );
};

/** The collapsible panel: loading, the table, or the empty line. */
const CareerRankingsContent: React.FC<{
  isLoading: boolean;
  isMobile: boolean;
  rankings: CareerRanking[] | undefined;
}> = ({ isLoading, isMobile, rankings }) => (
  <CollapsibleContent>
    <CardContent className={cn('p-2 sm:p-4', CAREER_CONTENT_CLASSES)}>
      <CareerRankingsBody isLoading={isLoading} isMobile={isMobile} rankings={rankings} />
    </CardContent>
  </CollapsibleContent>
);

interface CareerRankingsSectionProps {
  /** Start open (off-season, when there are no current standings to read). */
  defaultOpen?: boolean;
}

const CareerRankingsSection: React.FC<CareerRankingsSectionProps> = ({ defaultOpen = false }) => {
  const isMobile = useIsMobile();
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const [searchParams] = useSearchParams();
  const location = useLocation();
  // A career sort in the address (`?csort=`) is someone's view of this card, so
  // the card opens: a shared link, or Back from a team page.
  const hasLinkedSort = searchParams.has('csort');
  const [isOpen, setIsOpen] = React.useState(defaultOpen || hasLinkedSort);
  // The career read is large (every season's matches) and a closed card shows
  // none of it, so it waits until the card is opened. The table-only read: the
  // table and its CSV show no sweep, clutch or division record.
  const {
    data: careerRankings,
    isLoading,
    error,
    refetch,
  } = useCareerRankings({ includeHidden: true, enabled: isOpen, tableOnly: true });

  // A shared link also goes down to the card, which sits below the season
  // standings. Only the first page of a visit has the key 'default', and only
  // its first showing counts: Back puts the reader where they were by itself.
  const cardRef = React.useRef<HTMLDivElement>(null);
  const goToCard = React.useRef(hasLinkedSort && location.key === 'default');
  const hasRows = Boolean(careerRankings);
  React.useEffect(() => {
    if (!hasRows || !goToCard.current) return;
    goToCard.current = false;
    if (linkedSortArrival.isUsed) return;
    linkedSortArrival.isUsed = true;
    // Not for a reader who already scrolled while the rows loaded.
    if (window.scrollY < 50) cardRef.current?.scrollIntoView({ block: 'start' });
  }, [hasRows]);

  // A failed fetch is not a league with no history. The rankings query stays
  // disabled until the team list arrives, so the failure reported here is often
  // the team list's own — see the fold in useCareerRankings.
  if (error) {
    return <CareerRankingsError onRetry={() => refetch()} />;
  }

  return (
    <Collapsible ref={cardRef} open={isOpen} onOpenChange={setIsOpen} className="mb-4 scroll-mt-20">
      <Card
        className={cn(
          'border-t-2',
          'shadow-lg hover:shadow-xl transition-shadow duration-300',
          careerCardClasses({ isLight })
        )}
      >
        <CareerRankingsHeader isMobile={isMobile} isOpen={isOpen} rankings={careerRankings} />

        <CareerRankingsContent
          isLoading={isLoading}
          isMobile={isMobile}
          rankings={careerRankings}
        />
      </Card>
    </Collapsible>
  );
};

export default CareerRankingsSection;
