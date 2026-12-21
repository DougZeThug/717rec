import React, { useState } from 'react';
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

/** The initials, about a third of the box's side (as in shared/TeamLogo). */
const initialsClasses = {
  sm: 'text-xs',
  md: 'text-sm',
  lg: 'text-5xl',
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
  // The address that failed to load. A failed logo shows the initials instead
  // of an empty box, as the shared TeamLogo does. A new logo gets a fresh try.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(imageUrl) && failedUrl !== imageUrl;

  // Always square: team logos are square images, so a circle would cut off
  // their corners. There is no round option on purpose.
  const containerClasses = cn(
    'flex items-center justify-center bg-muted',
    sizeClasses[size],
    className
  );

  /** The logo box: team image, or fallback text/initials (no logo, or it failed to load). */
  const logoContent = (
    <div className={containerClasses}>
      {imageUrl && showImage ? (
        <img
          src={imageUrl}
          alt={teamName}
          className="size-full object-contain rounded-none"
          onError={() => {
            imageErrorLog(teamName, imageUrl);
            setFailedUrl(imageUrl);
          }}
        />
      ) : (
        <div className="flex items-center justify-center text-muted-foreground size-full">
          {/* Sized to the box: text-xs in the 144px team-page box was a speck. */}
          <span className={cn('font-semibold leading-none', initialsClasses[size])}>
            {fallbackText || teamName.substring(0, 2)}
          </span>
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
