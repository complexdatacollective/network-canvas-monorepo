import { Effect } from 'effect';

import type { Readable } from '@codaco/protocol-builder/host/editorHost';

/** The value of `readable`, as soon as `accepts` returns true for it. */
export const valueWhen = <T>(
  readable: Readable<T>,
  accepts: (value: T) => boolean,
) =>
  Effect.callback<T>((resume) => {
    const settle = () => {
      const value = readable.getSnapshot();
      if (!accepts(value)) return;
      stop();
      resume(Effect.succeed(value));
    };
    const stop = readable.subscribe(settle);
    settle();
    return Effect.sync(stop);
  });
