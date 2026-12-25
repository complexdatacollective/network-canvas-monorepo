import { useMemo, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useToast } from '@codaco/fresco-ui/Toast';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import type { EditOutcome } from '@codaco/protocol-builder/host/editorHost';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import { usePreviewLauncher } from '@codaco/protocol-builder/preview/usePreviewLauncher';
import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import {
  type MapItem,
  mapItems,
  stagesOf,
} from '~/lib/protocol-editing/map/mapItems';
import {
  type DeletionBlock,
  deletionBlock,
  type MapPlace,
  type StageMove,
  withMoves,
  withoutSkipLogic,
} from '~/lib/protocol-editing/map/places';
import {
  chooseInterfacePath,
  protocolPath,
  skipLogicPath,
} from '~/lib/protocol-editing/paths';

import { useProtocol } from '../_shell/ProtocolContext';
import { itemButton } from './mapElements';

const messages = defineMessages({
  notMoved: {
    id: 'fresco.useStageActions.notMoved',
    defaultMessage: 'The stage was not moved',
    description:
      'Title of a message that is shown when a stage could not be moved to another place in the order of the stages.',
  },
  notDuplicated: {
    id: 'fresco.useStageActions.notDuplicated',
    defaultMessage: 'The stage was not duplicated',
    description:
      'Title of a message that is shown when a stage was not copied.',
  },
  removeSkipLogicTitle: {
    id: 'fresco.useStageActions.removeSkipLogicTitle',
    defaultMessage: 'Remove the skip logic of “{stage}”?',
    description:
      'Title of the dialog that asks whether to remove the skip logic of a stage. stage is the name of the stage.',
  },
  removeSkipLogicDescription: {
    id: 'fresco.useStageActions.removeSkipLogicDescription',
    defaultMessage:
      'The stage is then always shown. You can restore the skip logic with Undo until you stop editing this protocol.',
    description:
      'Body of the dialog that asks whether to remove the skip logic of a stage.',
  },
  removeSkipLogic: {
    id: 'fresco.useStageActions.removeSkipLogic',
    defaultMessage: 'Remove skip logic',
    description: 'Button that removes the skip logic of a stage.',
  },
  skipLogicNotRemoved: {
    id: 'fresco.useStageActions.skipLogicNotRemoved',
    defaultMessage: 'The skip logic was not removed',
    description:
      'Title of a message that is shown when the skip logic of a stage could not be removed.',
  },
  changed: {
    id: 'fresco.useStageActions.changed',
    defaultMessage:
      'The protocol has changed in the meantime. Look at the stages, and then try again.',
    description:
      'Explains why a change to the stages of a protocol was not made.',
  },
  failed: {
    id: 'fresco.useStageActions.failed',
    defaultMessage: 'The change could not be saved. Try again.',
    description:
      'Explains why a change to the stages of a protocol was not made.',
  },
  copyName: {
    id: 'fresco.useStageActions.copyName',
    defaultMessage: '{stage} (copy)',
    description:
      'Name that a copy of a stage is given. stage is the name of the stage that was copied.',
  },
  deleteTitle: {
    id: 'fresco.useStageActions.deleteTitle',
    defaultMessage: 'Delete “{stage}”?',
    description:
      'Title of the dialog that asks whether to delete a stage. stage is the name of the stage.',
  },
  deleteDescription: {
    id: 'fresco.useStageActions.deleteDescription',
    defaultMessage:
      'You can restore it with Undo until you stop editing this protocol.',
    description: 'Body of the dialog that asks whether to delete a stage.',
  },
  deleteStage: {
    id: 'fresco.useStageActions.deleteStage',
    defaultMessage: 'Delete stage',
    description: 'Button that deletes a stage.',
  },
  notDeleted: {
    id: 'fresco.useStageActions.notDeleted',
    defaultMessage: 'The stage could not be deleted. Try again.',
    description:
      'Shown in the dialog that asks whether to delete a stage, when the stage could not be deleted.',
  },
  blockedTitle: {
    id: 'fresco.useStageActions.blockedTitle',
    defaultMessage: '“{stage}” cannot be deleted',
    description:
      'Title of the dialog that says why a stage cannot be deleted. stage is the name of the stage.',
  },
  blockedBySkips: {
    id: 'fresco.useStageActions.blockedBySkips',
    defaultMessage:
      'The skip logic of {stages} leads to this stage. Change that skip logic first.',
    description:
      'Reason why a stage cannot be deleted. stages is the name of another stage, or a list of names, each in quotation marks.',
  },
  quoted: {
    id: 'fresco.useStageActions.quoted',
    defaultMessage: '“{stage}”',
    description:
      'The name of a stage in quotation marks, as part of a list of names.',
  },
  blockedAsLast: {
    id: 'fresco.useStageActions.blockedAsLast',
    defaultMessage:
      'It is the only stage that ends the interview. Add another finish stage first.',
    description: 'Reason why a stage cannot be deleted.',
  },
  blockedByPedigree: {
    id: 'fresco.useStageActions.blockedByPedigree',
    defaultMessage:
      'The pedigree that is created on this stage is shown by {stages}. Change or delete those stages first.',
    description:
      'Reason why a stage cannot be deleted. stages is the name of another stage, or a list of names, each in quotation marks.',
  },
  moved: {
    id: 'fresco.useStageActions.moved',
    defaultMessage: '“{stage}” is now after “{previous}”.',
    description:
      'Spoken by a screen reader after a stage was moved. stage is the name of the stage, and previous is the name of the stage before it.',
  },
  movedToStart: {
    id: 'fresco.useStageActions.movedToStart',
    defaultMessage: '“{stage}” is now the first stage.',
    description:
      'Spoken by a screen reader after a stage was moved. stage is the name of the stage.',
  },
  duplicated: {
    id: 'fresco.useStageActions.duplicated',
    defaultMessage: 'A copy was added after “{stage}”.',
    description:
      'Spoken by a screen reader after a stage was copied. stage is the name of the stage that was copied.',
  },
  skipLogicRemoved: {
    id: 'fresco.useStageActions.skipLogicRemoved',
    defaultMessage: 'The skip logic of “{stage}” was removed.',
    description:
      'Spoken by a screen reader after the skip logic of a stage was removed. stage is the name of the stage.',
  },
  ok: {
    id: 'fresco.useStageActions.ok',
    defaultMessage: 'OK',
    description:
      'Button that closes the dialog that says why a stage cannot be deleted.',
  },
});

export type StageActions = Readonly<{
  open: (stageId: string) => void;
  openSkipLogic: (stageId: string) => void;
  /** Leads to the choice of an interface for a stage at this position. */
  add: (position: number) => void;
  insert: (stageId: string, side: 'before' | 'after') => void;
  preview: (stageId: string) => void;
  duplicate: (stageId: string) => void;
  /** Asks first. */
  removeSkipLogic: (stageId: string) => void;
  /** Asks first, or says why the stage cannot be deleted. */
  remove: (stageId: string) => void;
  move: (stageId: string, place: MapPlace) => void;
}>;

/**
 * What a person can do with the stages on the map. A stage that is moved is
 * shown in its new place at once, and returns if the move is not saved.
 */
export const useStageActions = ({
  protocol: stored,
  announce,
  focusItem,
}: Readonly<{
  protocol: CurrentProtocol;
  announce: (sentence: string) => void;
  /** Focuses an item of the map as soon as it is there. */
  focusItem: (itemId: string) => void;
}>): Readonly<{
  protocol: CurrentProtocol;
  items: readonly MapItem[];
  actions: StageActions;
}> => {
  const intl = useAppIntl();
  const { add: addToast } = useToast();
  const { openDialog, confirm } = useDialog();
  const { push } = useGuardedRouter();
  const { adapter, edit, protocol: store } = useEditorHost();
  const { summary, source } = useProtocol();
  const [moves, setMoves] = useState<readonly StageMove[]>([]);
  const { lineageId } = summary;
  const protocol = useMemo(() => withMoves(stored, moves), [stored, moves]);
  const items = useMemo(() => mapItems(protocol), [protocol]);
  const stages = stagesOf(items);
  const { preview } = usePreviewLauncher((stageId: string) => ({
    protocol,
    startStage: protocol.stages.findIndex(({ id }) => id === stageId),
  }));

  const nameOf = (stageId: string) =>
    stages.find(({ id }) => id === stageId)?.label ?? '';

  /** Whether the change was made. Otherwise a message says that it was not. */
  const isDone = (outcome: EditOutcome, title: string) => {
    if (outcome.status === 'saved' || outcome.status === 'unchanged') {
      return true;
    }
    addToast({
      title,
      description: intl.formatMessage(
        outcome.status === 'failed' ? messages.failed : messages.changed,
      ),
      variant: 'destructive',
    });
    return false;
  };

  const move = async (stageId: string, { beforeId }: MapPlace) => {
    const change: StageMove = { stageId, beforeId };
    setMoves((current) => [...current, change]);
    focusItem(stageId);
    const outcome = await edit({
      type: 'moveStage',
      stageId,
      beforeStageId: beforeId,
    });
    setMoves((current) => current.filter((one) => one !== change));
    if (!isDone(outcome, intl.formatMessage(messages.notMoved))) return;
    const others = stages.filter(({ id }) => id !== stageId);
    const at = others.findIndex(({ id }) => id === beforeId);
    const previous = at === -1 ? others.at(-1) : others[at - 1];
    announce(
      previous === undefined
        ? intl.formatMessage(messages.movedToStart, { stage: nameOf(stageId) })
        : intl.formatMessage(messages.moved, {
            stage: nameOf(stageId),
            previous: previous.label,
          }),
    );
  };

  const duplicate = async (stageId: string) => {
    const newStageId = createProtocolObjectId();
    const stage = nameOf(stageId);
    const outcome = await edit({
      type: 'duplicateStage',
      stageId,
      newStageId,
      label: intl.formatMessage(messages.copyName, { stage }),
    });
    if (!isDone(outcome, intl.formatMessage(messages.notDuplicated))) return;
    focusItem(newStageId);
    announce(intl.formatMessage(messages.duplicated, { stage }));
  };

  const removeSkipLogic = (stageId: string) => {
    const stage = nameOf(stageId);
    const decision = items.find(
      (item) => item.kind === 'decision' && item.guards === stageId,
    );
    return confirm({
      title: intl.formatMessage(messages.removeSkipLogicTitle, { stage }),
      description: intl.formatMessage(messages.removeSkipLogicDescription),
      confirmLabel: intl.formatMessage(messages.removeSkipLogic),
      intent: 'destructive',
      onConfirm: async () => {
        const { protocol: current, revision } = store.getSnapshot();
        const outcome = await edit({
          type: 'replaceProtocol',
          base: revision,
          protocol: withoutSkipLogic(current, stageId),
        });
        if (isDone(outcome, intl.formatMessage(messages.skipLogicNotRemoved))) {
          announce(intl.formatMessage(messages.skipLogicRemoved, { stage }));
        }
      },
      finalFocus: () => itemButton(decision?.id ?? '') ?? itemButton(stageId),
    });
  };

  const reasonOf = (block: DeletionBlock) => {
    if (block.kind === 'lastFinish') {
      return intl.formatMessage(messages.blockedAsLast);
    }
    const names = block.stageIds.map((id) =>
      intl.formatMessage(messages.quoted, { stage: nameOf(id) }),
    );
    return intl.formatMessage(
      block.kind === 'pedigree'
        ? messages.blockedByPedigree
        : messages.blockedBySkips,
      { stages: intl.formatList(names) },
    );
  };

  const remove = (stageId: string) => {
    const block = deletionBlock(protocol, stageId);
    const stage = nameOf(stageId);
    if (block !== null) {
      return openDialog({
        type: 'acknowledge',
        intent: 'info',
        title: intl.formatMessage(messages.blockedTitle, { stage }),
        description: reasonOf(block),
        finalFocus: () => itemButton(stageId),
        actions: {
          primary: { label: intl.formatMessage(messages.ok), value: true },
        },
      });
    }
    const index = stages.findIndex(({ id }) => id === stageId);
    const neighbour = stages[index + 1] ?? stages[index - 1];
    return confirm({
      title: intl.formatMessage(messages.deleteTitle, { stage }),
      description: intl.formatMessage(messages.deleteDescription),
      confirmLabel: intl.formatMessage(messages.deleteStage),
      intent: 'destructive',
      describeError: () => intl.formatMessage(messages.notDeleted),
      onConfirm: async () => {
        await adapter.rpcCall('Delete', {
          protocolId: store.getSnapshot().protocolId,
          sectionId: sectionId({ kind: 'stage', stageId }),
        });
      },
      finalFocus: () => itemButton(stageId) ?? itemButton(neighbour?.id ?? ''),
    });
  };

  const indexOf = (stageId: string) =>
    stages.findIndex(({ id }) => id === stageId);
  const add = (position: number) =>
    void push(chooseInterfacePath(lineageId, position));

  return {
    protocol,
    items,
    actions: {
      open: (stageId) =>
        void push(protocolPath(lineageId, source, { page: 'stage', stageId })),
      openSkipLogic: (stageId) =>
        void push(skipLogicPath(lineageId, source, stageId)),
      add,
      insert: (stageId, side) =>
        add(indexOf(stageId) + (side === 'after' ? 1 : 0)),
      preview: (stageId) => void preview(stageId),
      duplicate: (stageId) => void duplicate(stageId),
      removeSkipLogic: (stageId) => void removeSkipLogic(stageId),
      remove: (stageId) => void remove(stageId),
      move: (stageId, place) => void move(stageId, place),
    },
  };
};
