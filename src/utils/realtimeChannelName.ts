let channelCount = 0;

/**
 * Give a realtime subscription a channel name no other subscription shares.
 *
 * `supabase.channel(name)` hands back the existing channel when the name is
 * already in use, and adding listeners to a channel that has already
 * subscribed throws. A `Date.now()` suffix alone is not enough: two hooks
 * watching the same bracket can subscribe in the same millisecond. The counter
 * makes each name unique; the readable prefix stays for the logs.
 */
export function uniqueChannelName(prefix: string): string {
  channelCount += 1;
  return `${prefix}-${Date.now()}-${channelCount}`;
}
