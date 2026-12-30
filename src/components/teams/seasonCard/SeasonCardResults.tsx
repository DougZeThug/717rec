import { ChevronDown } from 'lucide-react';
import React, { useEffect, useId, useState } from 'react';
import { Link, useLocation } from 'react-router';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { cn } from '@/lib/utils';
import { readEntryNote, writeEntryNote } from '@/utils/historyEntry';
import type { NamedMatch } from '@/utils/seasonCard/buildSeasonCard';
import type { CardPresentation, ResultRow } from '@/utils/seasonCard/presentCard';

const Marks: React.FC<{ matches: NamedMatch[]; marked: string[] }> = ({ matches, marked }) => (
  <span className="flex flex-wrap gap-2">
    {matches.map(({ id, result }) => (
      <span
        key={id}
        className={cn(
          'paper-mono grid size-7.5 place-items-center rounded-full border border-paper-ink text-sm',
          result === 'W' && 'bg-paper-ink text-paper-cream',
          marked.includes(id) &&
            'border-2 text-paper-ink outline-2 outline-offset-2 outline-paper-orange',
          marked.includes(id) && result === 'W' && 'bg-paper-orange'
        )}
      >
        {result}
      </span>
    ))}
  </span>
);

/** The whole season in order, with a ring on the matches of the headline. */
const ResultStrip: React.FC<{ strip: NonNullable<CardPresentation['strip']> }> = ({
  strip: { regular, playoffs, marked, spoken },
}) => (
  <div>
    <p className="sr-only">{spoken}</p>
    <div aria-hidden="true" className="space-y-3">
      <Marks matches={regular} marked={marked} />
      {playoffs.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="paper-mono text-xs">Playoffs</span>
          <Marks matches={playoffs} marked={marked} />
        </div>
      )}
    </div>
  </div>
);

const RowBody: React.FC<{ row: ResultRow }> = ({ row }) => (
  <>
    <span className="sr-only">{row.spoken}</span>
    <span aria-hidden="true" className="flex min-h-11 flex-wrap items-center gap-x-3">
      {row.isNamed && (
        <TeamLogo
          imageUrl={row.opponentLogoUrl}
          teamName={row.opponentName}
          size="sm"
          decorative
          // The card is cream or navy in both themes: the initials take its ink.
          className="bg-current/15 text-inherit"
        />
      )}
      {/* With very large text the parts stack, so a name keeps whole words. */}
      <span className="min-w-[min(100%,6rem)] flex-1 space-y-0.5">
        {/* The seed stands over the name it belongs to, so a short name keeps one line. */}
        {(row.round || row.seed) && (
          <span className="paper-mono block text-xs">
            {row.round}
            {row.round && row.seed && ' '}
            {row.seed && <span className="whitespace-nowrap">{row.seed}</span>}
          </span>
        )}
        <span className="block text-sm font-semibold leading-tight [overflow-wrap:anywhere]">
          <span className={cn(row.href && 'underline underline-offset-2')}>{row.opponentName}</span>
        </span>
      </span>
      {/* The side of the card's own team: what it did, never the opponent. */}
      <span className="max-w-full shrink-0 text-right">
        <span className="flex flex-wrap items-center justify-end gap-x-2">
          <span className="text-sm">{row.verb}</span>
          {row.score && (
            <span
              className={cn(
                'paper-display text-[32px] tabular-nums',
                row.isDecider && 'paper-ink bg-paper-orange px-2 py-0.5 text-paper-ink'
              )}
            >
              {row.score}
            </span>
          )}
        </span>
        {row.prize && <span className="block text-xs leading-tight">{row.prize}</span>}
      </span>
    </span>
  </>
);

/**
 * Only the matches of the headline: the round, the opponent, the score and what
 * it did. A line links to that match in the list of the two teams.
 */
const ScoreLedger: React.FC<{ rows: ResultRow[]; labelledBy?: string }> = ({
  rows,
  labelledBy,
}) => (
  <ul
    aria-labelledby={labelledBy}
    className="divide-y divide-current/30 border-y border-current/30"
  >
    {rows.map((row) => (
      <li key={row.id}>
        {row.href ? (
          <Link
            to={row.href}
            className="block py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current"
          >
            <RowBody row={row} />
          </Link>
        ) : (
          <div className="py-2">
            <RowBody row={row} />
          </div>
        )}
      </li>
    ))}
  </ul>
);

/** On the history entry: the list the reader had open, so Back finds its links again. */
const OPEN_PROOF_NOTE = 'openCardProof';

/**
 * The matches behind a pattern, one press away. Closed at first: the marks above
 * it tell the story, and this is for the reader who asks "who did we beat?".
 */
const Proof: React.FC<{ proof: NonNullable<CardPresentation['proof']> }> = ({
  proof: { label, parts },
}) => {
  const id = useId();
  const { key } = useLocation();
  const [isOpen, setIsOpen] = useState(() => readEntryNote(OPEN_PROOF_NOTE) === label);
  // Again for each new entry key: a page that tidies its address drops the note.
  useEffect(() => {
    const note = isOpen ? label : undefined;
    if (readEntryNote(OPEN_PROOF_NOTE) !== note) writeEntryNote(OPEN_PROOF_NOTE, note);
  }, [isOpen, label, key]);
  return (
    <div>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setIsOpen(!isOpen)}
        className="paper-mono inline-flex min-h-11 items-center gap-2 text-left text-xs underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
      >
        {label}
        <ChevronDown aria-hidden="true" className={cn('size-4 shrink-0', isOpen && 'rotate-180')} />
      </button>
      <div id={id} hidden={!isOpen} className="space-y-4">
        {isOpen &&
          parts.map(({ title, rows }, index) => (
            <div key={title ?? label} className="space-y-1">
              {title && (
                <p id={`${id}-${index}`} className="paper-mono text-xs font-bold">
                  {title}
                </p>
              )}
              <ScoreLedger rows={rows} labelledBy={title ? `${id}-${index}` : undefined} />
            </div>
          ))}
      </div>
    </div>
  );
};

/** The results behind the headline. With no match to draw there is nothing. */
const SeasonCardResults: React.FC<{ shown: CardPresentation }> = ({
  shown: { strip, rows, proof, number },
}) => {
  if (strip) {
    return (
      <>
        <ResultStrip strip={strip} />
        {number && <p className="paper-mono text-xs">{number}</p>}
        {/* Another story starts closed. */}
        {proof && <Proof key={proof.label} proof={proof} />}
      </>
    );
  }
  return rows.length > 0 ? <ScoreLedger rows={rows} /> : null;
};

export default SeasonCardResults;
