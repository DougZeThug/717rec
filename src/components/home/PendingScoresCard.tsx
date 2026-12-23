import { Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { DeferredForm } from '@/components/shared/DeferredForm';
import { createFormLoader } from '@/components/shared/formLoader';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useSentReportIds } from '@/hooks/scoreReportStatus';
import { type PendingMatch, usePendingScoresMatches } from '@/hooks/usePendingScoresMatches';

import { formatDate, formatTime } from './utils';

// The score form (form library, schema checks, phone drawer) loads when a
// player first opens it, not with the home page. A touch or focus on Report
// starts the download early.
const scoreForm = createFormLoader(() =>
  import('./ScoreSubmissionModal').then((m) => m.ScoreSubmissionModal)
);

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
  /** This page has sent a report for the match. An admin has yet to review it. */
  sent: boolean;
  onReport: (button: HTMLButtonElement) => void;
}

const PendingMatchRow = ({ match, sent, onReport }: PendingMatchRowProps) => (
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
        {sent && (
          <div className="font-semibold whitespace-nowrap text-foreground">Sent for review</div>
        )}
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={(event) => onReport(event.currentTarget)}
        // Every row's button says "Report"; the name says which match. A sent
        // match keeps this same button, renamed.
        aria-label={`${sent ? 'Correct' : 'Report'} score, ${match.team1_name} vs ${match.team2_name}`}
        onPointerDown={scoreForm.preload}
        onFocus={scoreForm.preload}
      >
        {sent ? 'Correct' : 'Report'}
      </Button>
    </div>
  </div>
);

interface PendingScoresCardProps {
  /** Matches Your matches already offers a score action for. Left out here. */
  hiddenMatchIds?: ReadonlySet<string>;
}

/** "2 matches awaiting score reports · 1 sent for review", without an empty half. */
const countLine = (awaiting: number, sent: number) =>
  [
    awaiting > 0 && `${awaiting} match${awaiting === 1 ? '' : 'es'} awaiting score reports`,
    sent > 0 && `${sent} sent for review`,
  ]
    .filter(Boolean)
    .join(' · ');

const PendingScoresCard = ({ hiddenMatchIds }: PendingScoresCardProps) => {
  const { matches: pendingMatches, isLoading } = usePendingScoresMatches();
  const matches = hiddenMatchIds
    ? pendingMatches.filter((match) => !hiddenMatchIds.has(match.id))
    : pendingMatches;
  const sentIds = useSentReportIds();
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);

  // The form has no trigger of its own, so closing it left focus on <body>. Put
  // it back on the row's button, unless the reader has moved to another control.
  useEffect(() => {
    if (selectedMatchId || document.activeElement !== document.body) return;
    openerRef.current?.focus({ preventScroll: true });
    openerRef.current = null;
  }, [selectedMatchId]);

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

  const selectedMatch = matches.find((m) => m.id === selectedMatchId);
  const sentCount = matches.filter((match) => sentIds.has(match.id)).length;

  return (
    <>
      <Card className={cardClasses}>
        <CardHeader>
          <PendingScoresTitle />
          <CardDescription>{countLine(matches.length - sentCount, sentCount)}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {matches.map((match) => (
              <PendingMatchRow
                key={match.id}
                match={match}
                sent={sentIds.has(match.id)}
                onReport={(button) => {
                  openerRef.current = button;
                  setSelectedMatchId(match.id);
                }}
              />
            ))}
          </div>
        </CardContent>
      </Card>

      {selectedMatch && (
        <DeferredForm
          loader={scoreForm}
          name="score form"
          onDismiss={() => setSelectedMatchId(null)}
        >
          {(ScoreSubmissionModal) => (
            <ScoreSubmissionModal
              match={selectedMatch}
              open={Boolean(selectedMatchId)}
              onClose={() => setSelectedMatchId(null)}
            />
          )}
        </DeferredForm>
      )}
    </>
  );
};

export default PendingScoresCard;
