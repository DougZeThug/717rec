import { useScrollBehavior } from '@/hooks/usePrefersReducedMotion';
import type { PlayoffBracket, Team } from '@/types/playoffTypes';
import { isHiddenDivisionName } from '@/utils/divisions/realDivisionOverrides';
import { bracketRoundName } from '@/utils/playoffs/roundName';

const groups = ['winners', 'losers', 'finals'];
const types = ['winner-bracket', 'loser-bracket', 'final-group'];

// A team moves from winners to losers at most once, then into the finals.
// A bye and an unused reset slot are never results. Use the same teams as
// the public drawing, without accepting a name or score from the address.
export const TeamBracketPath = ({
  bracket,
  teams,
  teamId,
  target,
}: {
  bracket: PlayoffBracket;
  teams: Team[];
  teamId?: string;
  target: string;
}) => {
  const behavior = useScrollBehavior();
  if (!teamId || bracket.state !== 'completed' || isHiddenDivisionName(bracket.division))
    return null;
  const names = new Map(
    teams.filter((t) => !isHiddenDivisionName(t.divisionName)).map((t) => [t.id, t.name])
  );
  const name = names.get(teamId);
  if (!name) return null;
  const matches = bracket.matches ?? [];
  const counts = groups.map((group) =>
    Math.max(0, ...matches.filter((m) => m.matchType === group).map((m) => m.round))
  );
  const path = matches
    .flatMap((match) => {
      const first = match.team1Id === teamId;
      if (!first && match.team2Id !== teamId) return [];
      const opponentId = first ? match.team2Id : match.team1Id;
      const opponent = opponentId && names.get(opponentId);
      const group = groups.indexOf(match.matchType);
      const own = first ? match.team1Score : match.team2Score;
      const other = first ? match.team2Score : match.team1Score;
      const win = match.winnerId === teamId;
      if (
        !opponent ||
        opponentId === teamId ||
        group < 0 ||
        (!win && match.winnerId !== opponentId) ||
        own == null ||
        other == null ||
        own === other ||
        win !== own > other
      )
        return [];
      const label = bracketRoundName({
        groupType: group === 0 && !counts[1] && !counts[2] ? 'single-bracket' : types[group],
        roundNumber: match.round,
        roundCount: counts[group],
      });
      return [
        {
          id: match.id,
          group,
          round: match.round,
          position: match.position,
          opponent,
          label,
          win,
          own,
          other,
        },
      ];
    })
    .sort((a, b) => a.group - b.group || a.round - b.round || a.position - b.position);
  if (!path.length) return null;

  const jump = () => {
    const drawing = document.getElementById(target);
    drawing?.scrollIntoView({ behavior, block: 'start' });
    drawing?.focus({ preventScroll: true });
  };
  return (
    <>
      <section
        aria-label={name + ' playoff path'}
        className="border-y border-current px-3 py-2 sm:px-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <h3 className="paper-display text-xl break-words">{name}</h3>
          <button
            type="button"
            onClick={jump}
            className="paper-mono min-h-11 text-xs underline underline-offset-4"
          >
            Full bracket ↓
          </button>
        </div>
        <ol>
          {path.map((row, index) => {
            const final =
              index === path.length - 1 && (row.group === 2 || row.label === 'Final Round');
            return (
              <li
                key={row.id}
                className="grid grid-cols-[1fr_auto] items-center gap-x-3 border-t border-current/20 py-2 sm:grid-cols-[12rem_1fr_auto]"
              >
                <span className="paper-mono text-[11px]">{row.label}</span>
                <span className="col-start-1 min-w-0 break-words text-sm sm:col-start-2">
                  {row.opponent}
                </span>
                <strong
                  className={
                    'paper-mono row-span-2 col-start-2 row-start-1 px-2 py-1 tabular-nums sm:col-start-3 sm:row-span-1 ' +
                    (final ? 'bg-paper-orange text-paper-ink' : '')
                  }
                >
                  <span className="sr-only">{row.win ? 'Win' : 'Loss'} </span>
                  <span aria-hidden="true">{row.win ? 'W' : 'L'} </span>
                  {row.own}–{row.other}
                </strong>
              </li>
            );
          })}
        </ol>
      </section>
      <h3 id={target} tabIndex={-1} className="scroll-mt-20 px-3 pt-2 paper-mono text-xs">
        Full bracket
      </h3>
    </>
  );
};
