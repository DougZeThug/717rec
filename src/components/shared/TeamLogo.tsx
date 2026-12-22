import React, { useRef, useState } from 'react';
import { Link } from 'react-router';

import { useNearScreen } from '@/hooks/useNearScreen';
import { cn } from '@/lib/utils';
import { imageErrorLog } from '@/utils/logger';
import { sizedLogoUrl } from '@/utils/sizedLogoUrl';
import { teamInitials } from '@/utils/teamInitials';
import { toTeamSlug } from '@/utils/teamSlug';

export interface TeamLogoProps {
  imageUrl: string | null | undefined;
  teamName: string;
  teamId?: string;
  /**
   * `title` (64px) sits beside a large title, for example the home masthead.
   * `fill` takes the size of the box it sits in (a fixed-size preview), instead of a size of its own.
   */
  size?: 'xs' | 'sm' | 'md' | 'title' | 'lg' | 'fill';
  clickable?: boolean;
  className?: string;
  fallbackText?: string;
  /**
   * Hide the logo from screen readers. Use it inside a link or row that already
   * shows the team name as text, so the name is read once, not twice.
   * Do not combine with `clickable`: the logo would then be the link's only
   * content, and a hidden link has no name.
   */
  decorative?: boolean;
  /**
   * `lazy` waits until the logo is near the screen. Use it for long lists
   * (51 career rows), where most logos start far below the fold. Default
   * `eager`, so logos at the top of a page are not held back.
   */
  loading?: 'eager' | 'lazy';
}

const sizeClasses = {
  xs: 'size-5 min-w-5 min-h-5',
  sm: 'size-8 min-w-8 min-h-8',
  md: 'size-10 min-w-10 min-h-10',
  title: 'size-16 min-w-16 min-h-16',
  lg: 'size-36 min-w-36 min-h-36',
  fill: 'size-full min-w-0 min-h-0',
};

/**
 * The initials, sized to the box (about a third of its side), so a team with
 * no logo reads at a glance in every slot: text-xs in a 144px or full-cell box
 * was a speck. `fill` has no size of its own, so its box is a size container
 * and the letters follow its width.
 */
const initialsClasses = {
  xs: 'text-[9px]',
  sm: 'text-xs',
  md: 'text-sm',
  title: 'text-xl',
  lg: 'text-5xl',
  fill: 'text-[clamp(0.75rem,34cqw,4.5rem)]',
};

/**
 * The drawn size in CSS pixels. It is set as the image's width and height, so
 * the browser keeps the box before the file arrives, and it picks the small
 * copy to download. `lg` and `fill` keep the original file: they are drawn
 * large, or at a size only the parent knows.
 */
const drawnPx: Partial<Record<NonNullable<TeamLogoProps['size']>, number>> = {
  xs: 20,
  sm: 32,
  md: 40,
  title: 64,
};

export const TeamLogo: React.FC<TeamLogoProps> = ({
  imageUrl,
  teamName,
  teamId,
  size = 'md',
  clickable = false,
  className,
  fallbackText,
  decorative = false,
  loading = 'eager',
}) => {
  const px = drawnPx[size];
  const smallUrl = imageUrl && px ? sizedLogoUrl(imageUrl, px) : null;
  // The addresses that failed to load. The small copy goes first; if it fails
  // the original is tried, and if that fails too we show the initials instead
  // of an empty box. A new logo gets a fresh try.
  const [failed, setFailed] = useState<{ for: string; urls: string[] } | null>(null);
  const failedUrls = imageUrl && failed?.for === imageUrl ? failed.urls : [];
  const src = [smallUrl, imageUrl].find((u) => u && !failedUrls.includes(u)) ?? null;
  const showImage = src !== null;
  // A lazy logo keeps its empty square until it is about a screen away.
  const boxRef = useRef<HTMLDivElement>(null);
  const near = useNearScreen(boxRef, loading === 'lazy');

  // Always square: team logos are square images, so a circle would cut off
  // their corners. There is no round option on purpose.
  // The initials' colour sits on the box, so a caller that draws the box on
  // another ground (Top Teams' cream square) can set a colour that reads on it.
  const containerClasses = cn(
    'flex items-center justify-center bg-muted text-muted-foreground',
    sizeClasses[size],
    className
  );

  // Named like the image it stands in for (alt = the team name): a screen
  // reader hears the team, not "RR", and a clickable logo's link is named by
  // the team. A decorative logo is hidden whole, initials included.
  const named = !decorative && teamName.trim() !== '';
  const initials = (
    <div
      role={named ? 'img' : undefined}
      aria-label={named ? teamName : undefined}
      className={cn(
        'flex items-center justify-center',
        sizeClasses[size],
        size === 'fill' && '@container'
      )}
    >
      <span
        aria-hidden={named || undefined}
        className={cn('font-semibold leading-none', initialsClasses[size])}
      >
        {fallbackText || teamInitials(teamName)}
      </span>
    </div>
  );

  const image = src !== null && (
    // `loading` before `src`: React sets attributes in this order, and an
    // image whose src is set first starts downloading before it learns it
    // may wait.
    <img
      loading={loading}
      decoding="async"
      width={px}
      height={px}
      src={src}
      alt={teamName}
      className={cn('object-contain rounded-none', sizeClasses[size])}
      onError={() => {
        if (!imageUrl) return;
        if (src === imageUrl) imageErrorLog(teamName, imageUrl);
        setFailed({ for: imageUrl, urls: [...failedUrls, src] });
      }}
    />
  );

  // No logo: the initials. A lazy logo still far off: the empty square.
  let content: React.ReactNode = initials;
  if (showImage) content = near ? image : null;

  const logoContent = (
    <div ref={boxRef} className={containerClasses} aria-hidden={decorative || undefined}>
      {content}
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
