/**
 * A shared link with a career sort goes down to the career card once, on the
 * page the visit starts on. That page keeps its history key, so Back to it looks
 * like a new arrival. This mark, kept until the site is loaded again, tells
 * them apart.
 */
export const linkedSortArrival = { isUsed: false };
