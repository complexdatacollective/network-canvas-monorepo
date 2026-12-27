import { ArrowLeft, Check, Loader2, X } from 'lucide-react';
import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useLocation } from 'wouter';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages, formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import HistoryToolbarGroup from '@codaco/fresco-ui/HistoryToolbarGroup';
import {
  defineToolbarChild,
  ToolbarButton,
  type ToolbarButtonProps,
  ToolbarSeparator,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { useStageEditorForm } from '@codaco/protocol-builder/form/stageEditorContext';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import type { PreviewStart } from '@codaco/protocol-builder/preview/previewStart';
import PreviewToolbarGroup from '@codaco/protocol-builder/preview/PreviewToolbarGroup';
import type {
  StageElsewhereStore,
  StageHistoryStore,
  StageProblemsStore,
  StageSectionsStore,
} from '@codaco/protocol-builder/stage-editor-contract';
import type { PreviewBlock } from '@codaco/protocol-builder/stagePage/previewBlock';
import { useAnnounceNewLabel } from '@codaco/protocol-builder/stagePage/useAnnounceNewLabel';
import { useStageUndoRedo } from '@codaco/protocol-builder/stagePage/useStageUndoRedo';
import { useIssuesToolbarControl } from '~/components/Issues';
import { useReviewProtocolToolbarAction } from '~/components/ProtocolReview/ReviewProtocolAction';
import { useProtocolAccessMode } from '~/hooks/useProtocolAccessMode';
import { useStageDraft } from '~/protocolBuilder/editorDrafts';
import { getProtocolName } from '~/selectors/protocol';

import { useActionToolbar } from './ActionToolbar';
import Breadcrumb, { type BreadcrumbItem } from './Breadcrumb';
import NavShell from './NavShell';
import { returnToStagesMessages } from './returnToStagesMessages';

const chromeMessages = defineMessages({
  untitledProtocol: {
    id: 'architect.chrome.projectNav.stageEditorNav.untitledProtocol',
    defaultMessage: 'Untitled protocol',
    description:
      'Name shown in the top bar breadcrumb of the stage editor when the open protocol has no name yet.',
  },
});
const messages = defineMessages({
  finishedEditing: {
    id: 'architect.projectNav.stageEditorNav.finishedEditing',
    defaultMessage: 'Finished Editing',
    description:
      'Button in the stage editor toolbar that saves the stage and returns to the Stages page. Finished is the past tense: the researcher has finished editing.',
  },
  previewNeedsFixes: {
    id: 'architect.projectNav.stageEditorNav.fixIssuesBeforePreview',
    defaultMessage:
      'Fix the issues listed in the toolbar before you preview this stage.',
    description:
      'Shown when the researcher points at or focuses the Preview button in the stage editor toolbar while it is unavailable because the stage has problems. The issues are listed by the button at the end of the same toolbar, whose label is their number, such as “2 issues”.',
  },
  previewNeedsFinishing: {
    id: 'architect.projectNav.stageEditorNav.previewNeedsFinishing',
    defaultMessage: 'Finish this stage before you preview it.',
    description:
      'Shown when the researcher points at or focuses the Preview button in the stage editor toolbar while it is unavailable because the stage is not finished yet, for example because a required setting is empty. A stage is one step of an interview.',
  },
  previewChecking: {
    id: 'architect.projectNav.stageEditorNav.previewChecking',
    defaultMessage: 'Checking this stage for problems…',
    description:
      'Shown when the researcher points at or focuses the Preview button in the stage editor toolbar while the editor checks the stage for the first time after it opens, which takes a moment. The button is unavailable until the check finishes. A stage is one step of an interview.',
  },
  previewProtocolProblems: {
    id: 'architect.projectNav.stageEditorNav.previewProtocolProblems',
    defaultMessage:
      'This protocol has problems outside this stage, so this stage cannot be previewed.',
    description:
      'Shown when the researcher points at or focuses the Preview button in the stage editor toolbar while it is unavailable because parts of the protocol other than this stage have problems that were there before the stage was opened. Architect refuses changes that leave a protocol with problems, so this appears only for a protocol that was stored with problems. A stage is one step of an interview.',
  },
});

type StageEditorNavProps = {
  stageName: string;
  onCancel: () => void;
};

/**
 * The stage editor's own header: where the researcher is, and the way back.
 *
 * Rendered above the editor rather than in its action slot, because it is a
 * sticky bar at the top of the page and the slot sits at the foot of the form.
 * The toolbar below is the other half of this chrome, and it does sit in the
 * slot — it has to be inside the stage form to submit it.
 */
const StageEditorNav = ({ stageName, onCancel }: StageEditorNavProps) => {
  const intl = useAppIntl();
  const protocolName = useSelector(getProtocolName);

  const breadcrumbItems: BreadcrumbItem[] = [
    {
      label:
        protocolName ?? intl.formatMessage(chromeMessages.untitledProtocol),
      onClick: onCancel,
    },
    { label: stageName },
  ];

  return <NavShell leading={<Breadcrumb items={breadcrumbItems} />} />;
};

/**
 * "Finished Editing" submits the stage form. The gating is the browser's:
 * `useForm` validates every registered field and only calls `onSubmit` when
 * they all pass. Opening the issues panel here covers a repeat attempt, where
 * the error set is unchanged so the auto-open effect does not re-fire.
 */
type FinishedEditingControlProps = {
  formId: string;
  openIssues: () => void;
  isSubmitting: boolean;
  canCommit: boolean;
  ref?: ToolbarButtonProps['ref'];
};

const FinishedEditingControl = defineToolbarChild(
  function FinishedEditingControl({
    formId,
    openIssues,
    isSubmitting,
    canCommit,
    ref,
  }: FinishedEditingControlProps) {
    const intl = useAppIntl();
    return (
      <ToolbarButton
        ref={ref}
        form={formId}
        type="submit"
        variant="default"
        color="primary"
        collapsible="last"
        icon={isSubmitting ? <Loader2 className="animate-spin" /> : <Check />}
        disabled={!canCommit || isSubmitting}
        aria-busy={isSubmitting}
        onClick={openIssues}
      >
        {intl.formatMessage(messages.finishedEditing)}
      </ToolbarButton>
    );
  },
);

/**
 * The way out of the stage without saving it. It is called Cancel only where
 * there is something to save, and so only beside Finished Editing. One button
 * under one key, so that it keeps focus when an undo changes what it is called.
 */
type LeaveControlProps = {
  hasSomethingToSave: boolean;
  onLeave: () => void;
  ref?: ToolbarButtonProps['ref'];
};

const LeaveControl = defineToolbarChild(function LeaveControl({
  hasSomethingToSave,
  onLeave,
  ref,
}: LeaveControlProps) {
  const intl = useAppIntl();
  const label = intl.formatMessage(
    hasSomethingToSave
      ? commonMessages.cancel
      : returnToStagesMessages.returnToStages,
  );
  const announceNewLabel = useAnnounceNewLabel(label);
  return (
    <ToolbarButton
      ref={ref}
      {...announceNewLabel}
      icon={
        hasSomethingToSave ? <X /> : <ArrowLeft className="rtl:-scale-x-100" />
      }
      collapsible
      onClick={onLeave}
    >
      {label}
    </ToolbarButton>
  );
});

export type StageEditorToolbarProps = Readonly<{
  /** The DOM id of the stage form this toolbar's save control submits. */
  formId: string;
  /** Whether the editor opened on a stage this tab may not write. */
  readOnly: boolean;
  /** The refusals no section answers for, for the issues panel. */
  problems: StageProblemsStore;
  /** The stage's sections, whose problems the issues panel lists too. */
  sections: StageSectionsStore;
  /** The problems the draft causes elsewhere, which the issues panel lists. */
  elsewhere?: StageElsewhereStore;
  /** The changes made since the stage was opened, for Undo and Redo. */
  history: StageHistoryStore;
  onCancel: () => void;
  onPreview: () => void;
  /** Why the stage cannot be previewed now, or undefined while it can. */
  previewBlock: PreviewBlock | undefined;
  /** What the last check would preview, or undefined when it would not. */
  previewStart: PreviewStart | undefined;
  isOpeningPreview: boolean;
}>;

/**
 * The stage editor's actions and its ways out, published to the toolbars along
 * the foot of the window.
 *
 * Rendered inside the editor's action slot, which is inside the stage form: the
 * save control is a `<button form={formId} type="submit">` and the issues
 * panel lists that form's own field errors, so neither can be assembled from
 * outside it.
 */
export const StageEditorToolbar = ({
  formId,
  readOnly,
  problems,
  sections,
  elsewhere,
  history,
  onCancel,
  onPreview,
  previewBlock,
  previewStart,
  isOpeningPreview,
}: StageEditorToolbarProps) => {
  const intl = useAppIntl();
  const {
    control: issuesControl,
    openIssues,
    listed,
  } = useIssuesToolbarControl(problems, sections, elsewhere);
  // Why the stage cannot be previewed, from the editor's own check. A refused
  // draft is sent to the Issues list only while that list is on screen with
  // its problems. Every problem the researcher caused is listed at once; a
  // value not given yet refuses the draft and is listed only once a save or a
  // preview has been refused, and until then the stage is simply not
  // finished.
  const previewUnavailable = ((): string | undefined => {
    if (previewBlock === undefined) return undefined;
    switch (previewBlock.reason) {
      case 'checking':
        return intl.formatMessage(messages.previewChecking);
      case 'unchecked':
        return (
          formatMessageError(previewBlock.message, intl) ?? previewBlock.message
        );
      case 'standing':
        return intl.formatMessage(messages.previewProtocolProblems);
      case 'refused':
        return intl.formatMessage(
          listed ? messages.previewNeedsFixes : messages.previewNeedsFinishing,
        );
    }
    return undefined;
  })();
  const [location] = useLocation();
  const isSubmitting = useFormStore((state) => state.isSubmitting);
  const hasUnsavedChanges = useStageDraft((draft) => draft.dirty);
  // A new stage is always something to save — saving it is what adds it —
  // even while it holds nothing the researcher would lose by cancelling.
  const isNewStage = useStageEditorForm().creation !== undefined;
  const hasSomethingToSave = hasUnsavedChanges || isNewStage;
  // A tab demoted while it was in the stage editor keeps that editor (see
  // ProtocolRouteGuard) so the draft is not thrown away, but it must not be
  // able to commit: this is the one action that claims to make work durable,
  // and the library write behind it would be dropped. `readOnly` is the same
  // answer given by the host at the moment the stage was opened, which is what
  // a tab that was already demoted then gets.
  // ProtocolLockBanner sits directly above and names the ways forward.
  const accessMode = useProtocolAccessMode();
  const canCommit = !readOnly && accessMode === 'editable';
  // The review, once there is one, opened on what is left to fix here.
  const reviewControl = useReviewProtocolToolbarAction(
    location,
    accessMode === 'editable' ? 'authoring' : 'locked',
  );

  const { preview } = useEditorHost();
  const isChecking = previewBlock?.reason === 'checking';

  const { canUndo, canRedo, undo, redo } = useStageUndoRedo(history);
  const showHistoryActions = canUndo || canRedo;

  const toolbarProps = useMemo(
    () => ({
      actions: [
        <PreviewToolbarGroup
          key="preview"
          preview={preview}
          start={previewStart}
          isOpening={isOpeningPreview}
          unavailableReason={previewUnavailable}
          isChecking={isChecking}
          onPreview={onPreview}
        />,
        reviewControl,
      ],
      issues: issuesControl,
      // Undo and Redo as the pages of the protocol have them, under the same
      // keys, so that they stay where they are when both pages show them.
      navigation: [
        showHistoryActions ? (
          <HistoryToolbarGroup
            key="history"
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={undo}
            onRedo={redo}
          />
        ) : null,
        showHistoryActions ? (
          <ToolbarSeparator key="history-separator" />
        ) : null,
        <LeaveControl
          key="leave"
          hasSomethingToSave={hasSomethingToSave}
          onLeave={onCancel}
        />,
        hasSomethingToSave ? (
          <FinishedEditingControl
            key="finished-editing"
            formId={formId}
            openIssues={openIssues}
            isSubmitting={isSubmitting}
            canCommit={canCommit}
          />
        ) : null,
      ],
    }),
    [
      canCommit,
      canRedo,
      canUndo,
      formId,
      hasSomethingToSave,
      isChecking,
      isOpeningPreview,
      isSubmitting,
      issuesControl,
      onCancel,
      onPreview,
      openIssues,
      preview,
      previewStart,
      previewUnavailable,
      redo,
      reviewControl,
      showHistoryActions,
      undo,
    ],
  );

  useActionToolbar(toolbarProps);

  return null;
};

const NO_PREVIEW = () => undefined;

/**
 * The stage editor's toolbars while the editor reads its stage, before
 * `StageEditorToolbar` can say anything about it: the controls that every
 * stage has. They keep Preview and the navigation toolbar in place as the
 * researcher goes from the Stages page to a stage.
 */
export const StageEditorOpeningToolbar = ({
  isNewStage,
  onCancel,
}: Readonly<{ isNewStage: boolean; onCancel: () => void }>) => {
  const intl = useAppIntl();
  const [location] = useLocation();
  const accessMode = useProtocolAccessMode();
  const reviewControl = useReviewProtocolToolbarAction(
    location,
    accessMode === 'editable' ? 'authoring' : 'locked',
  );
  const { preview } = useEditorHost();
  const toolbarProps = useMemo(
    () => ({
      actions: [
        <PreviewToolbarGroup
          key="preview"
          preview={preview}
          start={undefined}
          isOpening={false}
          unavailableReason={intl.formatMessage(messages.previewChecking)}
          isChecking
          onPreview={NO_PREVIEW}
        />,
        reviewControl,
      ],
      navigation: [
        <LeaveControl
          key="leave"
          hasSomethingToSave={isNewStage}
          onLeave={onCancel}
        />,
      ],
    }),
    [intl, isNewStage, onCancel, preview, reviewControl],
  );

  useActionToolbar(toolbarProps);

  return null;
};

export default StageEditorNav;
