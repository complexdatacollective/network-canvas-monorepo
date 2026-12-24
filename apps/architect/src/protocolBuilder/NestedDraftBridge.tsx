import { useLayoutEffect } from 'react';

import { useNestedDraftRegistry } from '@codaco/protocol-builder/stagePage/nestedDrafts';
import {
  onNestedDraftsDiscarded,
  registerNestedDraft,
} from '~/components/DialogForm/nestedDraftRegistry';

/**
 * Counts the editors that are open on a page of protocol-builder among
 * Architect's own, for the guards that ask before unsaved work is lost: leaving
 * the page, Undo, and another tab that takes the protocol.
 */
export function NestedDraftBridge() {
  const registry = useNestedDraftRegistry();
  useLayoutEffect(() => {
    let forget: (() => void) | undefined;
    const follow = () => {
      if (registry.hasOpen()) {
        forget ??= registerNestedDraft(registry.hasDirty);
      } else {
        forget?.();
        forget = undefined;
      }
    };
    follow();
    const unsubscribe = registry.subscribe(follow);
    const stopDiscarding = onNestedDraftsDiscarded(registry.discardAll);
    return () => {
      unsubscribe();
      stopDiscarding();
      forget?.();
    };
  }, [registry]);
  return null;
}
