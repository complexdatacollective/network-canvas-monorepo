import { Redacted } from 'effect';

import type { EditorAccess } from '@codaco/protocol-builder/host/editorHost';

import type { LeaseView } from './viewModels';

/** What the shared editor may do in the draft while this tab has `lease`. */
export const accessFor = (lease: LeaseView): EditorAccess => {
  switch (lease.status) {
    case 'connecting':
      return { state: 'pending' };
    case 'editing':
      return { state: 'editing' };
    case 'following':
      return {
        state: 'readOnly',
        reason:
          lease.tab === 'own-other-tab'
            ? { kind: 'ownOtherTab' }
            : {
                kind: 'person',
                displayName: Redacted.make(lease.editor.username),
              },
      };
    case 'free':
    case 'deleted':
    case 'version':
    default:
      return { state: 'readOnly', reason: { kind: 'unavailable' } };
  }
};
