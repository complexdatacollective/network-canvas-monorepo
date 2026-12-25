import { useState } from 'react';

import type { DialogProps } from '@codaco/fresco-ui/dialogs/Dialog';

import { useCodebookDynamicAttributes } from '../../localization/useCodebookDynamicAttributes.ts';
import type { CodebookSubject } from '../../protocol-context.ts';
import {
  useProtocolContext,
  useProtocolReading,
} from '../../state/protocolContext.ts';
import { DynamicAttributeDialog } from './DynamicAttributeDialog.tsx';
import { DynamicAttributeEditor } from './DynamicAttributeEditor.tsx';

export type StoredAttributeEditorProps = Readonly<{
  open: boolean;
  onClose: () => void;
  owner: CodebookSubject;
  /** The id of the attribute to change; absent, a new one is created. */
  attributeId?: string | undefined;
  /** Told the attribute's id once it has been written. */
  onSaved?: ((id: string) => void) | undefined;
  /** Whether the attribute can only be read, as it is opened. */
  readOnly?: boolean;
  finalFocus?: DialogProps['finalFocus'];
}>;

/**
 * The editor of a dynamic attribute of the codebook, opened outside the editor
 * of its owner: from text, or from a list of the codebook. Save writes the
 * attribute (`useCodebookDynamicAttributes`): with the stage inside a stage
 * editor, and to the codebook elsewhere. Mount it afresh for each opening. It
 * opens once the whole protocol has been read, and then stays open, because
 * what is typed in it would be lost if a later read closed it. In a codebook
 * that cannot be changed (`readOnly`), it only says what the attribute's value
 * is.
 */
export function StoredAttributeEditor({
  owner,
  onSaved,
  readOnly = false,
  ...dialog
}: StoredAttributeEditorProps) {
  const { codebook } = useProtocolContext();
  const { saveDynamicAttribute } = useCodebookDynamicAttributes();
  const { status } = useProtocolReading();
  const [hasRead, setHasRead] = useState(status === 'read');
  if (!hasRead) {
    if (status === 'read') setHasRead(true);
    return null;
  }
  if (readOnly) {
    const { attributeId, open, onClose, finalFocus } = dialog;
    return attributeId === undefined ? null : (
      <DynamicAttributeDialog
        open={open}
        onClose={onClose}
        owner={owner}
        attributeId={attributeId}
        finalFocus={finalFocus}
      />
    );
  }
  return (
    <DynamicAttributeEditor
      {...dialog}
      codebook={codebook}
      owner={owner}
      onSave={async (id, result) => {
        const outcome = await saveDynamicAttribute(owner, id, result);
        if (outcome.status === 'refused') {
          return { formErrors: [outcome.message] };
        }
        onSaved?.(id);
        return undefined;
      }}
    />
  );
}
