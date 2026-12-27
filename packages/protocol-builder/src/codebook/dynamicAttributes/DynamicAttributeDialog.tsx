import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog, { type DialogProps } from '@codaco/fresco-ui/dialogs/Dialog';
import { ownerDefinitionOf } from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

import type { CodebookSubject } from '../../protocol-context.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { DynamicAttributeRow } from './DynamicAttributeRow.tsx';

/**
 * Says what a dynamic attribute of the codebook is and what its value is,
 * where it cannot be changed. Nothing is shown for one that does not exist.
 */
export function DynamicAttributeDialog({
  open,
  onClose,
  owner,
  attributeId,
  finalFocus,
}: Readonly<{
  open: boolean;
  onClose: () => void;
  owner: CodebookSubject;
  attributeId: string;
  finalFocus?: DialogProps['finalFocus'];
}>) {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  const attribute = readOwnProperty(
    ownerDefinitionOf(codebook, owner)?.dynamicAttributes,
    attributeId,
  );
  if (attribute === undefined) return null;
  return (
    <Dialog
      open={open}
      closeDialog={onClose}
      title={attribute.name}
      finalFocus={finalFocus}
      footer={
        <Button onClick={onClose}>
          {intl.formatMessage(commonMessages.close)}
        </Button>
      }
    >
      <DynamicAttributeRow
        attribute={{ ...attribute, id: attributeId }}
        owner={owner}
        codebook={codebook}
      />
    </Dialog>
  );
}
