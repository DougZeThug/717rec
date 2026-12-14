import React from 'react';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';

interface PlayerChipProps {
  playerName: string;
  avatarUrl?: string;
  className?: string;
}

// Get first letter of first and last name for avatar
const getInitials = (name: string): string => {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return (name[0] || '?').toUpperCase();
};

export const PlayerChip: React.FC<PlayerChipProps> = ({
  playerName,
  avatarUrl,
  className = '',
}) => {
  return (
    <div
      className={`paper-player inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted dark:bg-card
        text-foreground text-xs hover:bg-accent
        transition-[color,background-color,border-color,transform] hover:scale-105 cursor-default ${className}`}
    >
      <Avatar className="size-5">
        {avatarUrl && <img src={avatarUrl} alt={playerName} loading="lazy" decoding="async" />}
        <AvatarFallback className="text-2xs bg-muted">{getInitials(playerName)}</AvatarFallback>
      </Avatar>
      <span className="truncate max-w-[80px]" title={playerName}>
        {playerName}
      </span>
    </div>
  );
};
