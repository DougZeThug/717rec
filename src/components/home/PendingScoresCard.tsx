import { Clock } from 'lucide-react';

import { LiveCheckNotice } from '@/components/live-scoring/LiveCheckNotice';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useLiveProgressCheck } from '@/hooks/live-scoring/useLiveProgress';
import { type PendingMatch, usePendingScoresMatches } from '@/hooks/usePendingScoresMatches';
import { useReportsInReview } from '@/hooks/useReportsInReview';
import { AWAITING_CONFIRMATION, CHECKING_SCORE } from '@/utils/liveScoring/liveProgress';

import { ReportScoreButton } from './ReportScoreButton';
import { formatDate, formatTime } from './utils';

const PendingScoresTitle = () => (
  <CardTitle className="flex items-center gap-2">
    <Clock className="size-5 text-primary" />
    Pending Scores
  </CardTitle>
);

const SkeletonName = () => (
  <div className="min-w-0">
    <div className="w-20 h-4 bg-muted rounded" />
  </div>
);

const PendingScoreSkeletonRow = () => (
  <div className="flex items-center justify-between p-3 rounded-lg border animate-pulse">
    <div className="flex items-center gap-3 flex-1 min-w-0">
      <div className="flex items-center gap-2 min-w-0">
        <div className="size-8 bg-muted rounded" />
        <SkeletonName />
      </div>
      <div className="shrink-0 px-2">
        <div className="w-6 h-3 bg-muted rounded" />
      </div>
      <div className="flex items-center gap-2 min-w-0">
        <SkeletonName />
        <div className="size-8 bg-muted rounded" />
      </div>
    </div>
    <div className="w-20 h-8 bg-muted rounded" />
  </div>
);

const PendingTeamLogo = ({ logo, name }: { logo: string | null; name: string }) => (
  <TeamLogo imageUrl={logo} teamName={name} size="sm" decorative className="shrink-0" />
);

const PendingTeamName = ({ name }: { name: string }) => (
  <div className="min-w-0">
    <p className="font-medium text-sm line-clamp-2 break-words">{name}</p>
  </div>
);

interface PendingMatchRowProps {
  match: PendingMatch;
  /** The reader has sent a report for the match. An admin has yet to review it. */
  sent: boolean;
  /** Live scoring decided the match. Everyone sees this list, so it gives no score. */
  decided: boolean;
  /** Live scoring gave no answer, so the match may be decided: ask for no report. */
  unchecked: boolean;
  /** Live scoring has not answered for this match yet. */
  isChecking: boolean;
}

/** Where the match stands, or null when it plainly waits for a report. */
const stateWords = ({
  sent,
  decided,
  unchecked,
  isChecking,
}: Omit<PendingMatchRowProps, 'match'>): string | null => {
  if (sent) return 'Sent for review';
  if (decided) return AWAITING_CONFIRMATION;
  return isChecking && !unchecked ? CHECKING_SCORE : null;
};

const PendingMatchRow = ({ match, ...state }: PendingMatchRowProps) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-lg border gap-3 transition-colors bg-card hover:bg-accent/50">
    <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
      {/* Team 1. Both team boxes share the row, so a long name on one side cannot
          squeeze the other side down to a letter. From lg up there is room, so
          they keep their natural width. */}
      <div className="flex items-center gap-2 min-w-0 flex-1 lg:flex-initial">
        <PendingTeamLogo logo={match.team1_logo} name={match.team1_name} />
        <PendingTeamName name={match.team1_name} />
      </div>

      {/* VS */}
      <div className="shrink-0 px-1 sm:px-2">
        <span className="text-xs font-medium text-muted-foreground">vs</span>
      </div>

      {/* Team 2 */}
      <div className="flex items-center gap-2 min-w-0 flex-1 lg:flex-initial">
        <PendingTeamName name={match.team2_name} />
        <PendingTeamLogo logo={match.team2_logo} name={match.team2_name} />
      </div>
    </div>

    {/* Match Info & Action */}
    <div className="flex items-center gap-3 shrink-0">
      <div className="text-xs text-right tabular-nums text-muted-foreground">
        <div>{formatDate(match.date)}</div>
        <div>{formatTime(match.date)}</div>
        {stateWords(state) && (
          <div className="font-semibold whitespace-nowrap text-foreground">{stateWords(state)}</div>
        )}
      </div>
      <ReportScoreButton
        match={match}
        sent={state.sent}
        hidden={state.decided || (state.unchecked && !state.sent)}
        label="Report"
        matchName={`${match.team1_name} vs ${match.team2_name}`}
        variant="outline"
        isChecking={state.isChecking}
      />
    </div>
  </div>
);

interface PendingScoresCardProps {
  /** Matches Your matches already offers the score report for. Left out here. */
  hiddenMatchIds?: ReadonlySet<string>;
}

/** "2 matches awaiting score reports · 1 sent for review", without an empty part. */
const countLine = (awaiting: number, sent: number, decided: number) =>
  [
    awaiting > 0 && `${awaiting} match${awaiting === 1 ? '' : 'es'} awaiting score reports`,
    sent > 0 && `${sent} sent for review`,
    decided > 0 && `${decided} awaiting confirmation`,
  ]
    .filter(Boolean)
    .join(' · ');

const PendingScoresCard = ({ hiddenMatchIds }: PendingScoresCardProps) => {
  const { matches: pendingMatches, isLoading } = usePendingScoresMatches();
  const matches = hiddenMatchIds
    ? pendingMatches.filter((match) => !hiddenMatchIds.has(match.id))
    : pendingMatches;
  const sentIds = useReportsInReview();
  const { liveProgress, failedCheck, checkedIds, isKnown } = useLiveProgressCheck(
    matches.map((match) => match.id)
  );
  // A report this reader sent keeps its own words and its correction button.
  const isDecided = (match: PendingMatch) =>
    !sentIds.has(match.id) && Boolean(liveProgress.get(match.id)?.isDecided);

  const cardClasses = 'w-full paper-panel';

  if (isLoading) {
    return (
      <Card className={cardClasses}>
        <CardHeader>
          <PendingScoresTitle />
          <CardDescription>Matches awaiting score reports</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {['pending-skel-1', 'pending-skel-2', 'pending-skel-3'].map((sk) => (
              <PendingScoreSkeletonRow key={sk} />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (matches.length === 0) {
    return (
      <Card className={cardClasses}>
        <CardHeader>
          <PendingScoresTitle />
        </CardHeader>
        <CardContent className="text-center py-8">
          {/* Paper look: no party emoji, the words carry it. */}
          <p className="text-muted-foreground">All caught up.</p>
          <p className="text-sm mt-1 text-muted-foreground">No pending score reports</p>
        </CardContent>
      </Card>
    );
  }

  const sentCount = matches.filter((match) => sentIds.has(match.id)).length;
  const decidedCount = matches.filter(isDecided).length;

  return (
    <Card className={cardClasses}>
      <CardHeader>
        <PendingScoresTitle />
        {!failedCheck && (
          <CardDescription>
            {isKnown
              ? countLine(matches.length - sentCount - decidedCount, sentCount, decidedCount)
              : CHECKING_SCORE}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {failedCheck && (
            <LiveCheckNotice check={failedCheck}>
              A match here may already have its score.
            </LiveCheckNotice>
          )}
          {matches.map((match) => (
            <PendingMatchRow
              key={match.id}
              match={match}
              sent={sentIds.has(match.id)}
              decided={isDecided(match)}
              unchecked={failedCheck !== null}
              isChecking={!checkedIds.has(match.id)}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

export default PendingScoresCard;
