import { Clock } from 'lucide-react';
import { useState } from 'react';

import { DeferredForm } from '@/components/shared/DeferredForm';
import { createFormLoader } from '@/components/shared/formLoader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { type PendingMatch, usePendingScoresMatches } from '@/hooks/usePendingScoresMatches';
import { teamInitials } from '@/utils/teamInitials';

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
  <div className="size-8 shrink-0">
    {logo ? (
      <img src={logo} alt={`${name} logo`} className="size-8 object-cover" />
    ) : (
      <div className="size-8 flex items-center justify-center text-xs font-medium bg-muted text-muted-foreground">
        {teamInitials(name)}
      </div>
    )}
  </div>
);

const PendingTeamName = ({ name }: { name: string }) => (
  <div className="min-w-0">
    <p className="font-medium text-sm line-clamp-2 break-words">{name}</p>
  </div>
);

const PendingMatchRow = ({ match, onReport }: { match: PendingMatch; onReport: () => void }) => (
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
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={onReport}
        // Every row's button says "Report"; the name says which match.
        aria-label={`Report score, ${match.team1_name} vs ${match.team2_name}`}
        onPointerDown={scoreForm.preload}
        onFocus={scoreForm.preload}
      >
        Report
      </Button>
    </div>
  </div>
);

interface PendingScoresCardProps {
  /** Matches Your matches already offers a score action for. Left out here. */
  hiddenMatchIds?: ReadonlySet<string>;
}

const PendingScoresCard = ({ hiddenMatchIds }: PendingScoresCardProps) => {
  const { matches: pendingMatches, isLoading } = usePendingScoresMatches();
  const matches = hiddenMatchIds
    ? pendingMatches.filter((match) => !hiddenMatchIds.has(match.id))
    : pendingMatches;
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);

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

  return (
    <>
      <Card className={cardClasses}>
        <CardHeader>
          <PendingScoresTitle />
          <CardDescription>
            {matches.length} match{matches.length !== 1 ? 'es' : ''} awaiting score reports
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {matches.map((match) => (
              <PendingMatchRow
                key={match.id}
                match={match}
                onReport={() => setSelectedMatchId(match.id)}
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
