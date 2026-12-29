/** Addresses of the Compare page. */

/** `?matches=all`: the page opens with the match list of the pair on top. */
export const MATCHES_PARAM = 'matches';
export const ALL_MATCHES = 'all';
/** `&match=<start of its id>`: the one match of that list the link is about. */
export const MATCH_PARAM = 'match';

/** Enough of an id to find a match in a list, and no more in a shared address. */
export const shortId = (id: string): string => id.slice(0, 8);

/**
 * Two teams on Compare, with every match between them open. With `matchId` the
 * list points at that match: two teams can meet twice in one night.
 */
export const compareMatchesHref = (team1Id: string, team2Id: string, matchId?: string): string =>
  `/compare?${new URLSearchParams({
    team1: team1Id,
    team2: team2Id,
    [MATCHES_PARAM]: ALL_MATCHES,
    ...(matchId && { [MATCH_PARAM]: shortId(matchId) }),
  })}`;

/** Closes the match list in the address. The pair stays. */
export const dropMatchesParams = (params: URLSearchParams): void => {
  params.delete(MATCHES_PARAM);
  params.delete(MATCH_PARAM);
};
