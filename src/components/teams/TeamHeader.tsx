import TeamBadgeCollection from '@/components/badges/TeamBadgeCollection';
import LastMatchHighlight from '@/components/teams/LastMatchHighlight';
import { Badge } from '@/components/ui/badge';
import { TeamLogo } from '@/components/ui/team/TeamLogo';
import { cn } from '@/lib/utils';
import { blueAmberHeading } from '@/styles/design-system/blueAmber';
import { Match, Team } from '@/types';
import { countText, UNDER_REVIEW } from '@/utils/career/careerReview';
import { isHiddenDivisionName } from '@/utils/divisions/realDivisionOverrides';

import { useDeniedSeasons, useShownSeals } from './seasonCard/deniedSeason';

interface TeamHeaderProps {
  team: Team;
  winPercentage?: string;
  pastMatches?: Match[];
}

/**
 * "8 titles": the count of the title seals, so nobody has to count them. A season whose
 * final was corrected can hold one more: "7 or 8 titles", as the career figures say.
 */
const TitleCount = ({ teamId }: { teamId: string }) => {
  const badges = useShownSeals(teamId) ?? [];
  const open = useDeniedSeasons().size;
  const titles = badges.filter((badge) => badge.badge_type.endsWith('_champion')).length;
  const range = { low: titles, high: titles + open };
  const text = countText(
    open > 0 ? { inReview: { championships: range } } : null,
    'championships',
    titles
  );
  if (range.high < 2 || text === UNDER_REVIEW) return null;
  return <p className="paper-mono mt-1 text-sm font-semibold md:mt-2">{text} titles</p>;
};

const EMPTY_PAST_MATCHES: Match[] = [];

const TeamHeader = ({
  team,
  winPercentage: _winPercentage,
  pastMatches = EMPTY_PAST_MATCHES,
}: TeamHeaderProps) => {
  return (
    // The @5xl classes: on a wide team page (TeamDetails' @container) the
    // logo sits beside the name, and the header reads from the left.
    <div className="flex flex-col items-center mb-0 md:mb-4 @5xl:mb-0 @5xl:flex-row @5xl:gap-6">
      <div className="mb-0.5 md:mb-4 @5xl:mb-0 @5xl:shrink-0">
        <TeamLogo
          imageUrl={team?.imageUrl || team?.logoUrl}
          teamName={team?.name}
          size="lg"
          className="size-28 md:size-52 @5xl:size-40"
        />
      </div>
      <div className="paper-page-title paper-fit text-center @5xl:min-w-0 @5xl:flex-1 @5xl:text-left">
        {/* overflow-wrap: anywhere, so a long unbroken name wraps on a phone
            instead of running off the screen (and widening the seal row). */}
        <h1
          className={cn(
            'font-bebas uppercase tracking-wide text-2xl sm:text-3xl md:text-4xl font-normal mb-0.5 md:mb-2 [overflow-wrap:anywhere]',
            blueAmberHeading()
          )}
        >
          {team.name}
        </h1>

        <div className="flex flex-wrap justify-center items-center gap-2 mb-1 md:mb-3 @5xl:justify-start">
          {/* No tag for a team that left: "Hidden" is a word for admins. Its last
              season is named beside it. */}
          {team.divisionName && !isHiddenDivisionName(team.divisionName) && (
            <Badge
              variant="outline"
              className="paper-tag font-inter uppercase font-medium tracking-widest text-xs py-0.5 px-2 md:py-1 md:px-3"
            >
              {team.divisionName}
            </Badge>
          )}
        </div>

        {pastMatches.length > 0 && (
          <div className="mb-1 md:mb-3">
            <LastMatchHighlight teamId={team.id} pastMatches={pastMatches} />
          </div>
        )}

        {/* Team Badges - Trophy Case */}
        <div className="flex justify-center @5xl:justify-start">
          <TeamBadgeCollection
            teamId={team.id}
            prefetchedBadges={useShownSeals(team.id)}
            size="md"
            // 0 = no limit: the trophy case shows every title the team won.
            maxDisplay={0}
            orientation="horizontal"
            // 44px hit areas on desktop too. md:gap-3 puts 32px seals 44px
            // apart, so neighbouring areas touch but do not overlap. A long
            // trophy case wraps on phones, so its rows stay centred.
            className="justify-center gap-1.5 md:gap-3 @5xl:justify-start"
            badgeClassName="hit-area-44"
            // Wrapped lines split evenly (eight seals: 4 + 4, not 6 + 2).
            balanceRows
          />
        </div>
        <TitleCount teamId={team.id} />
      </div>
    </div>
  );
};

export default TeamHeader;
