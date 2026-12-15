import { format } from 'date-fns';
import { Search } from 'lucide-react';
import React, { useMemo } from 'react';

import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';

import DateMatchGroup from './components/DateMatchGroup';
import MatchesTableSkeleton from './MatchesTableSkeleton';
import { MatchWithTeams } from './types';

const EMPTY_FAILED_MATCHES: string[] = [];
const EMPTY_ERROR_MESSAGES: Record<string, string> = {};

interface MatchesTableProps {
  matches: MatchWithTeams[];
  loading: boolean;
  onScoreChange: (index: number, team1Score: number, team2Score: number) => void;
  onGameWinsChange: (index: number, team1GameWins: number, team2GameWins: number) => void;
  onMarkCompleted: (index: number, checked: boolean) => void;
  failedMatches?: string[];
  errorMessages?: Record<string, string>;
  onClearError?: (matchId: string) => void;
  onClearMatch?: (matchId: string) => void;
  onDeleteMatch?: (matchId: string) => void;
}

const MatchesTable: React.FC<MatchesTableProps> = ({
  matches,
  loading,
  onScoreChange,
  onGameWinsChange,
  onMarkCompleted,
  failedMatches = EMPTY_FAILED_MATCHES,
  errorMessages = EMPTY_ERROR_MESSAGES,
  onClearError,
  onClearMatch,
  onDeleteMatch,
}) => {
  // Add index reference to each match for stable references
  const indexedMatches = useMemo(() => {
    return matches.map((match, index) => ({
      ...match,
      id: `${match.id}-index-${index}`, // Store original index in ID for reference
    }));
  }, [matches]);

  const matchesByDate = useMemo(() => {
    const groups = indexedMatches.reduce(
      (acc, match) => {
        if (!match.date) return acc;
        const dateKey = format(new Date(match.date), 'yyyy-MM-dd');
        if (!acc[dateKey]) {
          acc[dateKey] = {
            date: new Date(match.date),
            matches: [],
          };
        }
        acc[dateKey].matches.push(match);
        return acc;
      },
      {} as Record<string, { date: Date; matches: MatchWithTeams[] }>
    );

    return Object.values(groups).sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [indexedMatches]);

  if (loading) {
    return <MatchesTableSkeleton />;
  }

  if (!matches || matches.length === 0) {
    return (
      <Card>
        <CardContent className="py-0">
          <EmptyState
            icon={Search}
            title="No matches found"
            description="No matches match your current filters. Try adjusting the date or the bracket."
            className="py-8"
          />
        </CardContent>
      </Card>
    );
  }

  const totalDates = matchesByDate.length;
  const defaultExpanded = totalDates <= 3;

  return (
    <div className="space-y-4">
      {matchesByDate.map(({ date, matches: dateMatches }, index) => (
        <DateMatchGroup
          key={format(date, 'yyyy-MM-dd')}
          date={date}
          matches={dateMatches}
          // The first night is always open, so there is something to enter
          // without a tap. See UX audit A-03.
          defaultExpanded={index === 0 || defaultExpanded}
          isFirstDateGroup={index === 0}
          onScoreChange={onScoreChange}
          onGameWinsChange={onGameWinsChange}
          onMarkCompleted={onMarkCompleted}
          failedMatches={failedMatches}
          errorMessages={errorMessages}
          onClearError={onClearError}
          onClearMatch={onClearMatch}
          onDeleteMatch={onDeleteMatch}
        />
      ))}
    </div>
  );
};

export default MatchesTable;
