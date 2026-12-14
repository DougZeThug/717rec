import { TrendingUp } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import PaperSection from '@/components/home/PaperSection';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { PaperStamp } from '@/components/ui/PaperStamp';
import { cn } from '@/lib/utils';
import { WeeklyPowerScoreTrend } from '@/types/powerScoreSnapshot';
import { formatPowerScore } from '@/utils/colors/powerScoreColors';
import { toTeamSlug } from '@/utils/teamSlug';

interface TeamOfTheWeekCardProps {
  trend: WeeklyPowerScoreTrend;
  weekNumber: number;
}

// Division, Power Score before and after, and the gain, in mono.
const PaperTotwStats: React.FC<{ trend: WeeklyPowerScoreTrend }> = ({ trend }) => (
  <div className="paper-mono flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
    <span>{trend.division}</span>
    <span className="tabular-nums">
      PWR {formatPowerScore(trend.previousScore)} → {formatPowerScore(trend.currentScore)}
    </span>
    <span className="flex items-center gap-1 tabular-nums">
      <TrendingUp className="size-4" aria-hidden="true" />
      <span>+{trend.delta.toFixed(1)}</span>
      <span className="opacity-80">+{trend.percentChange.toFixed(1)}%</span>
    </span>
  </div>
);

// Quiet paper look: a ruled label row over a flat orange print block with
// ink text, the logo big in its own square.
const TeamOfTheWeekCard: React.FC<TeamOfTheWeekCardProps> = ({ trend, weekNumber }) => (
  <PaperSection title="Team of the Week" meta={`Week ${weekNumber}`}>
    <Link
      to={`/teams/${toTeamSlug(trend.teamName)}`}
      className={cn(
        'group paper-ink relative flex bg-paper-orange text-paper-ink no-underline',
        'focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-paper-ink'
      )}
    >
      <div className="size-28 shrink-0 border-r border-paper-ink bg-paper-cream sm:size-36 md:size-48">
        <TeamLogo
          imageUrl={trend.logoUrl}
          teamName={trend.teamName}
          size="fill"
          decorative
          className="bg-transparent"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 p-3 md:p-4">
        {/* A star stamp in the corner of the print block. */}
        <PaperStamp
          icon="star"
          rotate={-5}
          size={18}
          className="absolute top-2.5 right-2.5 bg-paper-ink text-paper-orange md:top-4 md:right-4 md:scale-125"
        />
        <h3 className="paper-display line-clamp-2 break-words pr-9 text-[40px] group-hover:underline md:pr-12 md:text-[64px]">
          {trend.teamName}
        </h3>
        <PaperTotwStats trend={trend} />
      </div>
      <span aria-hidden="true" className="paper-mono hidden self-center px-4 text-sm md:block">
        →
      </span>
    </Link>
  </PaperSection>
);

export default TeamOfTheWeekCard;
