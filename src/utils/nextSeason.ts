import { leagueTodayKey } from '@/utils/leagueNight';

/**
 * The first league night of the next season, 'yyyy-MM-dd'. The one place to
 * change it: the Join page, the Schedule and Home (the Join bar) all read it.
 */
export const NEXT_SEASON_START = '2027-01-07';

/** The same date, or null once that day is over in league time: then nobody has set the next one. */
export const upcomingSeasonStart = (now?: Date): string | null =>
  leagueTodayKey(now) > NEXT_SEASON_START ? null : NEXT_SEASON_START;
