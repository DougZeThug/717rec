import { Loader2 } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { useRecordBook } from '@/hooks/history/useRecordBook';
import type {
  CareerWinsHolder,
  LeagueRecord,
  PowerScoreHolder,
  RecordBook,
  StreakHolder,
  StreakPart,
  TitlesHolder,
} from '@/utils/history/recordBook';

/**
 * The open League Record Book. Loaded lazily (React.lazy in
 * RecordBookSection), so the History page does not carry it until a reader
 * opens the book, and nothing is read before that. Definitions: the History
 * doc (docs/product-description/history/past-seasons.md).
 */

const LINK_CLASS =
  'hit-area-44 rounded-sm font-semibold text-foreground underline-offset-2 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring';

const STREAK_PART_LABEL: Record<StreakPart, string> = {
  regular: 'regular season',
  playoffs: 'playoffs',
  both: 'regular season into the playoffs',
};

/** The team name, linked to its page by id. Plain text when the team row is gone. */
const HolderName: React.FC<{ teamId: string; teamName: string; hasPage: boolean }> = ({
  teamId,
  teamName,
  hasPage,
}) =>
  hasPage ? (
    <Link to={`/teams/${teamId}`} className={LINK_CLASS}>
      {teamName}
    </Link>
  ) : (
    <span className="font-semibold text-foreground">{teamName}</span>
  );

interface RecordEntryProps {
  title: string;
  /** The record itself, printed large: "8", "34", "87.5". */
  value: string;
  unit: string;
  scope: string;
  children: React.ReactNode;
}

/** One record: title, value, every holder, and what it covers. */
const RecordEntry: React.FC<RecordEntryProps> = ({ title, value, unit, scope, children }) => (
  <li className="px-3 py-3 md:px-6 md:py-4">
    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      {title}
    </h3>
    <p className="mt-1 flex items-baseline gap-1.5">
      <span className="font-bebas text-3xl leading-none tabular-nums text-foreground">{value}</span>
      <span className="text-sm text-muted-foreground">{unit}</span>
    </p>
    <ul className="mt-2 space-y-1.5 text-sm">{children}</ul>
    <p className="mt-2 text-xs text-muted-foreground">{scope}</p>
  </li>
);

/** A record with no holder yet (no titles, no results): one plain line. */
const EmptyRecord: React.FC<{ title: string; text: string }> = ({ title, text }) => (
  <li className="px-3 py-3 md:px-6 md:py-4">
    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      {title}
    </h3>
    <p className="mt-1 text-sm text-muted-foreground">{text}</p>
  </li>
);

const holderKey = (holder: { teamId: string; seasonId?: string }): string =>
  `${holder.teamId}|${holder.seasonId ?? ''}`;

const TitlesRecord: React.FC<{
  record: LeagueRecord<TitlesHolder> | null;
  book: RecordBook;
}> = ({ record, book }) => {
  const title = 'Most championships';
  if (!record) return <EmptyRecord title={title} text="No champion recorded yet." />;
  const { firstSeasonName, latestSeasonName } = book.coverage;
  return (
    <RecordEntry
      title={title}
      value={String(record.value)}
      unit={record.value === 1 ? 'title' : 'titles'}
      scope={`Every season, ${firstSeasonName ?? ''} to ${latestSeasonName ?? ''}. Each title is listed in the team's Playoff History.`}
    >
      {record.holders.map((holder) => (
        <li key={holderKey(holder)}>
          <HolderName {...holder} />
          <span className="text-muted-foreground">
            {holder.firstSeasonName === holder.latestSeasonName
              ? ` · ${holder.firstSeasonName}`
              : ` · ${holder.firstSeasonName} to ${holder.latestSeasonName}`}
          </span>
        </li>
      ))}
    </RecordEntry>
  );
};

const CareerWinsRecord: React.FC<{
  record: LeagueRecord<CareerWinsHolder> | null;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}> = ({ record, loading, failed, onRetry }) => {
  const title = 'Most career match wins';
  if (loading) return <EmptyRecord title={title} text="Loading career wins..." />;
  if (failed) {
    return (
      <li className="px-3 py-3 md:px-6 md:py-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">Career wins did not load.</p>
        <Button variant="outline" size="sm" className="mt-2 min-h-11" onClick={onRetry}>
          Try again
        </Button>
      </li>
    );
  }
  if (!record) return <EmptyRecord title={title} text="No match won yet." />;
  return (
    <RecordEntry
      title={title}
      value={String(record.value)}
      unit={record.value === 1 ? 'win' : 'wins'}
      scope="Every season, regular season and playoffs. Hidden teams count. The same numbers as the team page's career record."
    >
      {record.holders.map((holder) => (
        <li key={holderKey(holder)}>
          <HolderName {...holder} />
          <span className="text-muted-foreground">
            {` · ${record.value}–${holder.losses} career`}
          </span>
        </li>
      ))}
    </RecordEntry>
  );
};

const StreakRecord: React.FC<{
  record: LeagueRecord<StreakHolder> | null;
  book: RecordBook;
}> = ({ record, book }) => {
  const title = 'Longest winning streak in one season';
  if (!record) return <EmptyRecord title={title} text="No match results yet." />;
  return (
    <RecordEntry
      title={title}
      value={String(record.value)}
      unit={record.value === 1 ? 'win in a row' : 'wins in a row'}
      scope={`Match wins in a row inside one season: the regular season by date, then the playoffs. A tie or a bye does not count and does not end a run. When a win and a loss share one recorded time, their order is unknown, so the run breaks there. From ${book.coverage.streakFirstSeasonName ?? 'the first season with results'}.`}
    >
      {record.holders.map((holder) => (
        <li key={holderKey(holder)}>
          <HolderName {...holder} />
          <span className="text-muted-foreground">
            {` · ${holder.seasonName}, ${STREAK_PART_LABEL[holder.part]}`}
          </span>
          {holder.part !== 'regular' && (
            <>
              <span className="text-muted-foreground"> · </span>
              <Link
                to={`/playoffs?season=${holder.seasonId}`}
                className={LINK_CLASS}
                aria-label={`${holder.seasonName} playoffs`}
              >
                Playoffs
              </Link>
            </>
          )}
        </li>
      ))}
    </RecordEntry>
  );
};

const PowerScoreRecord: React.FC<{ record: LeagueRecord<PowerScoreHolder> | null }> = ({
  record,
}) => {
  const title = 'Highest season Power Score';
  if (!record) return <EmptyRecord title={title} text="No completed season yet." />;
  return (
    <RecordEntry
      title={title}
      value={(record.value * 100).toFixed(1)}
      unit="under current weights"
      scope="The stored score of one team in one completed season. A change to the Power Score weights recalculates every season, so this record can move. Check it in that season's recap below."
    >
      {record.holders.map((holder) => (
        <li key={holderKey(holder)}>
          <HolderName {...holder} />
          <span className="text-muted-foreground">
            {` · ${holder.seasonName}, ${holder.wins}–${holder.losses}`}
          </span>
        </li>
      ))}
    </RecordEntry>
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

  return (
    <ol className="divide-y divide-border">
      <TitlesRecord record={book.titles} book={book} />
      <CareerWinsRecord
        record={book.careerWins}
        loading={careerLoading}
        failed={careerError}
        onRetry={refetch}
      />
      <StreakRecord record={book.streak} book={book} />
      <PowerScoreRecord record={book.powerScore} />
    </ol>
  );
};

export default RecordBookBody;
