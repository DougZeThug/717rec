import type { TeamBadgeEvent } from '@/types/badges';
import { getBadgeConfig } from '@/utils/badgeConfig';

/**
 * When a badge belongs in time: its season's start date, or the award time
 * for a badge with no season. Not awarded_at first: re-awarding a title (a
 * correction, a re-run of the season close) moves awarded_at to today, which
 * put an old title at the front of the case.
 */
const badgeTime = (badge: TeamBadgeEvent): number => {
  const time = Date.parse(badge.season_start_date ?? badge.awarded_at);
  return Number.isNaN(time) ? 0 : time;
};

const isChampionship = (badge: TeamBadgeEvent): boolean =>
  getBadgeConfig(badge.badge_type).category === 'championship';

/**
 * The order a team's seals are drawn in: championship seals first, then the
 * newest season first. Two badges of one season keep the newer award first,
 * then a fixed id order, so the case never reshuffles between loads.
 * Returns a new array.
 */
export const sortTeamBadges = (badges: readonly TeamBadgeEvent[]): TeamBadgeEvent[] =>
  [...badges].sort((a, b) => {
    const champA = isChampionship(a);
    const champB = isChampionship(b);
    if (champA !== champB) return champA ? -1 : 1;

    const bySeason = badgeTime(b) - badgeTime(a);
    if (bySeason !== 0) return bySeason;

    const byAward = Date.parse(b.awarded_at) - Date.parse(a.awarded_at);
    if (byAward !== 0 && !Number.isNaN(byAward)) return byAward;

    return a.id.localeCompare(b.id);
  });
