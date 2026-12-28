/** Addresses of the Compare page. */

/** `?matches=all`: the page opens with the match list of the pair on top. */
export const MATCHES_PARAM = 'matches';
export const ALL_MATCHES = 'all';

/** Two teams on Compare, with every match between them open. */
export const compareMatchesHref = (team1Id: string, team2Id: string): string =>
  `/compare?${new URLSearchParams({ team1: team1Id, team2: team2Id, [MATCHES_PARAM]: ALL_MATCHES })}`;
