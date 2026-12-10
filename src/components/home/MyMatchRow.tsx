import { Calendar, ChevronRight, Clock, Radio } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { Badge } from '@/components/ui/badge';
import { SpokenDate } from '@/components/ui/spoken-date';
import { useCanScoreMatch } from '@/hooks/live-scoring/useCanScoreMatch';
import { getMatchDateKey } from '@/hooks/useMyNextMatch';
import { cn } from '@/lib/utils';
import { isMatchCompleted } from '@/utils/matchStatus';

import {
  DEFAULT_ROW_STYLES,
  matchDateParts,
  RowStyleFragments,
  scoreColor,
  WINTER_ROW_STYLES,
} from './matchRowStyles';
import { MatchWithOpponent, TeamInfo } from './myMatchesTypes';

interface MatchRowProps {
  matchInfo: MatchWithOpponent;
  myTeam: TeamInfo;
  isPrevious: boolean;
  shouldApplyWinter: boolean;
}

// A team's logo (with optional hover glow) above its name.
const TeamColumn = ({
  team,
  ringClass,
  nameClass,
  glowClass,
}: {
  team: TeamInfo;
  ringClass: string;
  nameClass: string;
  glowClass?: string;
}) => (
  <div className="flex flex-col items-center gap-1 min-w-0">
    <div className="relative">
      {glowClass && (
        <div
          className={cn(
            'absolute inset-0 rounded-full blur-xl scale-150 opacity-0 group-hover:opacity-100 transition-opacity duration-300',
            glowClass
          )}
        />
      )}
      <TeamLogo
        imageUrl={team.logoUrl}
        teamName={team.name}
        size="md"
        rounded
        className={cn(
          'relative z-10 transition-all duration-300 w-12! h-12! min-w-12! min-h-12!',
          ringClass
        )}
      />
    </div>
    <span className={cn('text-xs font-medium text-center truncate w-full max-w-28', nameClass)}>
      {team.name}
    </span>
  </div>
);

// Center column: score (for completed matches) or "vs", plus a Win/Loss badge.
const ScoreColumn = ({
  isPrevious,
  myTeamWins,
  opponentWins,
  didWin,
  didLose,
  styles,
}: {
  isPrevious: boolean;
  myTeamWins: number;
  opponentWins: number;
  didWin: boolean;
  didLose: boolean;
  styles: RowStyleFragments;
}) => (
  <div className="flex flex-col items-center gap-1">
    {isPrevious ? (
      <div className="flex items-center gap-1.5">
        <span
          className={cn(
            'text-lg font-bold tabular-nums',
            scoreColor(myTeamWins, opponentWins, styles.scoreNeutral)
          )}
        >
          {myTeamWins}
        </span>
        <span className={cn('text-lg font-bold', styles.scoreDashColor)}>-</span>
        <span
          className={cn(
            'text-lg font-bold tabular-nums',
            scoreColor(opponentWins, myTeamWins, styles.scoreNeutral)
          )}
        >
          {opponentWins}
        </span>
      </div>
    ) : (
      <span className={cn('text-sm font-bold uppercase', styles.vsColor)}>vs</span>
    )}
    {/* Win/Loss Badge */}
    {didWin && (
      <Badge
        variant="default"
        className="paper-tag-solid text-xs px-1.5 py-0 h-5 bg-green-600 hover:bg-green-600"
      >
        Win
      </Badge>
    )}
    {didLose && (
      <Badge variant="destructive" className="paper-tag-plain text-xs px-1.5 py-0 h-5">
        Loss
      </Badge>
    )}
  </div>
);

// The three-column teams row: my team, score/vs, opponent.
const MatchTeamsRow = ({
  myTeam,
  opponent,
  isPrevious,
  myTeamWins,
  opponentWins,
  didWin,
  didLose,
  styles,
}: {
  myTeam: TeamInfo;
  opponent: TeamInfo;
  isPrevious: boolean;
  myTeamWins: number;
  opponentWins: number;
  didWin: boolean;
  didLose: boolean;
  styles: RowStyleFragments;
}) => (
  // min-w-0: lets the row shrink on a 320px phone so the names truncate instead
  // of pushing the arrow out of the card.
  <div className="flex items-center justify-center gap-3 flex-1 min-w-0">
    <TeamColumn
      team={myTeam}
      ringClass={styles.myLogoRing}
      nameClass={styles.teamNameColor}
      glowClass={styles.glowBg}
    />
    <ScoreColumn
      isPrevious={isPrevious}
      myTeamWins={myTeamWins}
      opponentWins={opponentWins}
      didWin={didWin}
      didLose={didLose}
      styles={styles}
    />
    <TeamColumn
      team={opponent}
      ringClass={styles.opponentLogoRing}
      nameClass={styles.teamNameColor}
    />
  </div>
);

// Mobile-only date/time row (shown above the match, hidden on desktop).
const MobileDateTime = ({
  formattedDate,
  formattedTime,
  styles,
}: {
  formattedDate: React.ReactNode;
  formattedTime: string | null;
  styles: RowStyleFragments;
}) => (
  <div className="flex items-center justify-center gap-3 mb-2 md:hidden">
    <div className="flex items-center gap-1">
      <Calendar className={cn('size-3', styles.iconColor)} />
      <span className={cn('text-xs', styles.dateColor)}>{formattedDate}</span>
    </div>
    {formattedTime && (
      <>
        <span className={cn('text-xs', styles.bulletColor)}>•</span>
        <div className="flex items-center gap-1">
          <Clock className={cn('size-3', styles.iconColor)} />
          <span className={cn('text-xs', styles.dateColor)}>{formattedTime}</span>
        </div>
      </>
    )}
  </div>
);

// Desktop-only date/time stack plus the row arrow.
const DesktopDateTime = ({
  formattedDate,
  formattedTime,
  styles,
}: {
  formattedDate: React.ReactNode;
  formattedTime: string | null;
  styles: RowStyleFragments;
}) => (
  <div className="hidden md:flex items-center gap-2 shrink-0">
    <div className="flex flex-col items-end gap-0.5">
      <div className="flex items-center gap-1">
        <Calendar className={cn('size-3', styles.iconColor)} />
        <span className={cn('text-xs', styles.dateColor)}>{formattedDate}</span>
      </div>
      {formattedTime && (
        <div className="flex items-center gap-1">
          <Clock className={cn('size-3', styles.iconColor)} />
          <span className={cn('text-xs', styles.dateColor)}>{formattedTime}</span>
        </div>
      )}
    </div>
    <ChevronRight
      className={cn(
        'size-5 group-hover:translate-x-1 transition-all duration-200',
        styles.chevronColor
      )}
    />
  </div>
);

export const MatchRow: React.FC<MatchRowProps> = ({
  matchInfo,
  myTeam,
  isPrevious,
  shouldApplyWinter,
}) => {
  const { match, opponent } = matchInfo;
  const rowStyles = shouldApplyWinter ? WINTER_ROW_STYLES : DEFAULT_ROW_STYLES;

  const { canScore } = useCanScoreMatch({
    team1_id: match.team1Id ?? null,
    team2_id: match.team2Id ?? null,
    iscompleted: match.iscompleted,
    status: match.status,
  });

  // Format date and time
  const { formattedDate: printedDate, spokenDate, formattedTime } = matchDateParts(match.date);
  const formattedDate = <SpokenDate printed={printedDate} spoken={spokenDate} />;

  // Determine if user's team won (for completed matches)
  const isTeam1 = match.team1Id === myTeam.id;
  const myTeamWins = (isTeam1 ? match.team1_game_wins : match.team2_game_wins) ?? 0;
  const opponentWins = (isTeam1 ? match.team2_game_wins : match.team1_game_wins) ?? 0;
  const isCompleted = isMatchCompleted(match);
  const didWin = isCompleted && myTeamWins > opponentWins;
  const didLose = isCompleted && myTeamWins < opponentWins;

  // The night the match is on, and the card itself. The row used to point at a
  // bare /schedule, which opens on whichever night the page guesses — for a
  // previous match, never the one the row is about. UX audit SC-04 / X-14.
  const dayKey = getMatchDateKey(match);
  const scheduleHref = dayKey ? `/schedule?date=${dayKey}#match-${match.id}` : '/schedule';

  const row = (
    <Link to={scheduleHref} className="group block">
      <div className="py-3">
        <MobileDateTime
          formattedDate={formattedDate}
          formattedTime={formattedTime}
          styles={rowStyles}
        />

        <div className="flex items-center justify-between gap-2">
          <MatchTeamsRow
            myTeam={myTeam}
            opponent={opponent}
            isPrevious={isPrevious}
            myTeamWins={myTeamWins}
            opponentWins={opponentWins}
            didWin={didWin}
            didLose={didLose}
            styles={rowStyles}
          />

          <DesktopDateTime
            formattedDate={formattedDate}
            formattedTime={formattedTime}
            styles={rowStyles}
          />

          {/* Arrow only on mobile */}
          <ChevronRight
            className={cn(
              'size-5 group-hover:translate-x-1 transition-all duration-200 md:hidden shrink-0',
              rowStyles.chevronColor
            )}
          />
        </div>
      </div>
    </Link>
  );

  return (
    <div>
      {row}
      {!isPrevious && canScore && (
        <Link
          to={`/matches/${match.id}/live`}
          className="mb-2 flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-primary/10 text-sm font-medium text-primary-text transition-colors hover:bg-primary/20"
          aria-label={`Score ${myTeam.name} vs ${opponent.name} live`}
        >
          <Radio className="size-4" aria-hidden />
          Score live
        </Link>
      )}
    </div>
  );
};
