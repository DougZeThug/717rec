import { Link } from 'react-router';

import { useRecordBookSource } from '@/hooks/history/useRecordBookSource';
import { compareMatchesHref } from '@/utils/compareLinks';
import { formatSpokenDay } from '@/utils/dateline';
import { isHiddenDivisionName } from '@/utils/divisions/realDivisionOverrides';
import type { RecordBookSource, RecordRegularMatch } from '@/utils/history/recordBook';
import { leagueNightKey } from '@/utils/leagueNight';

const result = ({ games, team1Id, team2Id, winnerId }: RecordRegularMatch) => {
  const [a, b] = games ?? [];
  if (a != null && b != null && a >= 0 && b >= 0 && a + b > 0) {
    const leader = a > b ? team1Id : team2Id;
    if ((a === b ? null : leader) === winnerId) return a + '–' + b;
  }
  if (winnerId === null) return 'Tie';
  return winnerId === team1Id ? 'W–L' : 'L–W';
};

const nightResults = (source: RecordBookSource, seasonId: string, date: string) => {
  const field = new Set(
    source.seasonStats
      .filter(
        (s) => s.seasonId === seasonId && s.divisionName && !isHiddenDivisionName(s.divisionName)
      )
      .map((s) => s.teamId)
  );
  const teams = new Map(source.teams.filter((t) => field.has(t.id)).map((t) => [t.id, t.name]));
  return source.regularMatches
    .filter((m) => m.seasonId === seasonId && leagueNightKey(m.date) === date)
    .sort((a, b) => Date.parse(a.date ?? '') - Date.parse(b.date ?? ''))
    .flatMap((m) => {
      const { team1Id: a, team2Id: b, winnerId } = m;
      if (
        !a ||
        !b ||
        a === b ||
        !teams.get(a) ||
        !teams.get(b) ||
        (winnerId && winnerId !== a && winnerId !== b)
      )
        return [];
      return [
        <li key={m.id} className="border-t border-current/20">
          <Link
            to={compareMatchesHref(a, b)}
            className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 min-h-11 py-1 hover:underline"
          >
            <span className="break-words text-right">{teams.get(a)}</span>
            <strong className="paper-mono tabular-nums">{result(m)}</strong>
            <span className="break-words">{teams.get(b)}</span>
            <span className="sr-only">Open match log</span>
          </Link>
        </li>,
      ];
    });
};

/** A dated Schedule link keeps that night's results ahead of the full recap. */
export const LinkedNight = ({ seasonId, date }: { seasonId: string; date: string }) => {
  const { data, isLoading, isError, refetch } = useRecordBookSource(true);
  const results = data ? nightResults(data, seasonId, date) : [];
  return (
    <section className="border-y border-current px-3 py-3 text-sm md:px-6">
      <h4 className="paper-display mb-2 text-xl">{formatSpokenDay(date)}</h4>
      {isLoading && <p role="status">Loading results…</p>}
      {isError && (
        <button className="min-h-11 underline" type="button" onClick={() => void refetch()}>
          Couldn’t load results. Try again
        </button>
      )}
      {!isLoading &&
        !isError &&
        (results.length ? (
          <ul>{results}</ul>
        ) : (
          <p>No regular-season results listed for this night.</p>
        ))}
    </section>
  );
};
