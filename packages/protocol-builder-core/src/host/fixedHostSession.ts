import { Effect, Layer } from 'effect';

import { HostCaller, HostSession } from '../contract/session.ts';
import type { ReportCallFailure } from './callFailures.ts';

/**
 * A session that answers every call as the one caller it is given.
 * `reportFailure` is told about each call whose handler fails without an answer
 * of its contract.
 */
export function fixedHostSession(
  caller: HostCaller['Service'],
  reportFailure?: ReportCallFailure,
): Layer.Layer<HostSession> {
  return Layer.succeed(HostSession)(
    HostSession.of((effect, { rpc }) =>
      Effect.suspend(() => {
        const startedAt = performance.now();
        return effect.pipe(
          Effect.provideService(HostCaller, caller),
          Effect.tapDefect((error) =>
            Effect.sync(() =>
              reportFailure?.(rpc._tag, error, performance.now() - startedAt),
            ),
          ),
        );
      }),
    ),
  );
}
