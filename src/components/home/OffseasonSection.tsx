import React from 'react';
import { Link } from 'react-router';

import { useLastChampions } from '@/components/history/useLastChampions';
import { LogoSquare, RULE, TeamPageLink } from '@/components/home/paperParts';
import PaperSection from '@/components/home/PaperSection';
import { useSeasonPhase } from '@/hooks/scheduling/useSeasonPhase';
import { cn } from '@/lib/utils';
import {
  championsHeadline,
  type SeasonChampion,
  type SeasonTeamRow,
} from '@/utils/history/champions';

const ChampionCell: React.FC<{
  champion: SeasonChampion<SeasonTeamRow & { hasPage: boolean }>;
}> = ({ champion }) => (
  <li className="min-w-0 flex-1 lg:flex lg:items-center lg:gap-4">
    <LogoSquare team={champion} className="lg:w-32" />
    <div className="min-w-0 pt-2 text-paper-ink dark:text-paper-cream">
      <p className="paper-mono text-[10px] md:text-xs">{champion.division}</p>
      <p className="paper-display mt-1 text-[16px] [overflow-wrap:anywhere] md:text-[28px]">
        <TeamPageLink team={champion} />
      </p>
    </div>
  </li>
);

/** Home between seasons: who won last season, and the way in to the offseason edition. */
const OffseasonChampions: React.FC = () => {
  const { seasonName, champions, underReview, isLoading } = useLastChampions();

  // The height the section will have, so the page below does not jump. The logos
  // are a third of the page wide until lg, so the height follows the screen width.
  if (isLoading) {
    return (
      <div
        aria-hidden="true"
        className="min-h-[380px] sm:min-h-[calc(33vw+195px)] md:min-h-[calc(33vw+267px)] min-[49rem]:max-lg:min-h-[calc(33vw+205px)] lg:min-h-[312px]"
      />
    );
  }
  if (champions.length + underReview.length === 0) return null;

  return (
    <PaperSection title="Between seasons" meta={`${seasonName} champions`}>
      <div className="px-3 pt-2 pb-4">
        <h3 className="paper-display text-balance text-[44px] text-paper-ink md:text-[64px] dark:text-paper-cream">
          {championsHeadline(seasonName, champions)}
        </h3>
        <ul className="mt-5 flex gap-3 md:gap-6">
          {champions.slice(0, 3).map((champion) => (
            <ChampionCell key={champion.teamId} champion={champion} />
          ))}
        </ul>
        {underReview.map(({ teamId, label }) => (
          <p key={teamId} className="mt-3 text-sm">
            {label}
          </p>
        ))}
      </div>
      <Link
        to="/insights"
        aria-label="Rivalries, records and the title race, in the offseason edition"
        className={cn(
          'paper-mono flex min-h-13 items-center justify-between gap-3 border-y px-3 text-sm no-underline',
          'hover:bg-paper-ink/5 dark:hover:bg-paper-cream/10',
          'focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-paper-orange',
          RULE
        )}
      >
        Rivalries, records and the title race
        <span aria-hidden="true">→</span>
      </Link>
    </PaperSection>
  );
};

const OffseasonSection: React.FC = () =>
  useSeasonPhase().phase === 'between' ? <OffseasonChampions /> : null;

export default OffseasonSection;
