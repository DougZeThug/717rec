import { useCallback, useEffect, useMemo, useState } from 'react';

import { TeamTimeslot } from '@/types';

const sortTimeslotKeys = (a: string, b: string): number => {
  if (a === 'BYE' && b !== 'BYE') return 1;
  if (a !== 'BYE' && b === 'BYE') return -1;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
};

const nameOf = ({ teams }: TeamTimeslot) => teams?.name || 'Unknown Team';

/**
 * The teams of one start time by name. In the order they were posted, two teams
 * beside each other looked like a match, and that is not known yet.
 */
const byTeamName = (a: TeamTimeslot, b: TeamTimeslot): number =>
  nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true, sensitivity: 'base' });

/** The first shown slot open, and the slot the address names (Back) when it is shown. */
const buildInitialExpandedState = (shownTimeslots: string[], preferredSlot: string | null) => {
  const initialState: Record<string, boolean> = {};
  shownTimeslots.forEach((timeslot, index) => {
    initialState[timeslot] = index === 0 || timeslot === preferredSlot;
  });
  return initialState;
};

/**
 * The open slots after the night's data changed under the reader: a refetch
 * (the tab polls every minute) or a division chip. A slot the reader has open
 * stays open while it still exists, and a slot that is new starts closed. Only
 * when none of their open slots is left does the default come back. This used
 * to rebuild the default on every change, so the slot the reader had opened
 * snapped shut whenever a booking moved.
 */
const reconcileExpandedState = (
  previous: Record<string, boolean>,
  keys: string[],
  preferredSlot: string | null
): Record<string, boolean> => {
  if (!keys.some((key) => previous[key])) {
    return buildInitialExpandedState(keys, preferredSlot);
  }
  const next: Record<string, boolean> = {};
  keys.forEach((key) => {
    next[key] = previous[key] === true;
  });
  const unchanged =
    keys.length === Object.keys(previous).length &&
    keys.every((key) => previous[key] === next[key]);
  return unchanged ? previous : next;
};

export const useTimeslotGrouping = (
  groupedTimeslots: Record<string, TeamTimeslot[]>,
  /** The slot named in the address. Opens with the first one on arrival. */
  preferredSlot: string | null = null
) => {
  const { regularTimeslots, byeWeekTimeslots, doubleHeaderInfo, shownTimeslots } = useMemo(() => {
    const orderedEntries = Object.entries(groupedTimeslots).sort(([a], [b]) =>
      sortTimeslotKeys(a, b)
    );
    const allTimeslots = orderedEntries.flatMap(([, teams]) => teams);
    // Start times of every booking a team has that night (two for a double
    // header, three for the rare triple header). Only the first slot of each
    // back-to-back pair is a real start time.
    const doubleHeaderTeams = new Map<string, string[]>();
    const seenDoubleHeaderTeams = new Set<string>();

    allTimeslots.forEach((ts) => {
      if (!ts.is_double_header || doubleHeaderTeams.has(ts.team_id)) return;
      const teamSlots = allTimeslots.filter((t) => t.team_id === ts.team_id && t.is_double_header);
      const startTimes = [
        ...new Set(teamSlots.filter((t) => (t.match_sequence ?? 1) === 1).map((t) => t.timeslot)),
      ].sort(sortTimeslotKeys);

      if (startTimes.length >= 2) {
        doubleHeaderTeams.set(ts.team_id, startTimes);
      }
    });

    const processed = orderedEntries
      .map(([timeslot, teams]) => ({
        timeslot,
        teams: teams
          .filter((ts) => {
            if (!ts.is_double_header) return true;
            if (seenDoubleHeaderTeams.has(ts.team_id)) return false;
            seenDoubleHeaderTeams.add(ts.team_id);
            return true;
          })
          .sort(byTeamName),
      }))
      // Every team of this start time stands at its first one, and its badge
      // names this one too. A card for it would say "0 teams".
      .filter(({ teams }) => teams.length > 0);

    return {
      regularTimeslots: processed.filter((entry) => entry.timeslot !== 'BYE'),
      byeWeekTimeslots: processed.filter((entry) => entry.timeslot === 'BYE'),
      doubleHeaderInfo: doubleHeaderTeams,
      shownTimeslots: processed.map(({ timeslot }) => timeslot),
    };
  }, [groupedTimeslots]);

  const [expandedTimeslots, setExpandedTimeslots] = useState<Record<string, boolean>>(() =>
    buildInitialExpandedState(shownTimeslots, preferredSlot)
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync state from incoming props/derived values
    setExpandedTimeslots((previous) =>
      reconcileExpandedState(previous, shownTimeslots, preferredSlot)
    );
    // `preferredSlot` is read, not followed: it changes as the reader opens
    // slots, and the reader's own toggles already set the state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownTimeslots]);

  const toggleTimeslot = useCallback((timeslot: string) => {
    setExpandedTimeslots((prev) => ({ ...prev, [timeslot]: !prev[timeslot] }));
  }, []);

  return {
    regularTimeslots,
    byeWeekTimeslots,
    doubleHeaderInfo,
    expandedTimeslots,
    toggleTimeslot,
  };
};
