'use client';

import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { confirmDiscardNestedDraft } from '@codaco/protocol-builder/stagePage/confirmDiscardNestedDraft';
import { useNestedDraftRegistry } from '@codaco/protocol-builder/stagePage/nestedDrafts';
import { useLeaveCheck } from '~/components/navigation/LeaveGuard';

/** Asks before a form or a field of the page with unsaved changes is left. */
export function usePageLeaveCheck(): void {
  const { openDialog } = useDialog();
  const { hasDirty, discardAll } = useNestedDraftRegistry();
  useLeaveCheck({
    hasUnsaved: hasDirty,
    ask: () => confirmDiscardNestedDraft(openDialog),
    discard: discardAll,
  });
}
