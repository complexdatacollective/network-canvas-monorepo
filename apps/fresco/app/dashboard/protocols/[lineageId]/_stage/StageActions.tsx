'use client';

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';

import { defineMessages, formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { useStageDraftStore } from '@codaco/protocol-builder/form/stageDraftStore';
import { useStageEditorForm } from '@codaco/protocol-builder/form/stageEditorContext';
import type { StageEditorActionContext } from '@codaco/protocol-builder/stage-editor-contract';
import { useOpenStageStore } from '@codaco/protocol-builder/stagePage/openStageStore';

import {
  type PreviewSource,
  usePreviewSource,
  useStageToolbar,
} from '../_shell/PageSlots';
import { useProtocol } from '../_shell/ProtocolContext';

const messages = defineMessages({
  preview: {
    id: 'fresco.StageActions.preview',
    defaultMessage: 'Preview this stage',
    description:
      'Accessible name of the Preview button while a stage is open. The preview starts at this stage.',
  },
  refused: {
    id: 'fresco.StageActions.refused',
    defaultMessage:
      'This stage has problems. Correct them, and then choose Preview again.',
    description:
      'Reason why an open stage cannot be previewed: something in it is missing or wrong. The form shows the problems.',
  },
  standing: {
    id: 'fresco.StageActions.standing',
    defaultMessage:
      'The protocol has problems outside this stage. Correct them before you preview this stage.',
    description:
      'Reason why an open stage cannot be previewed: another part of the protocol has something to correct.',
  },
});

/** Publishes the draft of the stage for the parts of the page around it. */
const usePublishedDraft = () => {
  const openStage = useOpenStageStore();
  const draftStore = useStageDraftStore();
  const { identity, creation, mapDocuments } = useStageEditorForm();

  useEffect(() => {
    if (draftStore === undefined) return undefined;
    const publish = () => {
      const { interfaceText, codebook, unsaved, editing } =
        draftStore.getSnapshot();
      openStage.publish({
        open: true,
        editing,
        dirty: unsaved,
        // Half finished, it may not be a valid stage, and nothing reads it.
        stage: undefined,
        interfaceText,
        codebook,
      });
    };
    publish();
    const unsubscribe = draftStore.subscribe(publish);
    return () => {
      unsubscribe();
      openStage.close();
    };
  }, [draftStore, openStage]);

  const isNew = creation !== undefined;
  useEffect(
    () =>
      isNew ? undefined : openStage.registerStage(identity.id, mapDocuments),
    [identity.id, isNew, mapDocuments, openStage],
  );
  return useSyncExternalStore(
    openStage.subscribe,
    openStage.getSnapshot,
    openStage.getSnapshot,
  );
};

/** Puts the actions of the open stage in the shell. It draws nothing. */
export default function StageActions({
  formId,
  access,
  check,
  history,
  isRemoved,
  onCancel,
}: Pick<StageEditorActionContext, 'formId' | 'access' | 'check' | 'history'> & {
  /** Whether the protocol no longer contains the stage. */
  isRemoved: boolean;
  onCancel: () => void;
}) {
  const intl = useAppIntl();
  const { protocol, readOnly } = useProtocol();
  const { identity, creation } = useStageEditorForm();
  const isSubmitting = useFormStore((state) => state.isSubmitting);
  const { dirty } = usePublishedDraft();

  const isNew = creation !== undefined;
  // The editor cannot lose a stage that is not in the protocol yet.
  const isReadOnly = access === 'readOnly' || isRemoved || (isNew && readOnly);
  const canFinish = access === 'editing' && (dirty || isNew);
  useStageToolbar(
    useMemo(
      () => ({
        history,
        finish: isReadOnly
          ? null
          : { disabled: !canFinish, pending: isSubmitting, formId },
        onCancel,
      }),
      [history, isReadOnly, canFinish, isSubmitting, formId, onCancel],
    ),
  );

  const read = useCallback<PreviewSource['read']>(async () => {
    if (access === 'readOnly' && protocol !== null) return protocol;
    const result = await check.settle({ reveal: true });
    if (result.previewable && result.preview) return result.preview.protocol;
    const { uncheckedReason, accepted } = result;
    if (uncheckedReason !== undefined) {
      return {
        blocked: formatMessageError(uncheckedReason, intl) ?? uncheckedReason,
      };
    }
    return {
      blocked: intl.formatMessage(
        accepted ? messages.standing : messages.refused,
      ),
    };
  }, [access, check, intl, protocol]);
  usePreviewSource(
    useMemo(
      () =>
        // A preview cannot start at a stage that the protocol does not contain.
        isRemoved
          ? null
          : {
              label: intl.formatMessage(messages.preview),
              startStageId: identity.id,
              read,
            },
      [identity.id, intl, isRemoved, read],
    ),
  );
  return null;
}
