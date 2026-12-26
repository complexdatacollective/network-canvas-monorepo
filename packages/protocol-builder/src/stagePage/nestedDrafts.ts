import { createContext, useContext } from 'react';

import type { DialogDraftRegistrar } from '../form/dialogDraftRegistrar.ts';

/**
 * The editors on the page that keep a draft of their own and only report it
 * when they are submitted, such as a form field or a node type. A guard that
 * is about to discard unsaved work asks here as well as the open stage.
 */
export type NestedDraftRegistry = Readonly<{
  /** `hasDraft` is asked when a guard runs, so it must read the live editor. */
  register: DialogDraftRegistrar;
  /** Whether an editor is open, with or without changes in it. */
  hasOpen: () => boolean;
  /** Whether an open editor has changes that are not saved. */
  hasDirty: () => boolean;
  /** Tells the open editors that the researcher agreed to lose their changes. */
  discardAll: () => void;
  /** Calls `discard` when `discardAll` is called. */
  onDiscardAll: (discard: () => void) => () => void;
  /**
   * Calls `listener` when an editor opens or closes. A change to an editor's
   * draft is not announced, so `hasDirty` cannot be read in a render.
   */
  subscribe: (listener: () => void) => () => void;
}>;

export function createNestedDraftRegistry(): NestedDraftRegistry {
  const drafts = new Map<symbol, () => boolean>();
  const discards = new Set<() => void>();
  const listeners = new Set<() => void>();

  const hasDirty = () => {
    for (const hasDraft of drafts.values()) {
      if (hasDraft()) return true;
    }
    return false;
  };

  const warnBeforeUnload = (event: BeforeUnloadEvent) => {
    if (!hasDirty()) return;
    event.preventDefault();
    // Older browsers ask only when this is set. They do not show the string.
    event.returnValue = '';
  };

  const changed = () => {
    // Attached only while an editor is open, so that the page otherwise stays
    // eligible for the browser's back/forward cache.
    if (drafts.size > 0) {
      window.addEventListener('beforeunload', warnBeforeUnload);
    } else {
      window.removeEventListener('beforeunload', warnBeforeUnload);
    }
    for (const listener of Array.from(listeners)) listener();
  };

  return {
    register: (hasDraft) => {
      const key = Symbol('nested-draft');
      drafts.set(key, hasDraft);
      changed();
      return () => {
        if (drafts.delete(key)) changed();
      };
    },
    hasOpen: () => drafts.size > 0,
    hasDirty,
    discardAll: () => {
      for (const discard of Array.from(discards)) discard();
    },
    onDiscardAll: (discard) => {
      discards.add(discard);
      return () => {
        discards.delete(discard);
      };
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const NestedDraftRegistryContext = createContext<
  NestedDraftRegistry | undefined
>(undefined);

export function useNestedDraftRegistry(): NestedDraftRegistry {
  const registry = useContext(NestedDraftRegistryContext);
  if (registry === undefined) {
    throw new Error(
      'useNestedDraftRegistry was used outside EditorHostProvider',
    );
  }
  return registry;
}
