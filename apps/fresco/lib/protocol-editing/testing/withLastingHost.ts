import type { ProtocolEditingClient } from '../client';

/** The host of the draft stays the same when the lease changes, as in the app. */
export const withLastingHost = (
  client: ProtocolEditingClient,
): ProtocolEditingClient => {
  const host = client.host('draft');
  const listeners = new Set<() => void>();
  let snapshot = host.protocol.getSnapshot();
  client.lease.subscribe(() => {
    const { access } = client.host('draft').protocol.getSnapshot();
    snapshot = { ...snapshot, access };
    for (const listener of listeners) listener();
  });
  const lasting = {
    ...host,
    protocol: {
      getSnapshot: () => snapshot,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    },
  };
  return { ...client, host: () => lasting };
};
