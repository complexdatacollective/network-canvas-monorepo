import { Effect, Layer } from 'effect';

import { HostCaller, HostSession } from '../contract/session.ts';

/** A session that answers every call as the one caller it is given. */
export function fixedHostSession(
  caller: HostCaller['Service'],
): Layer.Layer<HostSession> {
  return Layer.succeed(HostSession)(
    HostSession.of((effect) =>
      Effect.provideService(effect, HostCaller, caller),
    ),
  );
}
