import { useMemo, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { withOpponent } from '@/hooks/useMyNextMatch';
import { useTeamMembership } from '@/hooks/useTeamMembership';
import type { Match, Team, TeamTimeslot } from '@/types';
import { hasStoredAuthSession } from '@/utils/auth/storedSession';
import { leagueNightKey, leagueTodayKey } from '@/utils/leagueNight';
import { matchInvolvesTeam } from '@/utils/schedule/matchFilters';
import type { NightOutlook } from '@/utils/schedule/nightOutlook';

export interface YourNightInput {
  /** The night on screen, 'yyyy-MM-dd'. */
  nightKey: string;
  /** What it means when that night has no match row. */
  outlook: NightOutlook;
  /** Every match of the season; undefined until they have loaded. */
  matches: Match[] | undefined;
  matchesLoading: boolean;
  /** Every timeslot row of the night, second back-to-back slots included. */
  slots: TeamTimeslot[];
  slotsLoading: boolean;
  /** The slots could not be read: say nothing about a night with no match row. */
  slotsFailed?: boolean;
}

const startOf = (match: Match) => new Date(match.date ?? 0).getTime();

/** The team's matches of the night, by start time. */
const rowsFor = (matches: Match[], nightKey: string, teamId: string) =>
  matches
    .filter((match) => leagueNightKey(match.date) === nightKey && matchInvolvesTeam(match, teamId))
    .sort((a, b) => startOf(a) - startOf(b))
    .map((match) => withOpponent(match, teamId));

/** Too early to say that the team has no match: what would tell is still loading. */
const isNightLoading = ({ nightKey, matchesLoading, slotsLoading }: YourNightInput): boolean =>
  matchesLoading || (slotsLoading && nightKey >= leagueTodayKey());

const teamInfo = (id: string, team: Team | undefined) => ({
  id,
  name: team?.name || 'My Team',
  logoUrl: team?.logoUrl || team?.imageUrl || null,
});

/** Where the opponents of the slots are. Nothing when the page does not know. */
const OPPONENT_LINE: Partial<Record<NightOutlook, string>> = {
  toCome: ' Opponent not posted yet.',
  bracket: ' See the Playoffs page for your opponent.',
};

/** The line for a night with no match row for the team. Null: say nothing. */
const messageFor = (
  { nightKey, outlook, matches, slots, slotsFailed }: YourNightInput,
  teamId: string
): string | null => {
  if (!matches || slotsFailed) return null;
  const nightHasMatches = matches.some((match) => leagueNightKey(match.date) === nightKey);
  // Slots alone say who does not play only while the match-ups are to come: in
  // the playoffs a team can be in the bracket without a slot.
  const saysNone = nightHasMatches || (outlook === 'toCome' && slots.length > 0);
  const none = saysNone ? 'No match this night.' : null;
  if (nightKey < leagueTodayKey()) return nightHasMatches ? none : null;

  const mine = new Set<string>();
  for (const slot of slots) if (slot.team_id === teamId) mine.add(slot.timeslot);
  const times = [...mine]
    .filter((time) => time && time !== 'BYE')
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (times.length > 0) {
    const opponent = OPPONENT_LINE[outlook] ?? '';
    return `Your ${times.length === 1 ? 'slot' : 'slots'}: ${times.join(', ')}.${opponent}`;
  }
  return mine.has('BYE') ? 'Bye this week.' : none;
};

/**
 * The signed-in member's own part of one league night: their matches by start
 * time, or one line when there are none. Null for anyone without an approved
 * team, and for a night with nothing to say. It reads nothing itself: the
 * matches, the slots and the membership are already on the page.
 */
export const useYourNight = (input: YourNightInput) => {
  const { user, authInitialized } = useAuth();
  // Read once, on the first render, as Home's masthead does: a saved sign-in can
  // take a moment to restore, and the member's list must not move down then.
  const [hadStoredSession] = useState(hasStoredAuthSession);
  const isRestoring = !user && !authInitialized && hadStoredSession;
  const { activeMembership, isFetching } = useTeamMembership();
  const { nightKey, matches } = input;
  const teamId = activeMembership?.is_approved ? activeMembership.team_id : null;

  const rows = useMemo(
    () => (teamId && matches ? rowsFor(matches, nightKey, teamId) : []),
    [matches, nightKey, teamId]
  );

  if (isRestoring || isFetching) return 'loading' as const;
  if (!teamId) return null;
  if (rows.length === 0 && isNightLoading(input)) return 'loading' as const;
  const message = rows.length === 0 ? messageFor(input, teamId) : null;
  if (rows.length === 0 && !message) return null;

  return { team: teamInfo(teamId, activeMembership?.team), rows, message };
};
