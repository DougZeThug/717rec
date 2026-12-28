import React from 'react';

import { TeamLogo } from '@/components/ui/team/TeamLogo';
import { cn } from '@/lib/utils';
import type { NamedMatch, SeasonCard, SeasonCardOption } from '@/utils/seasonCard/buildSeasonCard';
import { patternInWords } from '@/utils/seasonCard/cardText';

const Marks: React.FC<{ matches: NamedMatch[]; marked: string[] }> = ({ matches, marked }) => (
  <span className="flex flex-wrap gap-1.5">
    {matches.map(({ id, result }) => (
      <span
        key={id}
        className={cn(
          'paper-mono grid size-[26px] place-items-center rounded-full border border-paper-ink text-xs',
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
const ResultStrip: React.FC<{ matches: NamedMatch[]; marked: string[] }> = ({
  matches,
  marked,
}) => {
  const playoffs = matches.filter((match) => match.playoff);
  return (
    <div>
      <p className="sr-only">{patternInWords(matches, marked)}</p>
      <div aria-hidden="true" className="space-y-3">
        <Marks matches={matches.filter((match) => !match.playoff)} marked={marked} />
        {playoffs.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="paper-mono text-xs">Playoffs</span>
            <Marks matches={playoffs} marked={marked} />
          </div>
        )}
      </div>
    </div>
  );
};

/** Only the matches of the headline, each with its score. */
const ScoreLedger: React.FC<{ matches: NamedMatch[] }> = ({ matches }) => (
  <ul className="divide-y divide-current/30 border-y border-current/30">
    {matches.map(({ id, result, opponentName, opponentLogoUrl, games }) => (
      <li key={id} className="flex min-h-11 items-center gap-3 py-1.5">
        {opponentName && (
          <TeamLogo imageUrl={opponentLogoUrl} teamName={opponentName} size="sm" decorative />
        )}
        <span className="min-w-0 flex-1 text-sm font-semibold leading-tight [overflow-wrap:anywhere]">
          {opponentName ?? 'Another team'}
        </span>
        <span className="paper-display text-2xl tabular-nums">
          <span className="sr-only">{result === 'W' ? 'won ' : 'did not win '}</span>
          {games ? `${games[0]}–${games[1]}` : result}
        </span>
      </li>
    ))}
  </ul>
);

/** The results behind the headline. A treatment with no match to draw is left out. */
const SeasonCardResults: React.FC<{ card: SeasonCard; option: SeasonCardOption }> = ({
  card,
  option,
}) => {
  if (option.treatment === 'strip') {
    return card.matches.length > 0 ? (
      <ResultStrip matches={card.matches} marked={option.matchIds} />
    ) : null;
  }
  const told = card.matches.filter((match) => option.matchIds.includes(match.id));
  return told.length > 0 ? <ScoreLedger matches={told} /> : null;
};

export default SeasonCardResults;
