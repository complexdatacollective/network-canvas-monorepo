'use client';

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from 'react';

import type { ProtocolEditorHost } from '@codaco/protocol-builder/host/editorHost';
import type { ReviewSession } from '@codaco/protocol-builder/review/reviewSession';

/** At most one review session, which belongs to one host. */
const createSessionStore = () => {
  let open: { host: ProtocolEditorHost; session: ReviewSession } | null = null;
  const listeners = new Set<() => void>();
  const replace = (next: typeof open) => {
    open?.session.dispose();
    open = next;
    for (const listener of listeners) listener();
  };
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    read: (host: ProtocolEditorHost) =>
      open?.host === host ? open.session : null,
    /** Creates the session of the host, unless it is already open. */
    open: (host: ProtocolEditorHost, create: () => ReviewSession) => {
      if (open?.host !== host) replace({ host, session: create() });
    },
    close: () => replace(null),
  };
};

type SessionStore = ReturnType<typeof createSessionStore>;

const SessionStoreContext = createContext<SessionStore | null>(null);

/**
 * Keeps the review of the open protocol while the person moves between its
 * pages, so that a review that is running is not stopped. The Review page
 * creates it, so that the other pages do not load the code of the review.
 */
export function ReviewSessionProvider({
  children,
}: Readonly<{ children: ReactNode }>) {
  const [store] = useState(createSessionStore);
  useEffect(() => () => store.close(), [store]);
  return (
    <SessionStoreContext.Provider value={store}>
      {children}
    </SessionStoreContext.Provider>
  );
}

export function useReviewSessionStore(): SessionStore {
  const store = useContext(SessionStoreContext);
  if (store === null) {
    throw new Error('The review was opened outside ProtocolWorkspace');
  }
  return store;
}
