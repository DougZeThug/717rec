import React from 'react';

import { useCareerSortParam } from '@/hooks/stats/useStandingsSortParam';
import { useFitsWidth } from '@/hooks/useFitsWidth';
import { useIsMobile } from '@/hooks/useMobile';
import { CareerRanking } from '@/types/career';
import { placeRows } from '@/utils/career/careerReview';

import CareerRankingsDesktopView from './CareerRankingsDesktopView';
import CareerRankingsMobileView from './CareerRankingsMobileView';
import { CAREER_TABLE_MIN_WIDTH } from './types';

interface CareerRankingsTableProps {
  rankings: CareerRanking[];
}

const CareerRankingsTable: React.FC<CareerRankingsTableProps> = ({ rankings }) => {
  const isMobile = useIsMobile();
  // The table needs CAREER_TABLE_MIN_WIDTH. A tablet (768-1000px window) has
  // less room than that inside the page, and the columns then overlapped. So
  // the choice is made from the room this card really has, not the window.
  const { ref, fits } = useFitsWidth<HTMLDivElement>(CAREER_TABLE_MIN_WIDTH);
  // In the address (`?csort=`), so Back from a team page keeps the sort.
  const [sortOptions, setSortOptions] = useCareerSortParam();

  const handleSortChange = (field: string) => {
    setSortOptions((prev) => ({
      field,
      direction: prev.field === field && prev.direction === 'desc' ? 'asc' : 'desc',
    }));
  };

  // Sort rankings based on current sort options. A team whose figure is under review comes last.
  const rows = React.useMemo(
    () => placeRows(rankings, sortOptions.field, sortOptions.direction),
    [rankings, sortOptions]
  );

  // One wrapper for both views, so the measure and the sort survive a switch.
  return (
    <div ref={ref}>
      {rankings.some((ranking) => ranking.inReview) && (
        <p className="mb-2 text-xs text-muted-foreground">
          A result changed after its season closed. A figure that it leaves open is under review. A
          team has no number while its place is not certain.
        </p>
      )}
      {isMobile || !fits ? (
        <CareerRankingsMobileView
          rows={rows}
          sortOptions={sortOptions}
          onSortChange={handleSortChange}
          // A window too narrow for the table but wider than a phone: the
          // cards also carry every column the table had, and sort by each.
          wide={!isMobile}
        />
      ) : (
        <CareerRankingsDesktopView
          rows={rows}
          sortOptions={sortOptions}
          onSortChange={handleSortChange}
        />
      )}
    </div>
  );
};

export default CareerRankingsTable;
