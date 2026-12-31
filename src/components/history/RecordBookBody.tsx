import { ChevronDown, Loader2 } from 'lucide-react';
import React, { useId, useState } from 'react';
import { Link } from 'react-router';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { Button } from '@/components/ui/button';
import { useRecordBook } from '@/hooks/history/useRecordBook';
import { cn } from '@/lib/utils';
import { rangeText } from '@/utils/career/careerReview';
import { formatDatelineDay } from '@/utils/dateline';
import type {
  CareerWinsHolder,
  LeagueRecord,
  PowerScoreHolder,
  RecordBook,
  StreakHolder,
  StreakPart,
  TitlesHolder,
} from '@/utils/history/recordBook';
import { historySeasonHref } from '@/utils/historyLinks';
import { confirmLeavingClick } from '@/utils/unsavedChanges';

/**
 * The open League Record Book. Loaded lazily (React.lazy in
 * RecordBookSection), so the History page does not carry it until a reader
 * opens the book, and nothing is read before that. Definitions: the History
 * doc (docs/product-description/history/past-seasons.md).
 *
 * Each record reads in one order: what it is, the record in words, the
 * holder (mark and name), the season or scope, then one link to check it.
 * How each one is counted sits in one closed "How this is counted" at the foot.
 */

// --ring is the paper orange on the paper page, so this is the paper focus mark.
const FOCUS_CLASS = 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring';

const LINK_CLASS = cn(
  'hit-area-44 rounded-sm font-semibold text-foreground underline-offset-2 hover:underline',
  FOCUS_CLASS
);

/** The thin ink rule above every entry but the first. */
const RULED = 'border-t paper-rule';

const STREAK_PART_LABEL: Record<StreakPart, string> = {
  regular: 'regular season',
  playoffs: 'playoffs',
  both: 'regular season into the playoffs',
};

/** "8 titles", "1 title". */
const count = (value: number, one: string, many: string): string =>
  `${value} ${value === 1 ? one : many}`;

/** The team name, linked to its page by id. Plain text when the team row is gone. */
const HolderName: React.FC<{ teamId: string; teamName: string; hasPage: boolean }> = ({
  teamId,
  teamName,
  hasPage,
}) =>
  hasPage ? (
    <Link to={`/teams/${teamId}`} onClick={confirmLeavingClick} className={LINK_CLASS}>
      {teamName}
    </Link>
  ) : (
    <span className="font-semibold text-foreground">{teamName}</span>
  );

/**
 * The one link that checks a record: the place where the same number is
 * printed. The visible words sit inside the spoken name, so a voice command
 * that names them still finds the link.
 */
const EvidenceLink: React.FC<{ to: string; label: string; text: string }> = ({
  to,
  label,
  text,
}) => (
  <Link
    to={to}
    // A season on this same page loses no unsaved edit, so it does not ask.
    onClick={to.startsWith('/history') ? undefined : confirmLeavingClick}
    className={LINK_CLASS}
    aria-label={label}
  >
    {text} <span aria-hidden="true">→</span>
  </Link>
);

/** The holder's season on the History page, where its recap prints the same figures. */
const SeasonRecapLink: React.FC<{ seasonId: string; seasonName: string }> = ({
  seasonId,
  seasonName,
}) => (
  <EvidenceLink
    to={historySeasonHref(seasonId)}
    label={`${seasonName} season recap`}
    text="Season recap"
  />
);

/** The holder's Career section on its team page: titles and the career record. */
const CareerLink: React.FC<{ holder: TitlesHolder | CareerWinsHolder; text: string }> = ({
  holder,
  text,
}) =>
  holder.hasPage ? (
    <EvidenceLink
      to={`/teams/${holder.teamId}#career`}
      label={`${holder.teamName} ${text.toLowerCase()}`}
      text={text}
    />
  ) : null;

/**
 * One holder: the square mark (hidden from screen readers, so the name is
 * read once), the name, this holder's season or scope, and its one evidence
 * link when there is one.
 */
const Holder: React.FC<{
  holder: TitlesHolder | CareerWinsHolder | StreakHolder | PowerScoreHolder;
  detail: string;
  evidence?: React.ReactNode;
}> = ({ holder, detail, evidence }) => (
  <li className="flex items-start gap-2.5">
    <TeamLogo imageUrl={holder.logoUrl} teamName={holder.teamName} size="sm" decorative />
    <div className="min-w-0 text-sm leading-tight">
      <p className="break-words">
        <HolderName {...holder} />
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p>
      {/* mt-2.5 keeps this link's 44px tap area clear of the name's. */}
      {evidence && <div className="mt-2.5 text-xs">{evidence}</div>}
    </div>
  </li>
);

/** Where an entry sits: the lead row (full width on a wide screen) or one of three columns. */
type Place = 'lead' | 'first' | 'column';

const PLACE_CLASS: Record<Place, string> = {
  // justify-start: on a wide screen the holder sits right after the value, not
  // at the far edge of the row.
  lead: 'lg:col-span-3 lg:flex lg:items-end lg:justify-start lg:gap-12',
  first: RULED,
  column: cn(RULED, 'lg:border-l'),
};

const Kicker: React.FC<{ title: string }> = ({ title }) => (
  <h3 className="paper-caps text-xs font-semibold uppercase tracking-wider text-foreground">
    {title}
  </h3>
);

interface RecordEntryProps {
  place: Place;
  title: string;
  /** The record in words, printed large: "8 titles", "15 straight wins". */
  value: string;
  /** Read with the value: "Under current weights". */
  qualifier?: string;
  children: React.ReactNode;
}

/** One record: kicker, value, every holder with its season or scope. */
const RecordEntry: React.FC<RecordEntryProps> = ({ place, title, value, qualifier, children }) => (
  <li className={cn('px-3 py-4 md:px-6 lg:py-5', PLACE_CLASS[place])}>
    <div>
      <Kicker title={title} />
      <p
        className={cn(
          'paper-display mt-2 text-3xl tabular-nums text-foreground',
          place === 'lead' && 'lg:text-5xl'
        )}
      >
        {value}
      </p>
      {qualifier && <p className="mt-1.5 text-xs text-muted-foreground">{qualifier}</p>}
    </div>
    <ul className={cn('mt-3 space-y-4', place === 'lead' && 'lg:mt-0')}>{children}</ul>
  </li>
);

/** A record with no holder yet, still loading, or failed: one plain line. */
const EmptyRecord: React.FC<{
  place: Place;
  title: string;
  text: string;
  children?: React.ReactNode;
}> = ({ place, title, text, children }) => (
  <li className={cn('px-3 py-4 md:px-6 lg:py-5', PLACE_CLASS[place])}>
    <div>
      <Kicker title={title} />
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      {children}
    </div>
  </li>
);

const holderKey = (holder: { teamId: string; seasonId?: string }): string =>
  `${holder.teamId}|${holder.seasonId ?? ''}`;

/** In the place of a holder that nobody can name now. */
const IN_REVIEW = 'Under review. A result changed after its season closed.';

const TitlesRecord: React.FC<{
  record: LeagueRecord<TitlesHolder> | null;
  isInReview: boolean;
}> = ({ record, isInReview }) => {
  const title = 'Most championships';
  if (!record) {
    const text = isInReview ? IN_REVIEW : 'No champion recorded yet.';
    return <EmptyRecord place="lead" title={title} text={text} />;
  }
  const { value: low, mostValue: high } = record;
  const value = high ? `${rangeText({ low, high })} titles` : count(low, 'title', 'titles');
  return (
    <RecordEntry place="lead" title={title} value={value}>
      {record.holders.map((holder) => (
        <Holder
          key={holderKey(holder)}
          holder={holder}
          detail={
            holder.firstSeasonName === holder.latestSeasonName
              ? holder.firstSeasonName
              : `${holder.firstSeasonName} to ${holder.latestSeasonName}`
          }
          evidence={<CareerLink holder={holder} text="Playoff History" />}
        />
      ))}
    </RecordEntry>
  );
};

const CareerWinsRecord: React.FC<{
  record: LeagueRecord<CareerWinsHolder> | null;
  isInReview: boolean;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}> = ({ record, isInReview, loading, failed, onRetry }) => {
  const title = 'Most career match wins';
  if (loading) return <EmptyRecord place="first" title={title} text="Loading career wins..." />;
  if (failed) {
    return (
      <EmptyRecord place="first" title={title} text="Career wins did not load.">
        <Button variant="outline" size="sm" className="mt-2 min-h-11" onClick={onRetry}>
          Try again
        </Button>
      </EmptyRecord>
    );
  }
  if (!record) {
    const text = isInReview ? IN_REVIEW : 'No match won yet.';
    return <EmptyRecord place="first" title={title} text={text} />;
  }
  return (
    <RecordEntry place="first" title={title} value={count(record.value, 'win', 'wins')}>
      {record.holders.map((holder) => (
        <Holder
          key={holderKey(holder)}
          holder={holder}
          detail={`${record.value}–${holder.losses} career`}
          evidence={<CareerLink holder={holder} text="Career record" />}
        />
      ))}
    </RecordEntry>
  );
};

/**
 * The streak's proof: a button that opens the holder's whole season, every
 * match in the order the record counted it, with the record run in bold and
 * ruled in orange (and named for screen readers). Built from the matches the
 * book already read, so it always agrees with the number above it.
 */
const StreakGames: React.FC<{ holder: StreakHolder }> = ({ holder }) => {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const whose = `${holder.teamName}, ${holder.seasonName}`;
  const text = `See the season (${count(holder.games.length, 'match', 'matches')})`;

  return (
    <>
      {/* The spoken name starts with the visible words, then says whose season. */}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${text}, ${whose}`}
        onClick={() => setOpen((value) => !value)}
        className={cn(LINK_CLASS, 'inline-flex items-center gap-1')}
      >
        {text}
        <ChevronDown
          aria-hidden="true"
          className={cn('size-3.5 transition-transform duration-200', open && 'rotate-180')}
        />
      </button>
      <ol id={listId} hidden={!open} aria-label={`${whose}, every match in order`} className="mt-2">
        {holder.games.map((game) => (
          <li
            key={game.matchId}
            className={cn(
              'flex gap-2 py-0.5 pl-1.5 border-l-2 tabular-nums',
              game.inRun
                ? 'border-primary font-semibold text-foreground'
                : 'border-transparent text-muted-foreground'
            )}
          >
            {/* The day without its weekday ("08.20.26"): a narrow column leaves room for the name. */}
            <span className="w-16 shrink-0">
              {game.playoff ? 'Playoffs' : formatDatelineDay(game.date ?? '')?.slice(4)}
            </span>
            <span className="w-3 shrink-0" aria-hidden="true">
              {game.won ? 'W' : 'L'}
            </span>
            {/* "vs" is its own column, so a long name wraps between its words. */}
            <span className="shrink-0">
              <span className="sr-only">{game.won ? 'Won ' : 'Lost '}</span>
              {'vs '}
            </span>
            <span className="min-w-0 break-words">
              {game.opponentName}
              {game.inRun && <span className="sr-only">, in the run</span>}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
};

const StreakRecord: React.FC<{ record: LeagueRecord<StreakHolder> | null }> = ({ record }) => {
  const title = 'Longest winning streak in one season';
  if (!record) return <EmptyRecord place="column" title={title} text="No match results yet." />;
  return (
    <RecordEntry
      place="column"
      title={title}
      value={count(record.value, 'straight win', 'straight wins')}
    >
      {record.holders.map((holder) => (
        <Holder
          key={holderKey(holder)}
          holder={holder}
          detail={`${holder.seasonName} · ${STREAK_PART_LABEL[holder.part]}`}
          evidence={<StreakGames holder={holder} />}
        />
      ))}
    </RecordEntry>
  );
};

const PowerScoreRecord: React.FC<{
  record: LeagueRecord<PowerScoreHolder> | null;
  isInReview: boolean;
}> = ({ record, isInReview }) => {
  const title = 'Highest season Power Score';
  if (!record) {
    const text = isInReview ? IN_REVIEW : 'No completed season yet.';
    return <EmptyRecord place="column" title={title} text={text} />;
  }
  return (
    <RecordEntry
      place="column"
      title={title}
      value={`${(record.value * 100).toFixed(1)} Power Score`}
      qualifier="Under current weights · completed seasons only"
    >
      {record.holders.map((holder) => (
        <Holder
          key={holderKey(holder)}
          holder={holder}
          detail={`${holder.seasonName} · ${holder.wins}–${holder.losses}`}
          evidence={<SeasonRecapLink seasonId={holder.seasonId} seasonName={holder.seasonName} />}
        />
      ))}
    </RecordEntry>
  );
};

/** "Across 10 completed seasons: Spring 2025 to Fall 2026." Null before any season. */
const coverageLine = (coverage: RecordBook['coverage']): string | null => {
  const { seasonCount, completedSeasonCount, firstSeasonName, latestSeasonName } = coverage;
  if (seasonCount === 0) return null;
  const seasons =
    seasonCount === completedSeasonCount
      ? count(seasonCount, 'completed season', 'completed seasons')
      : `${count(seasonCount, 'season', 'seasons')}, ${completedSeasonCount} completed`;
  if (!firstSeasonName || !latestSeasonName) return `Across ${seasons}.`;
  const range =
    firstSeasonName === latestSeasonName
      ? firstSeasonName
      : `${firstSeasonName} to ${latestSeasonName}`;
  return `Across ${seasons}: ${range}.`;
};

/** How each record is counted: one closed panel at the foot, not in the reading path. */
const HowCounted: React.FC<{ book: RecordBook }> = ({ book }) => {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className={cn(RULED, 'px-3 md:px-6')}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'flex min-h-11 w-full items-center justify-between gap-3 rounded-sm text-left text-sm font-semibold text-foreground',
          FOCUS_CLASS
        )}
      >
        How this is counted
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform duration-200',
            open && 'rotate-180'
          )}
        />
      </button>
      <dl id={panelId} hidden={!open} className="space-y-3 pb-4 text-sm">
        <div>
          <dt className="font-semibold text-foreground">Most championships</dt>
          <dd className="text-muted-foreground">
            The champion mark on each team&apos;s season row, the same count as the team page&apos;s
            Championships. Every season counts, Hidden teams too. Each title is listed in the
            team&apos;s Playoff History.
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-foreground">Most career match wins</dt>
          <dd className="text-muted-foreground">
            Every season, regular season and playoffs. Hidden teams count. The same numbers as the
            team page&apos;s career record.
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-foreground">Longest winning streak in one season</dt>
          <dd className="text-muted-foreground">
            Match wins in a row inside one season: the regular season by date, then the playoffs in
            bracket order (play-in, winners, losers, finals). A tie or a bye does not count and does
            not end a run. When a win and a loss share one recorded time, their order is unknown, so
            the run breaks there. From{' '}
            {book.coverage.streakFirstSeasonName ?? 'the first season with results'}.
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-foreground">Highest season Power Score</dt>
          <dd className="text-muted-foreground">
            The stored score of one team in one completed season. Saving new Power Score weights
            recalculates every season, so this record can move. Check it in that season&apos;s recap
            (the Season recap link).
          </dd>
        </div>
      </dl>
    </div>
  );
};

const RecordBookBody: React.FC = () => {
  const { book, isLoading, isError, careerLoading, careerError, refetch } = useRecordBook(true);

  if (isLoading) {
    return (
      <div role="status" className="flex items-center gap-2 px-3 py-4 md:px-6 text-sm">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Loading records...
      </div>
    );
  }

  if (isError || !book) {
    return (
      <div className="px-3 py-4 md:px-6 text-sm">
        <p className="text-muted-foreground">The record book did not load.</p>
        <Button variant="outline" size="sm" className="mt-2 min-h-11" onClick={refetch}>
          Try again
        </Button>
      </div>
    );
  }

  const coverage = coverageLine(book.coverage);

  return (
    <>
      {coverage && <p className="px-3 pt-3 md:px-6 text-xs text-muted-foreground">{coverage}</p>}
      <ol className="lg:grid lg:grid-cols-3">
        <TitlesRecord record={book.titles} isInReview={book.isTitlesInReview} />
        <CareerWinsRecord
          record={book.careerWins}
          isInReview={book.isCareerWinsInReview}
          loading={careerLoading}
          failed={careerError}
          onRetry={refetch}
        />
        <StreakRecord record={book.streak} />
        <PowerScoreRecord record={book.powerScore} isInReview={book.isPowerScoreInReview} />
      </ol>
      <HowCounted book={book} />
    </>
  );
};

export default RecordBookBody;
