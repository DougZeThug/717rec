import { Calendar, ChevronRight, Clock } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { matchDateParts } from '@/components/home/matchRowStyles';
import { LiveCheckNotice } from '@/components/live-scoring/LiveCheckNotice';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { Card, CardContent } from '@/components/ui/card';
import { SpokenDate } from '@/components/ui/spoken-date';
import type { LiveCheck } from '@/hooks/live-scoring/useLiveProgress';
import { getMatchDateKey } from '@/hooks/useMyNextMatch';
import { Match } from '@/types';

interface NextMatchStripProps {
  /** The team's next match that is still to be played. */
  match: Match;
  /** The team whose page this is, so the opponent is the other side. */
  teamId: string;
  /** The live scores gave no answer, so this match may already be over. */
  failedCheck?: LiveCheck | null;
}

type Opponent = Match['team1Details'];

const MatchWhen: React.FC<{ formattedDate: React.ReactNode; formattedTime?: string | null }> = ({
  formattedDate,
  formattedTime,
}) => (
  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
    <span className="inline-flex items-center gap-1">
      <Calendar className="size-3.5" aria-hidden="true" />
      {formattedDate}
    </span>
    {formattedTime && (
      <span className="inline-flex items-center gap-1">
        <Clock className="size-3.5" aria-hidden="true" />
        {formattedTime}
      </span>
    )}
  </p>
);

const OpponentLine: React.FC<{ opponent: Opponent; opponentName: string }> = ({
  opponent,
  opponentName,
}) => (
  <div className="flex items-center gap-2 min-w-0">
    {/* "vs {name}" beside it names the team: the logo is not named too. */}
    <TeamLogo
      imageUrl={opponent?.image_url || opponent?.logo_url}
      teamName={opponentName}
      size="sm"
      decorative
    />
    <p className="truncate font-semibold">vs {opponentName}</p>
  </div>
);

interface NextMatchLinkProps {
  href: string;
  opponent: Opponent;
  opponentName: string;
  formattedDate: React.ReactNode;
  formattedTime?: string | null;
  isConfirmed: boolean;
}

const NextMatchLink: React.FC<NextMatchLinkProps> = ({
  href,
  opponent,
  opponentName,
  formattedDate,
  formattedTime,
  isConfirmed,
}) => (
  <Link
    to={href}
    className="group flex min-h-11 items-center justify-between gap-3 p-4 rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
  >
    <div className="min-w-0 space-y-1">
      <p className="paper-kicker text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {isConfirmed ? 'Next match' : 'Next match · not confirmed'}
      </p>
      <OpponentLine opponent={opponent} opponentName={opponentName} />
      <MatchWhen formattedDate={formattedDate} formattedTime={formattedTime} />
    </div>
    <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary">
      <span className="hidden sm:inline">See on Schedule</span>
      <ChevronRight
        className="size-5 transition-transform group-hover:translate-x-1"
        aria-hidden="true"
      />
      <span className="sr-only sm:hidden">See on Schedule</span>
    </span>
  </Link>
);

/**
 * "Next match" on a team page.
 *
 * The page used to show only past matches, so a visitor who was not signed in
 * had no way to see when a team plays next without finding the Schedule page
 * and searching. The data was already fetched for the page and thrown away.
 *
 * Day and time are league time (America/New_York), so every viewer sees the
 * night and the start time the league plays, wherever their device is.
 */
const NextMatchStrip: React.FC<NextMatchStripProps> = ({ match, teamId, failedCheck = null }) => {
  const isTeam1 = match.team1Id === teamId;
  const opponent = isTeam1 ? match.team2Details : match.team1Details;
  const opponentName = opponent?.name || 'To be decided';
  const { formattedDate: printedDate, spokenDate, formattedTime } = matchDateParts(match.date);
  const formattedDate = <SpokenDate printed={printedDate} spoken={spokenDate} />;

  // The night and the card itself, as the home "My matches" rows do.
  const dayKey = getMatchDateKey(match);
  const scheduleHref = dayKey ? `/schedule?date=${dayKey}#match-${match.id}` : '/schedule';

  return (
    <section aria-label="Next match">
      <Card className="paper-panel">
        <CardContent className="p-0">
          <NextMatchLink
            href={scheduleHref}
            opponent={opponent}
            opponentName={opponentName}
            formattedDate={formattedDate}
            formattedTime={formattedTime}
            isConfirmed={!failedCheck}
          />
          {failedCheck && (
            <LiveCheckNotice check={failedCheck} className="border-t border-border px-4 py-2">
              This match may already be over.
            </LiveCheckNotice>
          )}
        </CardContent>
      </Card>
    </section>
  );
};

export default NextMatchStrip;
