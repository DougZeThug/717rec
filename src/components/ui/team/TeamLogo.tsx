import React, { useState } from 'react';
import { Link } from 'react-router';

import { cn } from '@/lib/utils';
import { imageErrorLog } from '@/utils/logger';
import { teamInitials } from '@/utils/teamInitials';
import { toTeamSlug } from '@/utils/teamSlug';

export interface TeamLogoProps {
  imageUrl: string | null | undefined;
  teamName: string;
  teamId?: string;
  size?: 'sm' | 'md' | 'lg';
  clickable?: boolean;
  className?: string;
  fallbackText?: string;
  /**
   * Hide the logo from screen readers. Use it inside a link or button that
   * already shows the team name as text, so the name is read once, not twice.
   * Do not combine with `clickable`: the logo would then be the link's only
   * content, and a hidden link has no name.
   */
  decorative?: boolean;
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
  decorative = false,
}) => {
  // The address that failed to load. A failed logo shows the initials instead
  // of an empty box, as the shared TeamLogo does. A new logo gets a fresh try.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(imageUrl) && failedUrl !== imageUrl;
  // The initials are named like the image they stand in for (alt = the team
  // name): a screen reader hears the team, not "RR", and a clickable logo's
  // link is named by the team. A decorative logo is hidden whole, initials
  // included.
  const named = !decorative && teamName.trim() !== '';

  // Always square: team logos are square images, so a circle would cut off
  // their corners. There is no round option on purpose.
  const containerClasses = cn(
    'flex items-center justify-center bg-muted',
    sizeClasses[size],
    className
  );

  /** The logo box: team image, or fallback text/initials (no logo, or it failed to load). */
  const logoContent = (
    <div className={containerClasses} aria-hidden={decorative || undefined}>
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
        <div
          role={named ? 'img' : undefined}
          aria-label={named ? teamName : undefined}
          className="flex items-center justify-center text-muted-foreground size-full"
        >
          {/* Sized to the box: text-xs in the 144px team-page box was a speck. */}
          <span
            aria-hidden={named || undefined}
            className={cn('font-semibold leading-none', initialsClasses[size])}
          >
            {fallbackText || teamInitials(teamName)}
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
