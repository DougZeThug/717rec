import React from 'react';
import { Link } from 'react-router';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { cn } from '@/lib/utils';

import type { ArchiveChampion, BracketRowStatus } from './groupArchive';

const STATUS_LABEL: Record<BracketRowStatus, string> = {
  final: 'Final',
  live: 'In progress',
  upcoming: 'Upcoming',
  unfinished: 'Not finished',
  legacy: 'Old format',
};

// --ring is the paper orange on the paper page, so this is the paper focus mark.
const FOCUS = 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring';

const HistoryLink = ({ href }: { href: string }) => (
  <Link
    to={href}
    className={cn(
      'hit-area-44 rounded-sm text-xs font-semibold text-foreground underline underline-offset-2',
      FOCUS
    )}
  >
    Results in History
  </Link>
);

interface ChampionPlaceProps {
  champion?: ArchiveChampion | null;
  incomplete: boolean;
  historyHref: string;
}

/** The champion, or the note that the stored record cannot name one. */
const ChampionPlace = ({ champion, incomplete, historyHref }: ChampionPlaceProps) => (
  <span
    className={cn(
      'col-start-1 row-start-2 flex min-w-0 items-center gap-1.5 text-sm md:col-start-2 md:row-start-1',
      // The note and its link may wrap; a champion's long name wraps in its own span.
      incomplete && 'flex-wrap gap-y-1'
    )}
  >
    {incomplete && (
      <>
        <span className="paper-caps text-xs text-muted-foreground">Bracket record incomplete</span>{' '}
        <HistoryLink href={historyHref} />
      </>
    )}
    {champion && (
      <>
        <TeamLogo
          imageUrl={champion.logoUrl}
          teamName={champion.name}
          size="xs"
          decorative
          loading="lazy"
        />
        <span className="paper-caps text-xs text-muted-foreground">Champion</span>{' '}
        <span className="min-w-0 break-words font-semibold text-foreground">{champion.name}</span>
      </>
    )}
  </span>
);

interface WayInProps {
  legacy: boolean;
  incomplete: boolean;
  historyHref: string;
  label: string;
  detail?: string;
  onOpen: () => void;
}

/**
 * The row's last cell: a legacy bracket points at History, an incomplete one
 * has its own button, and any other row is itself the button, so the cell is
 * just its words.
 */
const WayIn = ({ legacy, incomplete, historyHref, label, detail, onOpen }: WayInProps) => {
  if (legacy) return <HistoryLink href={historyHref} />;
  if (incomplete) {
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-label={`View bracket, ${label}${detail ? `, ${detail}` : ''}`}
        className={cn('hit-area-44 rounded-sm uppercase hover:underline', FOCUS)}
      >
        View bracket <span aria-hidden="true">→</span>
      </button>
    );
  }
  return (
    <>
      View bracket <span aria-hidden="true">→</span>
    </>
  );
};

interface BracketRowProps {
  /** The bracket's public division ("Intermediate") or, in a division card, its name. */
  label: string;
  /**
   * A short line under the label: a format other than double elimination, or
   * in the archive the bracket's title when two rows share a label.
   */
  detail?: string;
  status: BracketRowStatus;
  /**
   * The verified champion, or null for none. Left out (undefined), the row has
   * no champion place at all: the division cards do not show one.
   */
  champion?: ArchiveChampion | null;
  /**
   * The archive only: the season is over, but the stored bracket cannot name
   * its champion. The row says so and points at the season's results in History.
   */
  recordIncomplete?: boolean;
  /** Where "Results in History" goes: the bracket's season on the History page. */
  historyHref?: string;
  /** Opens the bracket. Not used for a legacy bracket: it has nothing to draw. */
  onOpen: () => void;
  className?: string;
}

/**
 * One bracket in a list: the whole row is the one control, at least 44 px
 * tall. Phone: line 1 is the label and the status, line 2 the champion and the
 * way in. From 768 px: one aligned line, label | champion | status | action.
 * A legacy bracket has no bracket to open, so its row is not a button: it
 * points at the saved results on the History page instead. A bracket whose
 * record is incomplete keeps a "View bracket" button of its own and also
 * points at History, so its row is not one button either (a link cannot sit
 * inside a button).
 */
const BracketRow: React.FC<BracketRowProps> = ({
  label,
  detail,
  status,
  champion,
  recordIncomplete = false,
  historyHref = '/history',
  onOpen,
  className,
}) => {
  const hasChampionPlace = champion !== undefined;
  // The bracket of the season being played is the one to open: its way in is orange.
  const inPlay = status === 'live' || status === 'upcoming';
  const legacy = status === 'legacy';
  const incomplete = recordIncomplete && !legacy;
  const rowClass = cn(
    'grid w-full min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2.5 text-left',
    // A fixed action column: "Results in History" is narrower than "View
    // bracket →", and an `auto` column let the status labels drift apart.
    hasChampionPlace
      ? 'md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_7rem_9rem]'
      : 'md:grid-cols-[minmax(0,1fr)_7rem_9rem]',
    className
  );

  // The {' '} between cells are not drawn (grid and flex drop them), but they
  // keep the words apart in the name a screen reader hears.
  const cells = (
    <>
      <span className="min-w-0">
        <span className="paper-bill-name block break-words text-sm font-medium text-foreground">
          {label}
        </span>{' '}
        {detail && <span className="block text-xs text-muted-foreground">{detail}</span>}
      </span>{' '}
      <span
        className={cn(
          'paper-caps justify-self-end text-xs md:justify-self-start',
          hasChampionPlace && 'md:col-start-3',
          inPlay ? 'text-foreground' : 'text-muted-foreground'
        )}
      >
        {STATUS_LABEL[status]}
      </span>{' '}
      {hasChampionPlace && (
        <ChampionPlace champion={champion} incomplete={incomplete} historyHref={historyHref} />
      )}{' '}
      <span
        className={cn(
          'col-start-2 row-start-2 justify-self-end md:row-start-1',
          hasChampionPlace ? 'md:col-start-4' : 'md:col-start-3',
          !legacy && 'paper-caps px-2 py-1 text-xs',
          inPlay && 'bg-paper-orange text-paper-ink'
        )}
      >
        <WayIn
          legacy={legacy}
          incomplete={incomplete}
          historyHref={historyHref}
          label={label}
          detail={detail}
          onOpen={onOpen}
        />
      </span>
    </>
  );

  if (legacy || incomplete) return <div className={rowClass}>{cells}</div>;

  return (
    <button
      type="button"
      onClick={onOpen}
      data-active={inPlay ? 'true' : undefined}
      className={cn(
        rowClass,
        'transition-colors hover:bg-muted/50',
        FOCUS,
        'focus-visible:ring-inset'
      )}
    >
      {cells}
    </button>
  );
};

export default BracketRow;
