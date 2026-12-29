/**
 * How long a scorer's press waits for the server's copy of the match, after a
 * failure and after a success. The read can stall (a retry paused while
 * offline, a slow server), and "Starting…" or locked score buttons must not
 * stay on screen for it.
 */
export const CHECK_LIMIT_MS = 5000;

/** True when `work` succeeds within CHECK_LIMIT_MS; false when it fails or takes longer. */
export const doneInTime = (work: Promise<unknown>): Promise<boolean> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeUp = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), CHECK_LIMIT_MS);
  });
  return Promise.race([
    work.then(
      () => true,
      () => false
    ),
    timeUp,
  ]).finally(() => clearTimeout(timer));
};
