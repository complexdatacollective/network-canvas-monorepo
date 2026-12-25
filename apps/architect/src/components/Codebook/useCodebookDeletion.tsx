import { createElement, useCallback } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { AppMessage } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { ensureError } from '@codaco/shared-consts';
import { useAppDispatch } from '~/ducks/hooks';
import {
  deleteDynamicAttributeAsync,
  deleteLayoutAsync,
  deleteTypeAsync,
  deleteVariableAsync,
} from '~/ducks/modules/protocol/codebook';

import type { EntityRef, OwnerRef } from './codebookLinks';

export const deletionMessages = defineMessages({
  deleteAttribute: {
    id: 'architect.codebook.variables.deleteAttribute',
    defaultMessage: 'Delete attribute',
    description:
      'Title of the dialog, and label of its destructive confirm button, for deleting a codebook variable (attribute) from a node type, edge type or ego. Delete is a verb.',
  },
  confirmDeleteAttribute: {
    id: 'architect.codebook.variables.areYouSureYouWantTo',
    defaultMessage:
      'Are you sure you want to delete the attribute “{name}”? You can restore it with Undo while this protocol remains open.',
    description:
      'Body of the confirmation dialog for deleting a codebook variable (attribute). name is the variable name, shown in quotation marks. Notes that Undo can restore it while the protocol stays open.',
  },
  deleteType: {
    id: 'architect.codebook.entityType.deleteType',
    defaultMessage: 'Delete type',
    description:
      'Title of the dialog, and label of its destructive confirm button, for deleting a node type or edge type from the codebook. Delete is a verb.',
  },
  confirmDeleteType: {
    id: 'architect.codebook.entityType.areYouSureYouWantTo',
    defaultMessage:
      'Are you sure you want to delete the {entity, select, node {node} edge {edge} other {ego}} type “{name}”? You can restore it with Undo while this protocol remains open.',
    description:
      'Body of the confirmation dialog for deleting a node type or edge type. entity is node, edge or ego, selecting the word before type; name is the type name, shown in quotation marks. Notes that Undo can restore it while the protocol stays open.',
  },
  deleteLayout: {
    id: 'architect.codebook.layouts.deleteLayout',
    defaultMessage: 'Delete layout',
    description:
      'Button in the open row of an unused layout on the Codebook page of Architect, and the title and confirm button of the dialog that it opens. Delete is a verb. A layout is a named set of node positions. Read by the researcher who designs the protocol.',
  },
  confirmDeleteLayout: {
    id: 'architect.codebook.layouts.confirmDelete',
    defaultMessage:
      'Are you sure you want to delete the layout “{name}”? You can restore it with Undo while this protocol remains open.',
    description:
      'Text of the dialog that asks the researcher in Architect to confirm deleting a layout from the codebook. name is the name of the layout, shown in quotation marks.',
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
  remove: () => Promise<unknown>;
  focusAfter: () => HTMLElement | null;
  onDeleted?: (() => void) | undefined;
}>;

/**
 * Deletes parts of the codebook, each after a confirmation. All of them are
 * inside the protocol's timeline, so Undo restores what was deleted, as the
 * confirmations say.
 */
export const useCodebookDeletion = () => {
  const dispatch = useAppDispatch();
  const { confirm } = useDialog();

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
        // A refusal stays in the dialog, which shows the message of an
        // `Error` and no other value's.
        onConfirm: async () => {
          try {
            await remove();
          } catch (error) {
            throw ensureError(error);
          }
          onDeleted?.();
        },
      }),
    [confirm],
  );

  const deleteAttribute = useCallback(
    (
      { entity, type }: EntityRef,
      attribute: Readonly<{ id: string; name: string }>,
      focusAfter: () => HTMLElement | null,
      onDeleted?: () => void,
    ) =>
      ask({
        title: deletionMessages.deleteAttribute,
        description: deletionMessages.confirmDeleteAttribute,
        values: { name: attribute.name },
        // `.unwrap()` re-throws a refusal; without it the promise resolves
        // and the dialog reports a deletion that never happened.
        remove: () =>
          dispatch(
            deleteVariableAsync({
              entity,
              ...(type === undefined ? {} : { type }),
              variable: attribute.id,
            }),
          ).unwrap(),
        focusAfter,
        onDeleted,
      }),
    [ask, dispatch],
  );

  const deleteDynamicAttribute = useCallback(
    (
      { entity, type }: OwnerRef,
      { id, name }: Readonly<{ id: string; name: string }>,
      focusAfter: () => HTMLElement | null,
    ) =>
      ask({
        title: deletionMessages.deleteAttribute,
        description: deletionMessages.confirmDeleteAttribute,
        values: { name },
        remove: () =>
          dispatch(deleteDynamicAttributeAsync({ entity, type, id })).unwrap(),
        focusAfter,
      }),
    [ask, dispatch],
  );

  const deleteType = useCallback(
    (
      { entity, type }: Extract<EntityRef, { type: string }>,
      name: string,
      focusAfter: () => HTMLElement | null,
    ) =>
      ask({
        title: deletionMessages.deleteType,
        description: deletionMessages.confirmDeleteType,
        values: { entity, name },
        remove: () => dispatch(deleteTypeAsync({ entity, type })).unwrap(),
        focusAfter,
      }),
    [ask, dispatch],
  );

  const deleteLayout = useCallback(
    (
      { id, name }: Readonly<{ id: string; name: string }>,
      focusAfter: () => HTMLElement | null,
    ) =>
      ask({
        title: deletionMessages.deleteLayout,
        description: deletionMessages.confirmDeleteLayout,
        values: { name },
        remove: () => dispatch(deleteLayoutAsync({ layoutId: id })).unwrap(),
        focusAfter,
      }),
    [ask, dispatch],
  );

  return { deleteAttribute, deleteDynamicAttribute, deleteType, deleteLayout };
};
