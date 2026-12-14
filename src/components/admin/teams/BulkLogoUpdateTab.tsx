import { AlertCircle, CheckCircle, Image, Search, XCircle } from 'lucide-react';
import React, { useMemo, useState } from 'react';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorDisplay } from '@/components/ui/error-display';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTeamsQuery } from '@/hooks/teams';
import { getLogoStatus, getStatusDotClass, LogoStatus } from '@/utils/logoStatusUtils';

import TeamLogoCard from './TeamLogoCard';

type FilterStatus = 'all' | LogoStatus;
type SortOption = 'name' | 'status';

/** Small square colour dot before a logo status label. Decoration only. */
const StatusDot: React.FC<{ status: LogoStatus }> = ({ status }) => (
  <span
    className={`mr-2 inline-block size-2.5 align-middle ${getStatusDotClass(status)}`}
    aria-hidden
  />
);

interface StatCardProps {
  icon: React.ReactNode;
  value: number;
  label: string;
}

const StatCard: React.FC<StatCardProps> = ({ icon, value, label }) => (
  <Card>
    <CardContent className="p-4 flex items-center space-x-3">
      {icon}
      <div>
        <p className="text-2xl font-bold">{value}</p>
        <p className="text-sm text-muted-foreground">{label}</p>
      </div>
    </CardContent>
  </Card>
);

interface LogoFiltersProps {
  searchTerm: string;
  onSearchTermChange: (value: string) => void;
  filterStatus: FilterStatus;
  onFilterStatusChange: (value: FilterStatus) => void;
  sortBy: SortOption;
  onSortByChange: (value: SortOption) => void;
}

const LogoFilters: React.FC<LogoFiltersProps> = ({
  searchTerm,
  onSearchTermChange,
  filterStatus,
  onFilterStatusChange,
  sortBy,
  onSortByChange,
}) => (
  <div className="flex flex-col sm:flex-row gap-4">
    <div className="relative flex-1">
      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground size-4" />
      <Input
        placeholder="Search teams..."
        aria-label="Search teams"
        value={searchTerm}
        onChange={(e) => onSearchTermChange(e.target.value)}
        className="pl-10"
      />
    </div>
    <Select value={filterStatus} onValueChange={(v) => onFilterStatusChange(v as FilterStatus)}>
      <SelectTrigger aria-label="Filter teams by logo status" className="w-full sm:w-40">
        <SelectValue placeholder="Filter status" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All Logos</SelectItem>
        <SelectItem value="optimized">
          <StatusDot status="optimized" />
          Optimized
        </SelectItem>
        <SelectItem value="legacy">
          <StatusDot status="legacy" />
          Needs Update
        </SelectItem>
        <SelectItem value="missing">
          <StatusDot status="missing" />
          Missing
        </SelectItem>
      </SelectContent>
    </Select>
    <Select value={sortBy} onValueChange={(v) => onSortByChange(v as SortOption)}>
      <SelectTrigger aria-label="Sort teams for bulk logo update" className="w-full sm:w-40">
        <SelectValue placeholder="Sort by" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="status">By Priority</SelectItem>
        <SelectItem value="name">By Name</SelectItem>
      </SelectContent>
    </Select>
  </div>
);

interface ProgressCardProps {
  optimized: number;
  total: number;
  percentage: number;
}

const ProgressCard: React.FC<ProgressCardProps> = ({ optimized, total, percentage }) => (
  <Card>
    <CardContent className="p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium">Logo Optimization Progress</span>
        <span className="text-sm text-muted-foreground">
          {optimized}/{total} ({percentage}%)
        </span>
      </div>
      <Progress value={percentage} className="h-2" />
    </CardContent>
  </Card>
);

const BulkLogoHeader: React.FC = () => (
  <CardHeader>
    <CardTitle className="flex items-center gap-2">
      <Image className="size-5" />
      Bulk Logo Update
    </CardTitle>
  </CardHeader>
);

const BulkLogoUpdateTab: React.FC = () => {
  const { data: teams, isLoading, error, refetch } = useTeamsQuery({ includeHidden: true });
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all');
  const [sortBy, setSortBy] = useState<SortOption>('status');

  // Calculate stats
  const stats = useMemo(() => {
    if (!teams) return { total: 0, optimized: 0, legacy: 0, missing: 0 };

    return teams.reduce(
      (acc, team) => {
        const status = getLogoStatus(team.imageUrl);
        acc.total++;
        acc[status]++;
        return acc;
      },
      { total: 0, optimized: 0, legacy: 0, missing: 0 }
    );
  }, [teams]);

  const optimizationPercentage =
    stats.total > 0 ? Math.round((stats.optimized / stats.total) * 100) : 0;

  // Filter and sort teams
  const filteredTeams = useMemo(() => {
    if (!teams) return [];

    const result = teams.filter((team) => {
      const matchesSearch = team.name.toLowerCase().includes(searchTerm.toLowerCase());
      const status = getLogoStatus(team.imageUrl);
      const matchesFilter = filterStatus === 'all' || status === filterStatus;
      return matchesSearch && matchesFilter;
    });

    // Sort teams
    result.sort((a, b) => {
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      // Sort by status priority: missing > legacy > optimized
      const statusPriority: Record<LogoStatus, number> = {
        missing: 0,
        legacy: 1,
        optimized: 2,
      };
      const statusA = getLogoStatus(a.imageUrl);
      const statusB = getLogoStatus(b.imageUrl);
      return statusPriority[statusA] - statusPriority[statusB];
    });

    return result;
  }, [teams, searchTerm, filterStatus, sortBy]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full size-8 border-b-2 border-primary" />
      </div>
    );
  }

  // Without this the tab drew an empty logo list under four zeroed counts,
  // which reads as "every logo is already sorted".
  // `!teams`, not just `error`: a background refetch that fails after a good
  // load leaves the rows in place and sets the error alongside them. Blanking a
  // working screen for that would be worse than the failure. Same distinction
  // `useTimeslots` draws with `hasData`.
  if (error && !teams) {
    return (
      <ErrorDisplay
        variant="card"
        error="We couldn't load the teams. Please try again."
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          icon={<Image className="size-8 text-primary" />}
          value={stats.total}
          label="Total Teams"
        />
        <StatCard
          icon={<CheckCircle className="size-8 text-green-500" />}
          value={stats.optimized}
          label="Optimized"
        />
        <StatCard
          icon={<AlertCircle className="size-8 text-yellow-500" />}
          value={stats.legacy}
          label="Needs Update"
        />
        <StatCard
          icon={<XCircle className="size-8 text-red-500" />}
          value={stats.missing}
          label="Missing Logo"
        />
      </div>

      {/* Progress Bar */}
      <ProgressCard
        optimized={stats.optimized}
        total={stats.total}
        percentage={optimizationPercentage}
      />

      {/* Main Content Card */}
      <Card>
        <BulkLogoHeader />
        <CardContent className="space-y-4">
          {/* Filters */}
          <LogoFilters
            searchTerm={searchTerm}
            onSearchTermChange={setSearchTerm}
            filterStatus={filterStatus}
            onFilterStatusChange={setFilterStatus}
            sortBy={sortBy}
            onSortByChange={setSortBy}
          />

          {/* Teams Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {filteredTeams.map((team) => (
              <TeamLogoCard key={team.id} team={team} onUpdate={refetch} />
            ))}
          </div>

          {filteredTeams.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              No teams found matching your criteria.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default BulkLogoUpdateTab;
