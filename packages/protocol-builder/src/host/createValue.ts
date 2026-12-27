import type { Readable } from './editorHost.ts';

/** A value that is set outside React, with the part of it that React reads. */
export const createValue = <T>(initial: T) => {
  const listeners = new Set<() => void>();
  let value = initial;
  const readable: Readable<T> = {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => value,
  };
  return {
    readable,
    set: (next: T) => {
      value = next;
      // A copy, because a listener may unsubscribe while this is running.
      for (const listener of Array.from(listeners)) listener();
    },
  };
};
