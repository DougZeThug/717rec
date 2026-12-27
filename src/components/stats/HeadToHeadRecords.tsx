import { Calendar, Download, Search, Swords, Trophy, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import { Input } from '@/components/ui/input';
import { LoadingState } from '@/components/ui/loading-state';
import { SectionError } from '@/components/ui/SectionError';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useEntryState } from '@/hooks/useEntryState';
import { useHeadToHead } from '@/hooks/useHeadToHead';
import { useIsMobile } from '@/hooks/useMobile';
import { cn } from '@/lib/utils';
import type { HeadToHeadRecord, LastMeeting } from '@/types/headToHead';
import { formatLastMeeting } from '@/utils/dateline';
import { exportHeadToHeadToCSV } from '@/utils/exportUtils';
import { getRivalryType, rivalryBadgeConfig } from '@/utils/teamDetailsUtils/rivalryUtils';

import H2HMobileCard from './H2HMobileCard';
import { OpponentHistoryModal } from './OpponentHistoryModal';
import { SortableColumnHeader } from './SortableColumnHeader';

interface HeadToHeadRecordsProps {
  teamId: string;
  teamName?: string;
  standalone?: boolean;
}

type SortField = 'opponent_name' | 'win_pct' | 'matches_played' | 'wins' | 'game_wins';
type SortDirection = 'asc' | 'desc';

/** The opponent whose match log is open, and the control that opened it. */
interface SelectedOpponent {
  id: string;
  name: string;
  opener: HTMLElement;
}

/** Names a row's control, so Back from a page opened in its match log finds it. */
const openerId = (opponentId: string) => `h2h-opponent-${opponentId}`;

/**
 * The sortable columns, declared once so the header row is a map rather than
 * five near-identical blocks.
 *
 * These render through `SortableColumnHeader`, which puts a real `<Button>`
 * inside the `<th>` and sets `aria-sort`. The local `SortButton` this replaced
 * had neither: it showed the same up-and-down icon on every column, so there
 * was no way — by eye or by screen reader — to tell which column was sorted.
 */
const H2H_SORTABLE_COLUMNS: {
  field: SortField;
  label: string;
  align: 'left' | 'center';
}[] = [
  { field: 'opponent_name', label: 'Opponent', align: 'left' },
  { field: 'wins', label: 'W-L', align: 'center' },
  { field: 'win_pct', label: 'Win%', align: 'center' },
  { field: 'matches_played', label: 'Matches', align: 'center' },
  { field: 'game_wins', label: 'Game W-L', align: 'center' },
];

const H2HTableHeader: React.FC<{
  sortField: SortField;
  sortDirection: SortDirection;
  onSort: (field: SortField) => void;
}> = ({ sortField, sortDirection, onSort }) => (
  <TableHeader>
    <TableRow>
      {H2H_SORTABLE_COLUMNS.map((column) => (
        <SortableColumnHeader
          key={column.field}
          field={column.field}
          activeField={sortField}
          direction={sortDirection}
          onSort={onSort}
          align={column.align}
          icon="arrow"
        >
          {column.label}
        </SortableColumnHeader>
      ))}
      <TableHead>Last Met</TableHead>
      <TableHead className="text-right">Action</TableHead>
    </TableRow>
  </TableHeader>
);

/**
 * Opens the opponent's team page. By id rather than by name: `toTeamSlug` is
 * lossy (it strips apostrophes and ampersands) and team names are not unique,
 * so a readable address could lead to a team that was not pressed.
 */
const OpponentLink: React.FC<{ record: HeadToHeadRecord }> = ({ record }) => {
  const rivalryType = getRivalryType(record);
  const badge = rivalryType ? rivalryBadgeConfig[rivalryType] : null;

  return (
    <Button
      asChild
      variant="ghost"
      className="flex h-auto min-h-6 w-full items-center justify-start space-x-3 rounded-md p-1 text-left font-normal hover:bg-muted/30"
    >
      <Link
        to={`/teams/${record.opponent_id}`}
        aria-label={`View team details for ${record.opponent_name}`}
      >
        <TeamLogo
          imageUrl={record.opponent_image_url}
          teamName={record.opponent_name}
          size="sm"
          decorative
          className="shrink-0"
        />
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-medium hover:text-primary transition-colors truncate">
            {record.opponent_name}
          </span>
          {badge && (
            <span
              className={cn(
                'text-xs font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap',
                badge.className
              )}
            >
              {badge.label}
            </span>
          )}
        </div>
      </Link>
    </Button>
  );
};

const WinLossCell: React.FC<{ record: HeadToHeadRecord }> = ({ record }) => (
  <div className="flex items-center justify-center space-x-1">
    <Trophy className="size-3 text-success" />
    <span className="text-success font-medium">{record.wins}</span>
    <span>-</span>
    <X className="size-3 text-destructive-text" />
    <span className="text-destructive-text font-medium">{record.losses}</span>
  </div>
);

const LastMetCell: React.FC<{ lastMet: LastMeeting | null }> = ({ lastMet }) => {
  if (!lastMet) return <>-</>;

  return (
    <div className="flex items-center space-x-1">
      <Calendar className="size-3" />
      <span>{formatLastMeeting(lastMet)}</span>
    </div>
  );
};

const H2HTableRow: React.FC<{
  record: HeadToHeadRecord;
  onViewDetails: (opponent: SelectedOpponent) => void;
}> = ({ record, onViewDetails }) => (
  <TableRow>
    <TableCell>
      <OpponentLink record={record} />
    </TableCell>
    <TableCell className="text-center">
      <WinLossCell record={record} />
    </TableCell>
    <TableCell className="text-center">
      <Badge variant={record.win_pct >= 50 ? 'default' : 'secondary'}>
        {Number(record.win_pct).toFixed(1)}%
      </Badge>
    </TableCell>
    <TableCell className="text-center font-mono">{record.matches_played}</TableCell>
    <TableCell className="text-center font-mono">
      {record.game_wins}-{record.game_losses}
    </TableCell>
    <TableCell className="text-sm text-muted-foreground">
      <LastMetCell lastMet={record.last_met} />
    </TableCell>
    <TableCell className="text-right">
      {record.opponent_id && (
        <Button
          variant="outline"
          size="sm"
          id={openerId(record.opponent_id)}
          onClick={({ currentTarget }) =>
            onViewDetails({
              id: record.opponent_id,
              name: record.opponent_name,
              opener: currentTarget,
            })
          }
        >
          View Details
        </Button>
      )}
    </TableCell>
  </TableRow>
);

const HeadToHeadRecords: React.FC<HeadToHeadRecordsProps> = ({
  teamId,
  teamName = 'Team',
  standalone = false,
}) => {
  const isMobile = useIsMobile();
  const { data: records, isLoading, error, refetch } = useHeadToHead(teamId);
  // Kept for Back and Forward: the reader comes back to the list they left.
  const [searchTerm, setSearchTerm] = useEntryState(`h2h-search:${teamId}`, '');
  const [sort, setSort] = useEntryState<{ field: SortField; direction: SortDirection }>(
    `h2h-sort:${teamId}`,
    { field: 'wins', direction: 'desc' }
  );
  const { field: sortField, direction: sortDirection } = sort;
  const [selectedOpponent, setSelectedOpponent] = useState<SelectedOpponent | null>(null);

  const filteredRecords = useMemo(() => {
    const displayRecords = records || [];
    return displayRecords
      .filter((record) => record.opponent_name.toLowerCase().includes(searchTerm.toLowerCase()))
      .sort((a, b) => {
        let aValue: HeadToHeadRecord[SortField] = a[sortField];
        let bValue: HeadToHeadRecord[SortField] = b[sortField];

        if (sortField === 'opponent_name') {
          aValue = (aValue as string).toLowerCase();
          bValue = (bValue as string).toLowerCase();
        }

        if (sortDirection === 'asc') {
          return aValue > bValue ? 1 : -1;
        } else {
          return aValue < bValue ? 1 : -1;
        }
      });
  }, [records, searchTerm, sortField, sortDirection]);

  // For empty state check
  const hasRecords = records && records.length > 0;

  const handleSort = (field: SortField) => {
    // The same column again flips it. A new column starts high to low.
    setSort({ field, direction: sortField === field && sortDirection === 'desc' ? 'asc' : 'desc' });
  };

  const content = (() => {
    if (isLoading) {
      return <LoadingState variant="section" message="Loading records..." />;
    }

    if (error) {
      return <SectionError title="Head-to-head records" error={error} onRetry={() => refetch()} />;
    }

    if (!hasRecords) {
      return (
        <div className="text-center py-8">
          <Swords className="size-10 mx-auto text-muted-foreground/40 mb-3" />
          <p className="text-sm font-medium text-muted-foreground">No head-to-head records yet</p>
          <p className="text-xs text-muted-foreground/70 mt-1">
            Records will appear after playing against other teams
          </p>
        </div>
      );
    }

    return (
      <>
        {/* Search + controls bar. The search box takes its own line when it does
            not fit beside the controls: on a phone, or with large text. */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <div className="relative min-w-[min(12rem,100%)] flex-1">
            <Search
              className="absolute left-2 top-2.5 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              placeholder="Search opponents..."
              aria-label="Search opponents"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8"
            />
          </div>
          <div className="flex max-w-full grow flex-wrap items-center gap-2 md:grow-0">
            {/* Mobile: sort dropdown */}
            {isMobile && (
              <Select
                value={`${sortField}-${sortDirection}`}
                onValueChange={(val) => {
                  const [field, direction] = val.split('-') as [SortField, SortDirection];
                  setSort({ field, direction });
                }}
              >
                <SelectTrigger className="min-w-32 flex-1">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="wins-desc">Most Wins</SelectItem>
                  <SelectItem value="win_pct-desc">Best Win%</SelectItem>
                  <SelectItem value="matches_played-desc">Most Matches</SelectItem>
                  <SelectItem value="opponent_name-asc">Name A-Z</SelectItem>
                </SelectContent>
              </Select>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportHeadToHeadToCSV(filteredRecords, teamName)}
              className="shrink-0"
            >
              <Download className="size-4 mr-1" />
              <span className="hidden sm:inline">Export CSV</span>
              <span className="sm:hidden">CSV</span>
            </Button>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="text-center py-4 text-muted-foreground">
            No opponents found matching &quot;{searchTerm}&quot;
          </div>
        ) : isMobile ? (
          /* Mobile: Card list */
          <div className="space-y-2">
            {filteredRecords.map((record) => (
              <H2HMobileCard
                key={record.opponent_id}
                id={openerId(record.opponent_id)}
                record={record}
                onCardClick={setSelectedOpponent}
              />
            ))}
          </div>
        ) : (
          /* Desktop: the shared table primitive */
          <Table>
            <TableCaption className="sr-only">
              Head-to-head record against every opponent
            </TableCaption>
            <H2HTableHeader
              sortField={sortField}
              sortDirection={sortDirection}
              onSort={handleSort}
            />
            <TableBody>
              {filteredRecords.map((record) => (
                <H2HTableRow
                  key={record.opponent_id}
                  record={record}
                  onViewDetails={setSelectedOpponent}
                />
              ))}
            </TableBody>
          </Table>
        )}
      </>
    );
  })();

  if (standalone) {
    return (
      <>
        {content}
        {selectedOpponent && (
          <OpponentHistoryModal
            isOpen={Boolean(selectedOpponent)}
            onClose={() => setSelectedOpponent(null)}
            teamId={teamId}
            teamName={teamName}
            opponentId={selectedOpponent.id}
            opponentName={selectedOpponent.name}
            opener={selectedOpponent.opener}
          />
        )}
      </>
    );
  }

  return (
    <>
      <CollapsibleSection
        title="Head-to-Head Records"
        icon={Swords}
        iconColor="text-emerald-500"
        defaultOpen={false}
        headingId="h2h-heading"
      >
        {content}
      </CollapsibleSection>

      {selectedOpponent && (
        <OpponentHistoryModal
          isOpen={Boolean(selectedOpponent)}
          onClose={() => setSelectedOpponent(null)}
          teamId={teamId}
          teamName={teamName}
          opponentId={selectedOpponent.id}
          opponentName={selectedOpponent.name}
          opener={selectedOpponent.opener}
        />
      )}
    </>
  );
};

export default HeadToHeadRecords;
