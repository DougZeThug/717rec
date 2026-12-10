import { Trophy, X } from 'lucide-react';
import React from 'react';

import { Badge } from '@/components/ui/badge';
import { TeamLogo } from '@/components/ui/team/TeamLogo';
import { cn } from '@/lib/utils';
import type { HeadToHeadRecord } from '@/types/headToHead';
import { formatWithPattern } from '@/utils/formatDateSafe';
import {
  getRivalryType,
  rivalryBadgeConfig,
  type RivalryType,
} from '@/utils/teamDetailsUtils/rivalryUtils';

interface H2HMobileCardProps {
  record: HeadToHeadRecord;
  onCardClick: (opponentId: string, opponentName: string) => void;
}

const rivalryBorderColors: Record<RivalryType, string> = {
  rival: 'border-l-amber-500',
  dominated: 'border-l-emerald-500',
  favorite: 'border-l-teal-500',
  nemesis: 'border-l-red-500',
  tough_matchup: 'border-l-orange-500',
};

interface H2HCardDetailsProps {
  record: HeadToHeadRecord;
  badge: { label: string; className: string } | null;
}

const H2HCardDetails: React.FC<H2HCardDetailsProps> = ({ record, badge }) => (
  <div className="min-w-0 flex-1">
    {/* Row 1: Name + rivalry badge */}
    <div className="flex items-center gap-2">
      <span className="font-medium text-sm truncate">{record.opponent_name}</span>
      {badge && (
        <span
          className={cn(
            'text-xs font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0',
            badge.className
          )}
        >
          {badge.label}
        </span>
      )}
    </div>
    {/* Row 2: W-L and Win% */}
    <div className="flex items-center gap-2 mt-0.5">
      <div className="flex items-center gap-1 text-xs">
        <Trophy className="size-3 text-emerald-500" />
        <span className="text-emerald-700 dark:text-emerald-400 font-medium">{record.wins}W</span>
        <span className="text-muted-foreground">-</span>
        <X className="size-3 text-rose-500" />
        <span className="text-rose-600 dark:text-rose-400 font-medium">{record.losses}L</span>
      </div>
      <Badge
        variant={record.win_pct >= 50 ? 'default' : 'secondary'}
        className="text-xs px-1.5 py-0"
      >
        {Number(record.win_pct).toFixed(1)}%
      </Badge>
    </div>
    {/* Row 3: Game W-L and last played */}
    <div className="text-xs text-muted-foreground mt-0.5">
      Games: {record.game_wins}-{record.game_losses}
      {record.last_played_at && (
        <>
          {' · Last: '}
          {formatWithPattern(record.last_played_at, 'MMM d, yyyy')}
        </>
      )}
    </div>
  </div>
);

const H2HMobileCard: React.FC<H2HMobileCardProps> = ({ record, onCardClick }) => {
  const rivalryType = getRivalryType(record);
  const badge = rivalryType ? rivalryBadgeConfig[rivalryType] : null;
  const borderAccent = rivalryType ? rivalryBorderColors[rivalryType] : '';

  return (
    <button
      type="button"
      onClick={() => record.opponent_id && onCardClick(record.opponent_id, record.opponent_name)}
      className={cn(
        'paper-rival-card flex items-center gap-3 p-3 rounded-lg border border-l-4 transition-colors text-left w-full',
        'hover:bg-muted/50',
        borderAccent || 'border-l-border'
      )}
    >
      <TeamLogo
        imageUrl={record.opponent_image_url || ''}
        teamName={record.opponent_name}
        teamId={record.opponent_id}
        size="sm"
      />
      <H2HCardDetails record={record} badge={badge} />
    </button>
  );
};

export default React.memo(H2HMobileCard);
