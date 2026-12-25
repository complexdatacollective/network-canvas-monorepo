'use client';

import {
  type RefObject,
  useCallback,
  useMemo,
  useSyncExternalStore,
} from 'react';

import { defineMessages, formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { useStageEditorForm } from '@codaco/protocol-builder/form/stageEditorContext';
import { useStageIssues } from '@codaco/protocol-builder/issues/useStageIssues';
import type { StageEditorActionContext } from '@codaco/protocol-builder/stage-editor-contract';
import { useOpenStageStore } from '@codaco/protocol-builder/stagePage/openStageStore';

import {
  type PreviewSource,
  usePreviewSource,
  usePublishedStageIssues,
  usePublishedStageWork,
  useStageToolbar,
} from '../_shell/PageSlots';
import { useProtocol } from '../_shell/ProtocolContext';
import { useStageWork } from './useStageWork';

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

/** Gives the menu the issues of the stage, and the page around it its work. */
const usePublishedStage = ({
  sections,
  problems,
  elsewhere,
}: Pick<StageEditorActionContext, 'sections' | 'problems' | 'elsewhere'>) => {
  const { identity } = useStageEditorForm();
  const { stage, count, open, onOpenChange, openIssues, listed, finalFocus } =
    useStageIssues({
      sections,
      problems,
      elsewhere,
      clearance: 'calc(var(--protocol-covered-top) + 1rem)',
    });
  usePublishedStageIssues(
    useMemo(
      () => ({
        stage,
        count,
        open,
        onOpenChange,
        openIssues,
        listed,
        finalFocus,
      }),
      [stage, count, open, onOpenChange, openIssues, listed, finalFocus],
    ),
  );
  const read = useStageWork(sections);
  usePublishedStageWork(
    useMemo(() => ({ stageId: identity.id, read }), [identity.id, read]),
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
  isKept,
  onStaySaved,
  ...parts
}: Pick<
  StageEditorActionContext,
  | 'formId'
  | 'access'
  | 'check'
  | 'history'
  | 'sections'
  | 'problems'
  | 'elsewhere'
> & {
  onCancel: () => void;
  /** Whether the protocol no longer contains the stage. */
  isRemoved: boolean;
  /** The stage keeps changes that it may not save now. */
  isKept: boolean;
  /** Called by the page, once, when the save that asks for it succeeds. */
  onStaySaved: RefObject<(() => void) | null>;
}) {
  const intl = useAppIntl();
  const { protocol } = useProtocol();
  const { identity, creation, storeApi } = useStageEditorForm();
  usePublishedStage(parts);
  const isSubmitting = useFormStore((state) => state.isSubmitting);
  const openStage = useOpenStageStore();
  const { dirty } = useSyncExternalStore(
    openStage.subscribe,
    openStage.getSnapshot,
    openStage.getSnapshot,
  );

  const isNew = creation !== undefined;
  const isReadOnly = isKept || access === 'readOnly';
  const canFinish = access === 'editing' && (dirty || isNew);
  const save = useCallback(
    () =>
      new Promise<boolean>((resolve) => {
        let isSaved = false;
        onStaySaved.current = () => {
          isSaved = true;
        };
        // Submits as the button does. The store alone would not check fields.
        const unsubscribe = storeApi.subscribe(({ isSubmitting: isBusy }) => {
          if (isBusy) return;
          unsubscribe();
          onStaySaved.current = null;
          resolve(isSaved);
        });
        const form = document.getElementById(formId);
        if (form instanceof HTMLFormElement) form.requestSubmit();
      }),
    [formId, onStaySaved, storeApi],
  );
  const hasChanges = canFinish && dirty;
  useStageToolbar(
    useMemo(
      () => ({
        history,
        finish: isReadOnly
          ? null
          : {
              disabled: !canFinish,
              pending: isSubmitting,
              formId,
              save: hasChanges ? save : null,
            },
        onCancel,
      }),
      [
        history,
        isReadOnly,
        canFinish,
        isSubmitting,
        formId,
        hasChanges,
        save,
        onCancel,
      ],
    ),
  );

  const { result: checked } = useSyncExternalStore(
    check.subscribe,
    check.getSnapshot,
    check.getServerSnapshot,
  );
  const saved = useMemo(() => {
    const stageIndex =
      protocol?.stages.findIndex(({ id }) => id === identity.id) ?? -1;
    return protocol === null || stageIndex === -1
      ? undefined
      : { protocol, stageIndex };
  }, [identity.id, protocol]);
  const shown = access === 'readOnly' && !isNew ? saved : undefined;
  const start = shown ?? checked?.preview ?? saved;
  const read = useCallback<PreviewSource['read']>(async () => {
    if (shown) {
      return { protocol: shown.protocol, startStage: shown.stageIndex };
    }
    const result = await check.settle({ reveal: true });
    if (result.previewable && result.preview) {
      return {
        protocol: result.preview.protocol,
        startStage: result.preview.stageIndex,
      };
    }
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
  }, [check, intl, shown]);
  usePreviewSource(
    useMemo(
      () =>
        // A preview cannot start at a stage that the protocol does not contain.
        isRemoved
          ? null
          : {
              label: intl.formatMessage(messages.preview),
              start,
              read,
            },
      [intl, isRemoved, read, start],
    ),
  );
  return null;
}
