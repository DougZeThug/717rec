import React from 'react';
import { Link } from 'react-router';

import { cn } from '@/lib/utils';
import { imageErrorLog } from '@/utils/logger';
import { toTeamSlug } from '@/utils/teamSlug';

export interface TeamLogoProps {
  imageUrl: string | null | undefined;
  teamName: string;
  teamId?: string;
  size?: 'sm' | 'md' | 'lg';
  clickable?: boolean;
  className?: string;
  fallbackText?: string;
}

const sizeClasses = {
  sm: 'size-8 min-w-8 min-h-8',
  md: 'size-10 min-w-10 min-h-10',
  lg: 'size-36 min-w-36 min-h-36',
};

/** Team logo with size presets, initials fallback, and optional link to the team page. */
export const TeamLogo: React.FC<TeamLogoProps> = ({
  imageUrl,
  teamName,
  teamId,
  size = 'md',
  clickable = false,
  className,
  fallbackText,
}) => {
  // Always square: team logos are square images, so a circle would cut off
  // their corners. There is no round option on purpose.
  const containerClasses = cn(
    'flex items-center justify-center bg-muted',
    sizeClasses[size],
    className
  );

  /** The logo box: team image (hidden if it fails to load) or fallback text/initials. */
  const logoContent = (
    <div className={containerClasses}>
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={teamName}
          className="size-full object-contain rounded-none"
          onError={(e) => {
            imageErrorLog(teamName, imageUrl);
            (e.target as HTMLImageElement).style.display = 'none';
          }}
        />
      ) : (
        <div className="flex items-center justify-center text-muted-foreground size-full">
          <span className="text-xs">{fallbackText || teamName.substring(0, 2)}</span>
        </div>
      )}
    </div>
  );

  if (clickable && teamId) {
    return (
      <Link to={`/teams/${toTeamSlug(teamName)}`} className={cn('block', sizeClasses[size])}>
        {logoContent}
      </Link>
    );
  }

  return logoContent;
};
