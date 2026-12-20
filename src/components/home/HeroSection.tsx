import { useState } from 'react';

import {
  type MastheadTeam,
  PaperDesktopHero,
  PaperMemberMasthead,
  PaperMobileHero,
} from '@/components/home/PaperHero';
import { useAuth } from '@/contexts/auth-context';
import { useMyNextMatch } from '@/hooks/useMyNextMatch';
import { useActiveSeason, usePlayoffActiveSeason } from '@/hooks/useSeasons';
import { useTeamMembership } from '@/hooks/useTeamMembership';
import { hasStoredAuthSession } from '@/utils/auth/storedSession';

/** A strip cell with nothing in it yet keeps its height. */
const BLANK_CELL = ' ';

/**
 * The masthead's first strip cell. No date maths: "Playoffs" while a playoff
 * season is on, else the active season's name (plus the week of the member's
 * next night, when there is one), else "Off-season". Blank while the seasons
 * load, so "Off-season" never shows for a moment.
 */
const useSeasonLabel = (): string => {
  const playoffSeason = usePlayoffActiveSeason();
  const activeSeason = useActiveSeason();
  const { matches, isPreviousMatches } = useMyNextMatch();

  if (playoffSeason.data) return 'Playoffs';
  if (playoffSeason.isPending || activeSeason.isPending || activeSeason.isError) {
    return BLANK_CELL;
  }
  if (!activeSeason.data) return 'Off-season';

  // The last-night fallback is not "this week", so it names no week.
  const week = isPreviousMatches ? null : matches[0]?.weekNumber;
  return week ? `${activeSeason.data.name} · Week ${week}` : activeSeason.data.name;
};

// The season queries run only here, for a member: a visitor never starts them.
const MemberMasthead = ({ team }: { team: MastheadTeam }) => {
  const seasonLabel = useSeasonLabel();
  return <PaperMemberMasthead seasonLabel={seasonLabel} team={team} />;
};

/**
 * The top of the home page. Visitors, and signed-in users without an approved
 * team, get the recruitment poster (the phone hero, then the desktop hero).
 * Approved team members get the compact masthead.
 */
const HeroSection = () => {
  const { user, authInitialized } = useAuth();
  const { activeMembership, isFetching: membershipLoading } = useTeamMembership();
  // Read once, on the first render, before the auth check has answered.
  const [hadStoredSession] = useState(hasStoredAuthSession);

  // A navy band the masthead's height, with nothing in it. While we cannot
  // yet tell a member from a visitor, this keeps a member from seeing the tall
  // poster flash and collapse.
  const placeholder = <PaperMemberMasthead seasonLabel={BLANK_CELL} team={null} placeholder />;

  if (user) {
    if (membershipLoading) return placeholder;
    if (activeMembership?.is_approved === true) {
      const team = activeMembership.team;
      // The team is the title. With no name to show, keep the blank band
      // rather than make one up.
      if (!team?.name) return placeholder;
      return <MemberMasthead team={{ name: team.name, logoUrl: team.imageUrl ?? null }} />;
    }
  } else if (!authInitialized && hadStoredSession) {
    return placeholder;
  }

  // A visitor with no saved session gets the poster at once (fast first paint).
  return (
    <div>
      <PaperMobileHero />
      <PaperDesktopHero />
    </div>
  );
};

export default HeroSection;
