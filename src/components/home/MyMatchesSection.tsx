import { Calendar, ChevronRight, Trophy } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { Card, CardContent } from '@/components/ui/card';

import { MatchWithOpponent, TeamInfo } from './myMatchesTypes';
import { MatchRow } from './MyMatchRow';

interface MyMatchesSectionProps {
  matches: MatchWithOpponent[];
  myTeam: TeamInfo;
  isPreviousMatches: boolean;
}

// Section title row (icon + label).
const SectionHeader = ({
  headerText,
  isPreviousMatches,
}: {
  headerText: string;
  isPreviousMatches: boolean;
}) => {
  const Icon = isPreviousMatches ? Trophy : Calendar;
  return (
    <div className="flex items-center justify-between mb-2">
      <div className="flex items-center gap-2">
        <Icon size={16} strokeWidth={2} className="text-primary" />
        <span className="text-xs font-semibold uppercase tracking-wider text-primary-text">
          {headerText}
        </span>
      </div>
    </div>
  );
};

// "See full schedule" call-to-action link.
const ScheduleCtaLink = () => (
  <div className="mt-3 text-center">
    <Link
      to="/schedule"
      // hit-area-44: a 44px tap area without changing how the link looks.
      className="hit-area-44 text-xs font-medium transition-colors inline-flex min-h-6 items-center gap-1 text-primary-text hover:underline"
    >
      See full schedule
      <ChevronRight className="size-3" />
    </Link>
  </div>
);

const MyMatchesSection: React.FC<MyMatchesSectionProps> = ({
  matches,
  myTeam,
  isPreviousMatches,
}) => {
  if (matches.length === 0) return null;

  // Determine header text based on count and type
  const headerText = isPreviousMatches
    ? matches.length > 1
      ? 'Your Last Matches'
      : 'Your Last Match'
    : matches.length > 1
      ? 'Your Next Matches'
      : 'Your Next Match';

  return (
    <Card className="relative overflow-hidden paper-panel">
      <CardContent className="relative p-4 md:p-6">
        <SectionHeader headerText={headerText} isPreviousMatches={isPreviousMatches} />

        {/* Match rows */}
        <div className="divide-y divide-border/50">
          {matches.map((matchInfo) => (
            <MatchRow
              key={matchInfo.match.id}
              matchInfo={matchInfo}
              myTeam={myTeam}
              isPrevious={isPreviousMatches}
            />
          ))}
        </div>

        <ScheduleCtaLink />
      </CardContent>
    </Card>
  );
};

export default React.memo(MyMatchesSection);
