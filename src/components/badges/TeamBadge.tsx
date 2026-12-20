import React, { useRef, useState } from 'react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useIsMobile } from '@/hooks/useMobile';
import { cn } from '@/lib/utils';
import { BadgeConfig, TeamBadgeEvent } from '@/types/badges';
import { getBadgeConfig } from '@/utils/badgeConfig';

import { PaperBadgeMark } from './PaperBadge';
import SealBracketLink from './SealBracketLink';
import { largeSealName, sealSeasonName } from './sealFacts';

interface TeamBadgeProps {
  badge: TeamBadgeEvent;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  /**
   * Set false where the badge sits inside a link (or another button). A button
   * there would be nested interactive content, which is invalid and breaks both
   * the click and the keyboard. The badge then stays a plain tooltip target
   * with no tab stop.
   */
  interactive?: boolean;
}

// Content of the mobile detail dialog (rendered inside <Dialog>)
const BadgeDialogBody: React.FC<{
  icon: React.ReactNode;
  name: string;
  description: string;
  onCloseAutoFocus: (event: Event) => void;
  /** Under the words: the "View Fall 2026 bracket" link of a placing seal. */
  footer?: React.ReactNode;
}> = ({ icon, name, description, onCloseAutoFocus, footer }) => (
  <DialogContent className="sm:max-w-md" onCloseAutoFocus={onCloseAutoFocus}>
    <DialogHeader className="text-center">
      {icon}
      {/* No bold here: the title keeps the dialog's paper poster weight. */}
      <DialogTitle className="text-lg">{name}</DialogTitle>
      <DialogDescription className="text-sm text-muted-foreground mt-2">
        {description}
      </DialogDescription>
    </DialogHeader>
    {footer}
  </DialogContent>
);

type BadgeSize = NonNullable<TeamBadgeProps['size']>;
type SizeTable = Record<'mobile' | 'desktop', Record<BadgeSize, string>>;

// Size tables, built once. A phone gets bigger badges than a desktop.
const SIZE_CLASSES: SizeTable = {
  mobile: { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-12 text-base' },
  desktop: { sm: 'size-6 text-xs', md: 'size-8 text-sm', lg: 'size-10 text-base' },
};

const pickBySize = (table: SizeTable, size: BadgeSize, isMobile: boolean): string =>
  table[isMobile ? 'mobile' : 'desktop'][size];

// Badge type text -> label. The first match wins, so the order matters.
type LabelTable = ReadonlyArray<readonly [string, string]>;

const PLACEMENT_LABELS: LabelTable = [
  ['champion', 'Champion'],
  ['runner_up', 'Runner-up'],
  ['third_place', 'Third Place'],
];

const findLabel = (badgeType: string, labels: LabelTable): string =>
  labels.find(([key]) => badgeType.includes(key))?.[1] ?? '';

// A championship badge is any badge that has a placement in its type
const isChampionshipType = (badgeType: string): boolean =>
  PLACEMENT_LABELS.some(([key]) => badgeType.includes(key));

/** A text field from the badge metadata, or '' when it is missing. */
const metaText = (badge: TeamBadgeEvent, key: string): string => {
  const meta = (badge.metadata ?? {}) as Record<string, unknown>;
  return typeof meta[key] === 'string' ? meta[key] : '';
};

type BadgeWords = Pick<BadgeConfig, 'name' | 'description'>;

// A placing seal's words: the title names the division and the placing
// ("Competitive Champion"), the line under it the season alone ("Fall 2026"),
// so the dialog does not say the title twice. The season from sealSeasonName
// (the linked season, else the metadata), else the award year. The paper seal
// prints the same facts on its ring, so this is its text version.
const describeChampionship = (badge: TeamBadgeEvent, config: BadgeWords): BadgeWords => {
  const saved = metaText(badge, 'division_name') || metaText(badge, 'division');
  // A saved division can be finer than the badge type ("Intermediate High" on
  // an intermediate title): then the title names it.
  const name =
    saved && !config.name.toLowerCase().includes(saved.toLowerCase())
      ? `${saved} ${findLabel(badge.badge_type, PLACEMENT_LABELS)}`
      : config.name;
  return {
    name,
    description: sealSeasonName(badge) || `${new Date(badge.awarded_at).getFullYear()}`,
  };
};

// A placing seal names its division and season; every other badge keeps its
// own name and plain description.
const describeBadge = (badge: TeamBadgeEvent, config: BadgeWords): BadgeWords =>
  isChampionshipType(badge.badge_type) ? describeChampionship(badge, config) : config;

// Outside a link the badge is a real button on every screen size, so Tab
// reaches it and a press (Enter, Space or a click) opens the detail dialog.
// A phone has no hover, so its button needs no tooltip. Desktop keeps the
// tooltip on hover and shows it on keyboard focus too.
const getBadgeMode = (interactive: boolean, isMobile: boolean) => ({
  opensDialog: interactive,
  showsTooltip: !interactive || !isMobile,
});

interface BadgeClassOptions {
  size: BadgeSize;
  isMobile: boolean;
  opensDialog: boolean;
  className?: string;
}

// The paper look draws its own seal or stamp (no circle, gradient or shadow),
// so the box only sets the size. A large stamp sizes itself, because a word
// stamp is wider than it is tall.
const buildBadgeClassName = ({
  size,
  isMobile,
  opensDialog,
  className,
}: BadgeClassOptions): string =>
  cn(
    'relative inline-flex items-center justify-center',
    size !== 'lg' && pickBySize(SIZE_CLASSES, size, isMobile),
    // No hover grow or press shrink: the paper look keeps the seal still.
    opensDialog ? 'cursor-pointer' : 'cursor-help',
    className
  );

const buildButtonClassName = (badgeClassName: string, isMobile: boolean): string =>
  cn(
    badgeClassName,
    // hit-area-44 grows the tap area to 44px without changing the drawn size. It
    // is phone-only: on desktop the 44px areas of neighbouring badges would
    // overlap and the hover tooltip would open from the gap between them.
    isMobile && 'hit-area-44',
    'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
  );

// The tooltip state, the button and the focus hand-back after the dialog closes.
const useBadgeFocusRestore = () => {
  const [isTooltipOpen, setIsTooltipOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // True while focus goes back to the button after the dialog closes. Radix
  // opens a tooltip on any focus, and that one would stay on screen after a
  // mouse user closes the dialog.
  const restoringFocusRef = useRef(false);

  const handleTooltipOpenChange = (open: boolean) => {
    if (!(open && restoringFocusRef.current)) setIsTooltipOpen(open);
  };

  // Radix hands focus back to a Dialog.Trigger, and this dialog has
  // none, so without this a keyboard user lands on the page top.
  const handleCloseAutoFocus = (event: Event) => {
    event.preventDefault();
    restoringFocusRef.current = true;
    buttonRef.current?.focus();
    restoringFocusRef.current = false;
  };

  return { buttonRef, isTooltipOpen, handleTooltipOpenChange, handleCloseAutoFocus };
};

// Desktop, or inside a link: a tooltip on hover and on keyboard focus
const BadgeTooltip: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  description: string;
  children: React.ReactNode;
}> = ({ open, onOpenChange, name, description, children }) => (
  <TooltipProvider>
    <Tooltip open={open} onOpenChange={onOpenChange}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs">
        <div className="font-semibold">{name}</div>
        <div className="text-gray-300 text-xs mt-1">{description}</div>
      </TooltipContent>
    </Tooltip>
  </TooltipProvider>
);

export const TeamBadge: React.FC<TeamBadgeProps> = ({
  badge,
  size = 'md',
  className,
  interactive = true,
}) => {
  const config = getBadgeConfig(badge.badge_type, badge);
  const isMobile = useIsMobile();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const { buttonRef, isTooltipOpen, handleTooltipOpenChange, handleCloseAutoFocus } =
    useBadgeFocusRestore();

  // One source for the dialog, the tooltip and the button's name.
  const { name, description } = describeBadge(badge, config);
  // Two seals of the same kind read the same to a screen reader without the season.
  // A large seal prints its words, so its name uses those words (label in name).
  const season = sealSeasonName(badge);
  const accessibleName =
    (size === 'lg' && largeSealName(badge)) || (season ? `${name}, ${season}` : name);
  const { opensDialog, showsTooltip } = getBadgeMode(interactive, isMobile);

  const badgeClassName = buildBadgeClassName({ size, isMobile, opensDialog, className });
  const badgeIcon = <PaperBadgeMark badge={badge} large={size === 'lg'} />;
  const dialogIcon = (
    <div className="flex justify-center mb-4">
      <PaperBadgeMark badge={badge} large />
    </div>
  );

  // A real button, so Tab reaches it and Enter or Space opens the dialog.
  const badgeContent = opensDialog ? (
    <button
      ref={buttonRef}
      type="button"
      aria-label={accessibleName}
      aria-haspopup="dialog"
      onClick={() => setIsDialogOpen(true)}
      className={buildButtonClassName(badgeClassName, isMobile)}
    >
      {badgeIcon}
    </button>
  ) : (
    <div className={badgeClassName}>{badgeIcon}</div>
  );

  const dialog = opensDialog && (
    <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
      <BadgeDialogBody
        icon={dialogIcon}
        name={name}
        description={description}
        onCloseAutoFocus={handleCloseAutoFocus}
        footer={
          // A placing seal names a season's bracket; it links there when it can.
          // Its line is the season, so the button names it too.
          isChampionshipType(badge.badge_type) && badge.season_id ? (
            <SealBracketLink
              teamId={badge.team_id}
              seasonId={badge.season_id}
              seasonName={description}
            />
          ) : undefined
        }
      />
    </Dialog>
  );

  // On a phone button the dialog is the only detail view, so it gets no tooltip
  return (
    <>
      {showsTooltip ? (
        <BadgeTooltip
          open={isTooltipOpen}
          onOpenChange={handleTooltipOpenChange}
          name={name}
          description={description}
        >
          {badgeContent}
        </BadgeTooltip>
      ) : (
        badgeContent
      )}
      {dialog}
    </>
  );
};
