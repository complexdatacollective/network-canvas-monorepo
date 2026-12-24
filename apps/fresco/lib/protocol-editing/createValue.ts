import type { Readable } from '@codaco/protocol-builder/host/editorHost';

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
      for (const listener of Array.from(listeners)) listener();
    },
  };
};
