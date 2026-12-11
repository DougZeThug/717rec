import type { ReactionCount } from '@/types/reactions';

/**
 * Groups reaction rows by emoji for display, most-used first, and marks
 * whether the current user reacted. Shared by match and message reactions.
 */
export const countReactions = <R extends { emoji: string; user_id: string }>(
  reactions: R[],
  userId?: string
): ReactionCount[] => {
  const counts: ReactionCount[] = [];
  reactions.forEach((reaction) => {
    const existing = counts.find((item) => item.emoji === reaction.emoji);
    if (existing) {
      existing.count += 1;
      existing.users.push(reaction.user_id);
      if (reaction.user_id === userId) existing.hasReacted = true;
    } else {
      counts.push({
        emoji: reaction.emoji,
        count: 1,
        users: [reaction.user_id],
        hasReacted: reaction.user_id === userId,
      });
    }
  });
  return counts.sort((a, b) => b.count - a.count);
};
