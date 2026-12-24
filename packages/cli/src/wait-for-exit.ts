/**
 * How a long-running command learns that it should stop: Ctrl+C, or the end of what started it.
 * Symbiote's app from the desktop holds its input open (`SYMBIOTE_STDIN_STOPS`, N1b): that is said to
 * this process alone, so it is taken out of `env`, or a program started without input would stop at
 * once.
 */
export function exitWaiter(env: Record<string, string | undefined>): () => Promise<void> {
  const inputStops = env.SYMBIOTE_STDIN_STOPS === '1';
  delete env.SYMBIOTE_STDIN_STOPS;
  return () =>
    new Promise((resolve) => {
      process.once('SIGINT', () => resolve());
      process.once('SIGTERM', () => resolve());
      // Started by `symbiote view`: it stops with it, even one that died (V120). To listen for that
      // holds the channel open, which alone would keep a command that is done from ending.
      if (process.send) {
        process.once('disconnect', () => resolve());
        process.channel?.unref();
      }
      if (inputStops) {
        process.stdin.once('end', () => resolve());
        process.stdin.resume();
      }
    });
}
