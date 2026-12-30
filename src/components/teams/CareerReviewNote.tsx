import React from 'react';

import { useTeamSeasonBreakdown } from '@/hooks/teams/seasonBreakdown';

/**
 * Over the career figures when a result was corrected after its season closed: they are
 * counted again from the results, and the ones that the results do not give are under review
 * (src/utils/career/careerCheck.ts). The seasons are the ones that the season table and the
 * Power Score chart hold back (the same read). Else nothing.
 */
const CareerReviewNote: React.FC<{ teamId: string }> = ({ teamId }) => {
  const { advancedStats } = useTeamSeasonBreakdown(teamId);
  const names = advancedStats?.seasons
    .filter((season) => season.correction)
    .map((season) => season.seasonName);
  if (!names?.length) return null;
  return (
    <p className="mb-3 text-xs text-muted-foreground">
      A result changed after the season closed: {names.join(', ')}. These career figures count the
      new result. The ones that it leaves open are under review.
    </p>
  );
};

export default CareerReviewNote;
