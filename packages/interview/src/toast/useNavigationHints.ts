'use client';

import { useSyncExternalStore } from 'react';

import { useInterviewToastContext } from './InterviewToast';
import {
  type NavigationHint,
  type NavigationHintStore,
  navigationHintStore,
} from './navigationHints';

function useNavigationHintStore(): NavigationHintStore {
  return useInterviewToastContext()?.hintStore ?? navigationHintStore;
}

/**
 * Shows a hint on the Back or Next button, such as why the participant
 * cannot move on yet. One hint is shown at a time; a newer one replaces it.
 */
export function useNavigationHints() {
  const { show, close } = useNavigationHintStore();
  return { showHint: show, closeHint: close };
}

/** The hint that the navigation shows now, if there is one. */
export function useCurrentNavigationHint(): {
  hint: NavigationHint | null;
  store: NavigationHintStore;
} {
  const store = useNavigationHintStore();
  const hint = useSyncExternalStore(
    store.subscribe,
    store.getCurrent,
    store.getCurrent,
  );
  return { hint, store };
}
