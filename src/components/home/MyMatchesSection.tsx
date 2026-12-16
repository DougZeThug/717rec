import { Calendar, ChevronRight, Trophy } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { Card, CardContent } from '@/components/ui/card';
import { SpokenDate } from '@/components/ui/spoken-date';
import { useCanScoreMatch } from '@/hooks/live-scoring/useCanScoreMatch';
import { isMatchCompleted } from '@/utils/matchStatus';

import { matchDateParts } from './matchRowStyles';
import { MatchWithOpponent, TeamInfo } from './myMatchesTypes';
import { MatchRow } from './MyMatchRow';

interface MyMatchesSectionProps {
  matches: MatchWithOpponent[];
  myTeam: TeamInfo;
  isPreviousMatches: boolean;
  /** Unscored matches 16+ hours old that are not in `matches`. */
  overdueMatches?: MatchWithOpponent[];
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

// One past match still waiting for a score, with a link to score it live.
// Shown only to someone who may score it.
const ScoreOwedLine = ({
  matchInfo,
  myTeam,
}: {
  matchInfo: MatchWithOpponent;
  myTeam: TeamInfo;
}) => {
  const { match, opponent } = matchInfo;
  const { canScore } = useCanScoreMatch({
    team1_id: match.team1Id ?? null,
    team2_id: match.team2Id ?? null,
    iscompleted: match.iscompleted,
    status: match.status,
  });
  if (!canScore) return null;

  const { formattedDate, spokenDate } = matchDateParts(match.date);
  return (
    <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
      <span>
        Score owed · <SpokenDate printed={formattedDate} spoken={spokenDate} /> vs {opponent.name}
      </span>
      <Link
        to={`/matches/${match.id}/live`}
        // hit-area-44: a 44px tap area without changing how the link looks.
        className="hit-area-44 inline-flex min-h-6 shrink-0 items-center font-medium text-primary-text hover:underline"
        aria-label={`Score ${myTeam.name} vs ${opponent.name}, ${spokenDate ?? formattedDate}`}
      >
        Score
      </Link>
    </p>
  );
};

const MyMatchesSection: React.FC<MyMatchesSectionProps> = ({
  matches,
  myTeam,
  isPreviousMatches,
  overdueMatches = [],
}) => {
  if (matches.length === 0 && overdueMatches.length === 0) return null;

  // Determine header text based on count and type. A night that already has a
  // final match is neither "next" nor "last".
  const plural = matches.length > 1;
  let headerText = plural ? 'Your Next Matches' : 'Your Next Match';
  if (isPreviousMatches) {
    headerText = plural ? 'Your Last Matches' : 'Your Last Match';
  } else if (matches.some((matchInfo) => isMatchCompleted(matchInfo.match))) {
    headerText = 'Your Matches';
  }

  return (
    <Card className="relative overflow-hidden paper-panel">
      <CardContent className="relative p-4 md:p-6">
        {matches.length > 0 && (
          <>
            <SectionHeader headerText={headerText} isPreviousMatches={isPreviousMatches} />

            {/* Match rows */}
            <div className="divide-y divide-border/50">
              {matches.map((matchInfo) => (
                <MatchRow key={matchInfo.match.id} matchInfo={matchInfo} myTeam={myTeam} />
              ))}
            </div>
          </>
        )}

        {overdueMatches.length > 0 && (
          <div className="mt-3 space-y-1">
            {overdueMatches.map((matchInfo) => (
              <ScoreOwedLine key={matchInfo.match.id} matchInfo={matchInfo} myTeam={myTeam} />
            ))}
          </div>
        )}

        <ScheduleCtaLink />
      </CardContent>
    </Card>
  );
};

export default React.memo(MyMatchesSection);
