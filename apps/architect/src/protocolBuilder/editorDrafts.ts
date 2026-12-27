import { useSyncExternalStore } from 'react';

import { createNestedDraftRegistry } from '@codaco/protocol-builder/stagePage/nestedDrafts';
import {
  createOpenStageStore,
  type OpenStageDraft,
} from '@codaco/protocol-builder/stagePage/openStageStore';

/**
 * The unsaved work in this tab's editors, for the editor's pages
 * (`ArchitectEditorHostProvider`) and for the code outside them that must not
 * discard it: the navigation and route guards, the lock between tabs, and the
 * store's own thunks and selectors. One protocol is open in a tab, so there is
 * one of each.
 */
export const openStage = createOpenStageStore();

/** The open editors besides the stage's, such as a codebook type's. */
export const nestedDrafts = createNestedDraftRegistry();

// The stage editor's own dialogs. Their drafts are unsaved work, but they are
// not counted as open editors: the lock between tabs already treats the stage
// editor round them as open.
const stageDialogDrafts = createNestedDraftRegistry();

export const registerStageDialogDraft = stageDialogDrafts.register;

/**
 * Follows the open stage in a render. `select` must return a member of the
 * draft, or a value that is the same for the same draft.
 */
export function useStageDraft<T>(select: (draft: OpenStageDraft) => T): T {
  return useSyncExternalStore(openStage.subscribe, () =>
    select(openStage.getSnapshot()),
  );
}

/**
 * Whether an editor or dialog besides the stage has unsaved changes. A
 * change to a draft is not announced, so ask when it matters, not in a render.
 */
export const hasDirtyNestedDraft = (): boolean =>
  nestedDrafts.hasDirty() || stageDialogDrafts.hasDirty();

/**
 * Whether an editor besides the stage's is open, with or without changes. An
 * open editor shows the protocol as it was when it opened, so saving it after
 * another tab's changes arrive would write the older values over them.
 */
export const useNestedEditorOpen = (): boolean =>
  useSyncExternalStore(nestedDrafts.subscribe, nestedDrafts.hasOpen);
