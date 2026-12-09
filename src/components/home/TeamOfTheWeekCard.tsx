import { ChevronRight, Star, TrendingUp } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import PaperSection from '@/components/home/PaperSection';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { PaperStamp } from '@/components/ui/PaperStamp';
import { SeasonalIcon } from '@/components/ui/seasonal-icon';
import { useSeasonalTheme } from '@/hooks/useSeasonalTheme';
import { SnowflakeSparkle } from '@/icons';
import { cn } from '@/lib/utils';
import { typeScale } from '@/styles/design-system';
import { WeeklyPowerScoreTrend } from '@/types/powerScoreSnapshot';
import { formatPowerScore } from '@/utils/colors/powerScoreColors';
import { toTeamSlug } from '@/utils/teamSlug';

interface TeamOfTheWeekCardProps {
  trend: WeeklyPowerScoreTrend;
  weekNumber: number;
}

interface TeamOfTheWeekLinkProps {
  trend: WeeklyPowerScoreTrend;
  shouldApplyWinter: boolean;
}

// Team logo with hover glow
const TeamOfTheWeekLogo: React.FC<TeamOfTheWeekLinkProps> = ({ trend, shouldApplyWinter }) => (
  <div className="relative shrink-0">
    <div
      className={cn(
        'absolute inset-0 rounded-xl blur-xl scale-150 opacity-0 group-hover:opacity-100 transition-opacity duration-300',
        shouldApplyWinter ? 'bg-cyan-400/20' : 'bg-amber-500/20'
      )}
    />
    <TeamLogo
      imageUrl={trend.logoUrl}
      teamName={trend.teamName}
      size="md"
      className={cn(
        'relative z-10 transition-all duration-300 size-16! min-w-16! min-h-16! [&_img]:size-16! [&_img]:min-w-16! [&_img]:min-h-16!',
        shouldApplyWinter
          ? 'ring-2 ring-cyan-400/30 group-hover:ring-cyan-400/50'
          : 'ring-2 ring-amber-500/20 group-hover:ring-amber-500/40'
      )}
    />
  </div>
);

// Team name and division
const TeamOfTheWeekInfo: React.FC<TeamOfTheWeekLinkProps> = ({ trend, shouldApplyWinter }) => (
  <div className="flex-1 min-w-0">
    <h3
      className={cn(
        typeScale.h2,
        'transition-colors line-clamp-2 break-words',
        shouldApplyWinter
          ? 'text-cyan-50 group-hover:text-cyan-300'
          : 'text-foreground group-hover:text-amber-600 dark:group-hover:text-amber-400'
      )}
    >
      {trend.teamName}
    </h3>
    <Badge variant={shouldApplyWinter ? 'winterAccent' : 'secondary'} className={typeScale.caption}>
      {trend.division}
    </Badge>
  </div>
);

// Power Score change, previous and current score, percent change
const TeamOfTheWeekDelta: React.FC<TeamOfTheWeekLinkProps> = ({ trend, shouldApplyWinter }) => (
  <div className="flex flex-col items-end gap-1">
    <div className="flex items-center gap-1.5">
      <TrendingUp className="size-4 text-emerald-500" />
      <span
        className={cn(
          'text-lg md:text-xl font-bold tabular-nums',
          // Winter puts this on a dark-gold card, where emerald is too dim.
          shouldApplyWinter ? 'text-cyan-100' : 'text-emerald-700 dark:text-emerald-400'
        )}
      >
        +{trend.delta.toFixed(1)}
      </span>
    </div>
    <span
      className={cn(typeScale.caption, 'tabular-nums', shouldApplyWinter && 'text-cyan-200/70')}
    >
      {formatPowerScore(trend.previousScore)} → {formatPowerScore(trend.currentScore)}
    </span>
    <span className="text-xs tabular-nums text-emerald-700 dark:text-emerald-400">
      +{trend.percentChange.toFixed(1)}%
    </span>
  </div>
);

// Linked team logo, name and Power Score change
const TeamOfTheWeekLink: React.FC<TeamOfTheWeekLinkProps> = ({ trend, shouldApplyWinter }) => (
  <Link to={`/teams/${toTeamSlug(trend.teamName)}`} className="group block">
    <div className="flex items-center gap-4 md:gap-6">
      {/* Team Logo with glow */}
      <TeamOfTheWeekLogo trend={trend} shouldApplyWinter={shouldApplyWinter} />

      {/* Team Info */}
      <TeamOfTheWeekInfo trend={trend} shouldApplyWinter={shouldApplyWinter} />

      {/* Power Score Delta */}
      <TeamOfTheWeekDelta trend={trend} shouldApplyWinter={shouldApplyWinter} />

      {/* Arrow */}
      <ChevronRight
        className={cn(
          'size-5 group-hover:translate-x-1 transition-all duration-200 hidden md:block',
          shouldApplyWinter
            ? 'text-cyan-400/50 group-hover:text-cyan-400'
            : 'text-muted-foreground/50 group-hover:text-amber-500'
        )}
      />
    </div>
  </Link>
);

// Card header: star icon, label and week badge
const TeamOfTheWeekHeader: React.FC<{ shouldApplyWinter: boolean; weekNumber: number }> = ({
  shouldApplyWinter,
  weekNumber,
}) => (
  <div className="flex items-center justify-between mb-4">
    <div className="flex items-center gap-2">
      <SeasonalIcon
        defaultIcon={Star}
        winterIcon={SnowflakeSparkle}
        size={16}
        className={
          shouldApplyWinter ? 'text-cyan-400 animate-pulse' : 'text-amber-500 fill-amber-500'
        }
      />
      <span
        className={cn(
          'text-xs font-semibold uppercase tracking-wider',
          shouldApplyWinter ? 'text-cyan-300' : 'text-amber-700 dark:text-amber-400'
        )}
      >
        Team of the Week
      </span>
    </div>
    <Badge
      variant={shouldApplyWinter ? 'winter' : 'outline'}
      className={cn('text-xs', !shouldApplyWinter && 'border-muted-foreground/30')}
    >
      {shouldApplyWinter && <SnowflakeSparkle size={12} className="mr-1" />}
      Week {weekNumber}
    </Badge>
  </div>
);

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
// ink text, the logo big in its own square. Winter keeps the card below.
const PaperTeamOfTheWeekCard: React.FC<TeamOfTheWeekCardProps> = ({ trend, weekNumber }) => (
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

const TeamOfTheWeekCard: React.FC<TeamOfTheWeekCardProps> = ({ trend, weekNumber }) => {
  const { shouldApplyWinter } = useSeasonalTheme();
  if (!shouldApplyWinter) return <PaperTeamOfTheWeekCard trend={trend} weekNumber={weekNumber} />;

  return (
    <Card
      className="team-of-week-card winter-card-full relative overflow-hidden"
      style={{ minHeight: '140px' }}
    >
      {/* Subtle glow effect */}
      <div className="absolute inset-0 opacity-50 bg-gradient-to-r from-cyan-500/5 via-transparent to-amber-500/5" />

      <CardContent className="relative p-4 md:p-6">
        {/* Header */}
        <TeamOfTheWeekHeader shouldApplyWinter={shouldApplyWinter} weekNumber={weekNumber} />

        <TeamOfTheWeekLink trend={trend} shouldApplyWinter={shouldApplyWinter} />
      </CardContent>
    </Card>
  );
};

export default TeamOfTheWeekCard;
