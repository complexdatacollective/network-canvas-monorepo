'use client';

import { useNestedDraftRegistry } from '@codaco/protocol-builder/stagePage/nestedDrafts';
import { useOpenStageStore } from '@codaco/protocol-builder/stagePage/openStageStore';

/**
 * Whether the open stage, or a dialog in it, has changes that are not saved.
 * The answer is a function because a change in a dialog is not announced.
 */
export function useHasUnsavedWork(): () => boolean {
  const openStage = useOpenStageStore();
  const nested = useNestedDraftRegistry();
  return () => openStage.getSnapshot().dirty || nested.hasDirty();
}
