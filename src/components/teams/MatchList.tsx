import { History } from 'lucide-react';
import React, { CSSProperties, useCallback } from 'react';
import { Link } from 'react-router';

import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import { InlineEmptyState } from '@/components/ui/inline-empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { VirtualizedList } from '@/components/ui/VirtualizedList';
import { useVirtualization } from '@/hooks/useVirtualization';
import { Match } from '@/types';
import { historySeasonHref } from '@/utils/historyLinks';

import TeamGameScoreRow from './TeamGameScoreRow';

/** What is known about a team's seasons before this one. */
export type TeamPast =
  /** The past seasons could not be read, so nothing may say the team never played. */
  { kind: 'unknown' } | { kind: 'played'; seasonId: string; seasonName: string };

interface MatchListProps {
  matches: Match[];
  isLoading?: boolean;
  /** The matches failed to load. An empty list then is not "no history", so say nothing here. */
  hasError?: boolean;
  /** Left out for a team that never played, and for a list that is not about one team's past. */
  past?: TeamPast;
  teamId: string;
  title?: string;
  isPast?: boolean;
  highlightWinnerLoser?: boolean;
  collapsible?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  headingId?: string;
}

// Row component for virtualized list
const VirtualizedMatchRow: React.FC<{
  match: Match;
  style: CSSProperties;
  teamId: string;
  highlightWinnerLoser: boolean;
  isLast: boolean;
}> = ({ match, style, teamId, highlightWinnerLoser, isLast }) => {
  return (
    <div style={style} className={isLast ? '' : 'border-b border-border'}>
      <TeamGameScoreRow match={match} teamId={teamId} highlightWinnerLoser={highlightWinnerLoser} />
    </div>
  );
};

// Empty-state words, one set per list kind
const EMPTY_STATE_TEXT = {
  past: {
    message: 'No match history',
    description: 'Match history will appear after games are played',
  },
  upcoming: {
    message: 'No upcoming matches',
    description: 'No upcoming matches scheduled',
  },
};

const MatchListEmptyState: React.FC<{ isPast?: boolean; past?: TeamPast }> = ({
  isPast = true,
  past,
}) => {
  // "No match history" is only for a team that never played.
  if (past?.kind === 'played') {
    return (
      <InlineEmptyState
        message={`Last played in ${past.seasonName}`}
        description="This list starts again with the first match of a season."
        action={
          <Link
            to={historySeasonHref(past.seasonId)}
            className="mt-1 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
          >
            View {past.seasonName}
          </Link>
        }
      />
    );
  }
  if (past) {
    return (
      <InlineEmptyState
        message="No matches this season"
        description="We couldn’t load this team’s past seasons."
      />
    );
  }

  const { message, description } = isPast ? EMPTY_STATE_TEXT.past : EMPTY_STATE_TEXT.upcoming;
  return <InlineEmptyState message={message} description={description} />;
};

// Picks what fills the list: skeleton, empty state, virtualized rows or plain rows
const MatchListBody: React.FC<
  Pick<
    MatchListProps,
    'matches' | 'isLoading' | 'hasError' | 'past' | 'teamId' | 'isPast' | 'highlightWinnerLoser'
  >
> = ({
  matches,
  isLoading,
  hasError = false,
  past,
  teamId,
  isPast,
  highlightWinnerLoser = false,
}) => {
  const { shouldVirtualize } = useVirtualization({ itemCount: matches.length, threshold: 20 });

  const renderRow = useCallback(
    (match: Match, index: number, style: CSSProperties) => (
      <VirtualizedMatchRow
        key={match.id}
        match={match}
        style={style}
        teamId={teamId}
        highlightWinnerLoser={highlightWinnerLoser}
        isLast={index === matches.length - 1}
      />
    ),
    [teamId, highlightWinnerLoser, matches.length]
  );

  if (isLoading) {
    return <Skeleton className="h-32 w-full rounded" />;
  }

  if (matches.length === 0) {
    return hasError ? null : <MatchListEmptyState isPast={isPast} past={past} />;
  }

  if (shouldVirtualize) {
    return (
      <VirtualizedList
        items={matches}
        rowHeight={72}
        height={Math.min(matches.length * 72, 400)}
        renderRow={renderRow}
        overscanCount={3}
      />
    );
  }

  return (
    <div className="divide-y divide-border">
      {matches.map((match) => (
        <TeamGameScoreRow
          key={match.id}
          match={match}
          teamId={teamId}
          highlightWinnerLoser={highlightWinnerLoser}
        />
      ))}
    </div>
  );
};

// Puts the list inside a collapsible section, or under a plain heading
const MatchListFrame: React.FC<
  Pick<MatchListProps, 'title' | 'collapsible' | 'defaultOpen' | 'onOpenChange' | 'headingId'> & {
    children: React.ReactNode;
  }
> = ({
  title = 'Current Season Match History',
  collapsible = false,
  defaultOpen = true,
  onOpenChange,
  headingId,
  children,
}) => {
  if (collapsible && title) {
    return (
      <CollapsibleSection
        title={title}
        icon={History}
        iconColor="text-blue-500"
        defaultOpen={defaultOpen}
        onOpenChange={onOpenChange}
        headingId={headingId}
      >
        {children}
      </CollapsibleSection>
    );
  }

  return (
    <div>
      {title && (
        <h2 id={headingId} className="text-lg sm:text-xl font-semibold mb-3">
          {title}
        </h2>
      )}
      {children}
    </div>
  );
};

// Each default value lives in the child that uses it. A default applies only
// for `undefined`, so passing a prop straight through keeps the old behaviour.
const MatchList: React.FC<MatchListProps> = ({
  title,
  collapsible,
  defaultOpen,
  onOpenChange,
  headingId,
  ...bodyProps
}) => (
  <MatchListFrame
    title={title}
    collapsible={collapsible}
    defaultOpen={defaultOpen}
    onOpenChange={onOpenChange}
    headingId={headingId}
  >
    <MatchListBody {...bodyProps} />
  </MatchListFrame>
);

export default MatchList;
