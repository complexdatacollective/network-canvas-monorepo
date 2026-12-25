import { apiKeyOriginsOf } from '@codaco/protocol-builder-core/derived/issues';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { ProtocolSnapshot, Readable } from '../../host/editorHost.ts';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../../testing/memoryEditorHost.tsx';

/** A memory host whose whole protocol a test can replace. */
export const createReplaceableHost = (protocol: CurrentProtocol) => {
  const memory = createMemoryEditorHost({ protocol });
  const listeners = new Set<() => void>();
  let snapshot = memory.protocol.getSnapshot();
  const readable: Readable<ProtocolSnapshot> = {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
  };
  const host: MemoryEditorHost = {
    ...memory,
    protocol: readable,
    resources: {
      ...memory.resources,
      apiKeyOrigins: {
        subscribe: readable.subscribe,
        getSnapshot: () => apiKeyOriginsOf(snapshot.protocol),
      },
    },
  };
  return {
    host,
    replaceProtocol: (next: CurrentProtocol) => {
      snapshot = { ...snapshot, protocol: next };
      for (const listener of listeners) listener();
    },
  };
};
