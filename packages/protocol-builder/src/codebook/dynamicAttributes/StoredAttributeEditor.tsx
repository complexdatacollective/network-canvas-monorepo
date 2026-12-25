import { useState } from 'react';

import type { DialogProps } from '@codaco/fresco-ui/dialogs/Dialog';

import { useCodebookDynamicAttributes } from '../../localization/useCodebookDynamicAttributes.ts';
import type { CodebookSubject } from '../../protocol-context.ts';
import {
  useProtocolContext,
  useProtocolReading,
} from '../../state/protocolContext.ts';
import { DynamicAttributeEditor } from './DynamicAttributeEditor.tsx';

export type StoredAttributeEditorProps = Readonly<{
  open: boolean;
  onClose: () => void;
  owner: CodebookSubject;
  /** The id of the attribute to change; absent, a new one is created. */
  attributeId?: string | undefined;
  /** Told the attribute's id once it has been written. */
  onSaved?: ((id: string) => void) | undefined;
  finalFocus?: DialogProps['finalFocus'];
}>;

/**
 * The editor of a dynamic attribute of the codebook, opened outside the editor
 * of its owner: from text, or from a list of the codebook. Save writes the
 * attribute (`useCodebookDynamicAttributes`): with the stage inside a stage
 * editor, and to the codebook elsewhere. Mount it afresh for each opening. It
 * opens once the whole protocol has been read, and then stays open, because
 * what is typed in it would be lost if a later read closed it.
 */
export function StoredAttributeEditor({
  owner,
  onSaved,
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
