import { createElement, useCallback } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { AppMessage } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { EntityRef, OwnerRef } from '../display/codebookLinks.ts';
import { useEditorHost } from '../host/EditorHostProvider.tsx';
import { useCodebookDynamicAttributes } from '../localization/useCodebookDynamicAttributes.ts';
import { attempt } from '../state/attempt.ts';
import type { CodebookSection } from './codebookSections.ts';
import {
  attributeInUse,
  deleteUnused,
  hostRefusal,
  layoutInUse,
  typeInUse,
} from './deletionRefusals.ts';

export const deletionMessages = defineMessages({
  deleteAttribute: {
    id: 'protocolBuilder.codebook.variables.deleteAttribute',
    defaultMessage: 'Delete attribute',
    description:
      'Title of the dialog, and label of its destructive confirm button, for deleting a codebook variable (attribute) from a node type, edge type or ego. Delete is a verb.',
  },
  confirmDeleteAttribute: {
    id: 'protocolBuilder.codebook.variables.areYouSureYouWantTo',
    defaultMessage:
      'Are you sure you want to delete the attribute “{name}”? You can restore it with Undo while this protocol remains open.',
    description:
      'Body of the confirmation dialog for deleting a codebook variable (attribute). name is the variable name, shown in quotation marks. Notes that Undo can restore it while the protocol stays open.',
  },
  confirmDeleteAttributeWhileEditing: {
    id: 'protocolBuilder.codebook.variables.areYouSureYouWantToWhileEditing',
    defaultMessage:
      'Are you sure you want to delete the attribute “{name}”? You can restore it with Undo until you stop editing this protocol.',
    description:
      'Body of the confirmation dialog for deleting a codebook variable (attribute). name is the variable name, shown in quotation marks. Says that Undo can restore it until the researcher stops editing the protocol.',
  },
  deleteType: {
    id: 'protocolBuilder.codebook.entityType.deleteType',
    defaultMessage: 'Delete type',
    description:
      'Title of the dialog, and label of its destructive confirm button, for deleting a node type or edge type from the codebook. Delete is a verb.',
  },
  confirmDeleteType: {
    id: 'protocolBuilder.codebook.entityType.areYouSureYouWantTo',
    defaultMessage:
      'Are you sure you want to delete the {entity, select, node {node} edge {edge} other {ego}} type “{name}”? You can restore it with Undo while this protocol remains open.',
    description:
      'Body of the confirmation dialog for deleting a node type or edge type. entity is node, edge or ego, selecting the word before type; name is the type name, shown in quotation marks. Notes that Undo can restore it while the protocol stays open.',
  },
  confirmDeleteTypeWhileEditing: {
    id: 'protocolBuilder.codebook.entityType.areYouSureYouWantToWhileEditing',
    defaultMessage:
      'Are you sure you want to delete the {entity, select, node {node} edge {edge} other {ego}} type “{name}”? You can restore it with Undo until you stop editing this protocol.',
    description:
      'Body of the confirmation dialog for deleting a node type or edge type. entity is node, edge or ego, selecting the word before type; name is the type name, shown in quotation marks. Says that Undo can restore it until the researcher stops editing the protocol.',
  },
  deleteLayout: {
    id: 'protocolBuilder.codebook.layouts.deleteLayout',
    defaultMessage: 'Delete layout',
    description:
      'Button in the open row of an unused layout on the Codebook page, and the title and confirm button of the dialog that it opens. Delete is a verb. A layout is a named set of node positions. Read by the researcher who designs the protocol.',
  },
  confirmDeleteLayout: {
    id: 'protocolBuilder.codebook.layouts.confirmDelete',
    defaultMessage:
      'Are you sure you want to delete the layout “{name}”? You can restore it with Undo while this protocol remains open.',
    description:
      'Text of the dialog that asks the researcher to confirm deleting a layout from the codebook. name is the name of the layout, shown in quotation marks.',
  },
  confirmDeleteLayoutWhileEditing: {
    id: 'protocolBuilder.codebook.layouts.confirmDeleteWhileEditing',
    defaultMessage:
      'Are you sure you want to delete the layout “{name}”? You can restore it with Undo until you stop editing this protocol.',
    description:
      'Text of the dialog that asks the researcher to confirm deleting a layout from the codebook. name is the name of the layout, shown in quotation marks. Says that Undo can restore it until the researcher stops editing the protocol.',
  },
});

/**
 * Where focus goes when a confirmation closes: back to the button that asked,
 * or, once the button went with what was deleted, to `fallback`.
 */
const returnFocus = (fallback: () => HTMLElement | null) => {
  const trigger = document.activeElement;
  return () =>
    trigger instanceof HTMLElement &&
    trigger !== document.body &&
    trigger.isConnected
      ? trigger
      : fallback();
};

type Deletion = Readonly<{
  title: MessageDescriptor;
  description: MessageDescriptor;
  values: Record<string, string>;
  /** Resolves to why nothing was deleted, if nothing was. */
  remove: (protocolId: string) => Promise<string | undefined>;
  focusAfter: () => HTMLElement | null;
  onDeleted?: (() => void) | undefined;
}>;

/**
 * How long Undo can restore a deletion: for as long as the protocol is open, or
 * until the researcher stops editing it.
 */
export type UndoScope = 'whileOpen' | 'whileEditing';

const CONFIRMATIONS = {
  whileOpen: {
    attribute: deletionMessages.confirmDeleteAttribute,
    type: deletionMessages.confirmDeleteType,
    layout: deletionMessages.confirmDeleteLayout,
  },
  whileEditing: {
    attribute: deletionMessages.confirmDeleteAttributeWhileEditing,
    type: deletionMessages.confirmDeleteTypeWhileEditing,
    layout: deletionMessages.confirmDeleteLayoutWhileEditing,
  },
} as const;

/**
 * Deletes parts of the codebook, each after a confirmation. Used inside a
 * `ProtocolBuilder`.
 */
export const useCodebookDeletion = (
  undoScope: UndoScope,
  sectionsOf: (protocol: CurrentProtocol) => readonly CodebookSection[],
) => {
  const { adapter, protocol } = useEditorHost();
  const { confirm } = useDialog();
  const { deleteDynamicAttribute: removeDynamicAttribute } =
    useCodebookDynamicAttributes();
  const confirmations = CONFIRMATIONS[undoScope];
  const sections = useCallback(
    () => sectionsOf(protocol.getSnapshot().protocol),
    [protocol, sectionsOf],
  );

  const ask = useCallback(
    ({ title, description, values, remove, focusAfter, onDeleted }: Deletion) =>
      void confirm({
        // Fixed action strings: a name is authored by the researcher and may
        // be one long word, which belongs in the body, where it wraps.
        title: createElement(AppMessage, { message: title }),
        description: createElement(AppMessage, {
          message: description,
          values,
        }),
        confirmLabel: createElement(AppMessage, { message: title }),
        cancelLabel: createElement(AppMessage, {
          message: commonMessages.cancel,
        }),
        intent: 'destructive',
        finalFocus: returnFocus(focusAfter),
        // The dialog stays open and shows the message of an `Error`.
        onConfirm: async () => {
          const refusal = await remove(protocol.getSnapshot().protocolId);
          if (refusal !== undefined) throw new Error(refusal);
          onDeleted?.();
        },
      }),
    [confirm, protocol],
  );

  const deleteAttribute = useCallback(
    (
      subject: EntityRef,
      attribute: Readonly<{ id: string; name: string }>,
      focusAfter: () => HTMLElement | null,
      onDeleted?: () => void,
    ) =>
      ask({
        title: deletionMessages.deleteAttribute,
        description: confirmations.attribute,
        values: { name: attribute.name },
        remove: (protocolId) =>
          deleteUnused(
            () => attributeInUse(sections(), subject, attribute.id),
            () =>
              hostRefusal(
                attempt(adapter, 'RefactorDeleteVariable', {
                  protocolId,
                  subject:
                    subject.entity === 'ego'
                      ? { entity: 'ego' }
                      : { entity: subject.entity, type: subject.type },
                  variableId: attribute.id,
                }),
              ),
          ),
        focusAfter,
        onDeleted,
      }),
    [adapter, ask, confirmations, sections],
  );

  const deleteDynamicAttribute = useCallback(
    (
      owner: OwnerRef,
      { id, name }: Readonly<{ id: string; name: string }>,
      focusAfter: () => HTMLElement | null,
    ) =>
      ask({
        title: deletionMessages.deleteAttribute,
        description: confirmations.attribute,
        values: { name },
        remove: () =>
          deleteUnused(
            () => attributeInUse(sections(), owner, id),
            async () => {
              const outcome = await removeDynamicAttribute(
                owner.type === undefined
                  ? { entity: owner.entity }
                  : { entity: owner.entity, type: owner.type },
                id,
              );
              return outcome.status === 'refused' ? outcome.message : undefined;
            },
          ),
        focusAfter,
      }),
    [ask, confirmations, removeDynamicAttribute, sections],
  );

  const deleteType = useCallback(
    (
      { entity, type }: Extract<EntityRef, { type: string }>,
      name: string,
      focusAfter: () => HTMLElement | null,
    ) =>
      ask({
        title: deletionMessages.deleteType,
        description: confirmations.type,
        values: { entity, name },
        remove: (protocolId) =>
          deleteUnused(
            () =>
              typeInUse(
                sections(),
                { entity, type },
                protocol.getSnapshot().protocol.codebook,
              ),
            () =>
              hostRefusal(
                attempt(adapter, 'RefactorDeleteEntityType', {
                  protocolId,
                  entity,
                  typeId: type,
                }),
              ),
          ),
        focusAfter,
      }),
    [adapter, ask, confirmations, protocol, sections],
  );

  const deleteLayout = useCallback(
    (
      { id, name }: Readonly<{ id: string; name: string }>,
      focusAfter: () => HTMLElement | null,
    ) =>
      ask({
        title: deletionMessages.deleteLayout,
        description: confirmations.layout,
        values: { name },
        remove: (protocolId) =>
          deleteUnused(
            () => layoutInUse(sections(), id),
            () =>
              hostRefusal(
                attempt(adapter, 'Delete', {
                  protocolId,
                  sectionId: sectionId({
                    kind: 'codebookLayout',
                    layoutId: id,
                  }),
                }),
              ),
          ),
        focusAfter,
      }),
    [adapter, ask, confirmations, sections],
  );

  return { deleteAttribute, deleteDynamicAttribute, deleteType, deleteLayout };
};
