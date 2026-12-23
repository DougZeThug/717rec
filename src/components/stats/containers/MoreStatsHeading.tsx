import type { Ref } from 'react';

import type { Ranking } from '@/types';

import { InsightsLink } from '../InsightsLink';
import LeagueLeaderboardCarousel from '../LeagueLeaderboardCarousel';

/**
 * The start of the extra stats on a phone: the Insights link and the top three,
 * which used to sit above the standings rows. The chart and career cards follow.
 */
const MoreStatsHeading = ({
  rankings,
  headingRef,
}: {
  /** Empty before the first game: there is no top three yet. */
  rankings: Ranking[];
  headingRef: Ref<HTMLHeadingElement>;
}) => (
  <>
    <div className="mb-3 mt-6 flex items-center justify-between gap-2">
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="paper-title scroll-mt-24 text-2xl focus:outline-hidden"
      >
        More stats
      </h2>
      <InsightsLink />
    </div>
    <LeagueLeaderboardCarousel rankings={rankings} />
  </>
);

export default MoreStatsHeading;
