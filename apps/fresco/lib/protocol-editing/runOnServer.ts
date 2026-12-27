import { Effect } from 'effect';

/** Where an error happened, without its message. */
function traceOf(error: Error): string {
  const calls = (error.stack ?? '')
    .split('\n')
    .filter((line) => /^\s+at /.test(line));
  const code = 'code' in error ? ` ${String(error.code)}` : '';
  return [`${error.name}${code}`, ...calls].join('\n');
}

/**
 * Runs `call`. When it fails, the browser and the log get no message of the
 * error, because a message of the database can repeat what was being stored,
 * such as an API key.
 */
export const runOnServer = <A>(call: () => Promise<A>): Effect.Effect<A> =>
  Effect.tryPromise({
    try: call,
    catch: (error) =>
      error instanceof Error ? traceOf(error) : 'unknown error',
  }).pipe(
    Effect.tapError((trace) =>
      Effect.logError('A request of the protocol editor failed:', trace),
    ),
    Effect.catch(() =>
      Effect.die(new Error('The server could not answer this request')),
    ),
  );
