import { Effect } from 'effect';

import { errorTypeOf } from '@codaco/protocol-builder-core/host/callFailures';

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
 * such as an API key. They do get the type of the error.
 */
export const runOnServer = <A>(call: () => Promise<A>): Effect.Effect<A> =>
  Effect.tryPromise({
    try: call,
    catch: (error) => error,
  }).pipe(
    Effect.tapError((error) =>
      Effect.logError(
        'A request of the protocol editor failed:',
        error instanceof Error ? traceOf(error) : 'unknown error',
      ),
    ),
    Effect.catch((error) => {
      const failure = new Error('The server could not answer this request');
      failure.name = errorTypeOf(error);
      return Effect.die(failure);
    }),
  );
