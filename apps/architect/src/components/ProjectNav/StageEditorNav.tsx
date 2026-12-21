import { Check, Eye, Loader2, Settings, X } from 'lucide-react';
import { type ReactNode, useId, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useLocation } from 'wouter';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages, formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import {
  defineToolbarChild,
  ToolbarButton,
  ToolbarGroup,
  ToolbarIconButton,
  ToolbarPopover,
  ToolbarSeparator,
  type ToolbarButtonProps,
} from '@codaco/fresco-ui/SegmentedToolbar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import { useStageEditorForm } from '@codaco/protocol-builder/form/stageEditorContext';
import type {
  StageElsewhereStore,
  StageProblemsStore,
  StageSectionsStore,
} from '@codaco/protocol-builder/stage-editor-contract';
import { useIssuesToolbarControl } from '~/components/Issues';
import { useReviewProtocolToolbarAction } from '~/components/ProtocolReview/ReviewProtocolAction';
import type { PreviewBlock } from '~/components/StageEditor/previewBlock';
import { useStageDraft } from '~/components/StageEditor/stageDraftBeacon';
import { useProtocolAccessMode } from '~/hooks/useProtocolAccessMode';
import { getProtocolName } from '~/selectors/protocol';

import { useActionToolbar } from './ActionToolbar';
import Breadcrumb, { type BreadcrumbItem } from './Breadcrumb';
import NavShell from './NavShell';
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
      'Button in the stage editor toolbar that saves the stage and returns to the timeline. Finished is the past tense: the researcher has finished editing.',
  },
  preview: {
    id: 'architect.projectNav.stageEditorNav.preview',
    defaultMessage: 'Preview',
    description:
      'Label of the stage editor toolbar button that opens a preview of the interview at the stage being edited. Preview is the action here.',
  },
  previewNeedsFixes: {
    id: 'architect.projectNav.stageEditorNav.previewNeedsFixes',
    defaultMessage:
      'Fix the problems listed under Issues before you preview this stage.',
    description:
      'Shown when the researcher points at or focuses the Preview button in the stage editor toolbar while it is unavailable because the stage has problems. Issues is the label of the toolbar button that lists those problems.',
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
  previewSettings: {
    id: 'architect.projectNav.stageEditorNav.previewSettings',
    defaultMessage: 'Preview settings',
    description:
      'Accessible name of the icon button next to the Preview button that opens the preview settings; read only by screen readers.',
  },
});

const previewButtonClassName =
  'bg-slate-blue! text-white! ui-enabled:hover:bg-slate-blue! ui-enabled:hover:text-white!';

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
        icon={isSubmitting ? <Loader2 className="animate-spin" /> : <Check />}
        className="bg-sea-green rounded-full text-white"
        disabled={!canCommit || isSubmitting}
        aria-busy={isSubmitting}
        onClick={openIssues}
      >
        {intl.formatMessage(messages.finishedEditing)}
      </ToolbarButton>
    );
  },
);

type PreviewControlProps = {
  label: string;
  isOpening: boolean;
  /**
   * Why the stage cannot be previewed now, or undefined while it can. Shown
   * as the button's tooltip, and read as its description, so that a keyboard
   * or screen-reader user who reaches the unavailable button hears it too.
   */
  unavailableReason: string | undefined;
  onPreview: () => void;
  ref?: ToolbarButtonProps['ref'];
};

/**
 * The Preview button. While the stage cannot be previewed it stays in the
 * toolbar's focus order (`aria-disabled`), and says why.
 */
const PreviewControl = defineToolbarChild(function PreviewControl({
  label,
  isOpening,
  unavailableReason,
  onPreview,
  ref,
}: PreviewControlProps) {
  const reasonId = useId();
  const button = (
    <ToolbarButton
      ref={ref}
      className={`${previewButtonClassName} relative rounded-e-none! focus-visible:z-10`}
      // The walkthrough's Preview step points at this button.
      data-walkthrough-control="preview"
      disabled={isOpening || unavailableReason !== undefined}
      aria-describedby={unavailableReason === undefined ? undefined : reasonId}
      icon={isOpening ? <Loader2 className="animate-spin" /> : <Eye />}
      onClick={onPreview}
    >
      {label}
      {/* The description only: a hidden element is left out of the name. */}
      {unavailableReason !== undefined && (
        <span hidden id={reasonId}>
          {unavailableReason}
        </span>
      )}
    </ToolbarButton>
  );
  if (unavailableReason === undefined) return button;
  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent>{unavailableReason}</TooltipContent>
    </Tooltip>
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
  onCancel: () => void;
  onPreview: () => void;
  previewLabel: string;
  previewOptionsContent?: ReactNode;
  /** Why the stage cannot be previewed now, or undefined while it can. */
  previewBlock: PreviewBlock | undefined;
  isOpeningPreview: boolean;
  /**
   * The walkthrough's control, if the stage has one: in a group with the
   * Issues control, between the editing actions and the preview.
   */
  walkthrough?: ReactNode;
}>;

/**
 * The stage editor's actions, published to the protocol toolbar.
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
  onCancel,
  onPreview,
  previewLabel,
  previewOptionsContent,
  previewBlock,
  isOpeningPreview,
  walkthrough,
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
  const [previewOptionsOpen, setPreviewOptionsOpen] = useState(false);
  const isSubmitting = useFormStore((state) => state.isSubmitting);
  const hasUnsavedChanges = useStageDraft((beacon) => beacon.dirty);
  // A new stage is always something to save — saving it is what adds it —
  // even while it holds nothing the researcher would lose by cancelling.
  const isNewStage = useStageEditorForm().creation !== undefined;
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

  const toolbarProps = useMemo(
    () => ({
      'aria-label': 'Stage editor actions',
      'children': [
        reviewControl,
        reviewControl ? <ToolbarSeparator key="review-separator" /> : null,
        <ToolbarGroup key="stage-editing" aria-label={'Editing actions'}>
          <ToolbarButton icon={<X />} collapsible onClick={onCancel}>
            {intl.formatMessage(commonMessages.cancel)}
          </ToolbarButton>
          {hasUnsavedChanges || isNewStage ? (
            <FinishedEditingControl
              key="finished-editing"
              formId={formId}
              openIssues={openIssues}
              isSubmitting={isSubmitting}
              canCommit={canCommit}
            />
          ) : null}
        </ToolbarGroup>,
        walkthrough || issuesControl ? (
          <ToolbarSeparator key="walkthrough-separator" />
        ) : null,
        walkthrough || issuesControl ? (
          <ToolbarGroup key="walkthrough" aria-label={'Issues and walkthrough'}>
            {issuesControl}
            {walkthrough}
          </ToolbarGroup>
        ) : null,
        <ToolbarSeparator key="stage-preview-separator" />,
        <ToolbarGroup
          key="stage-preview"
          aria-label={'Preview actions'}
          className="gap-[0.16em]"
        >
          <PreviewControl
            key="preview"
            isOpening={isOpeningPreview}
            label={
              isOpeningPreview
                ? previewLabel
                : intl.formatMessage(messages.preview)
            }
            // Why the stage cannot be previewed, which the researcher has to
            // be told: the button gives no other sign of it.
            unavailableReason={
              isOpeningPreview ? undefined : previewUnavailable
            }
            onPreview={onPreview}
          />
          <ToolbarPopover
            open={previewOptionsOpen}
            onOpenChange={setPreviewOptionsOpen}
            contentProps={{ side: 'top', align: 'end' }}
            trigger={
              <ToolbarIconButton
                aria-label={intl.formatMessage(messages.previewSettings)}
                className={`${previewButtonClassName} relative rounded-s-none! focus-visible:z-10 [&>.lucide]:-translate-x-0.5 rtl:[&>.lucide]:translate-x-0.5`}
                disabled={!previewOptionsContent}
                icon={<Settings />}
              />
            }
          >
            {previewOptionsContent}
          </ToolbarPopover>
        </ToolbarGroup>,
      ],
    }),
    [
      canCommit,
      formId,
      hasUnsavedChanges,
      isNewStage,
      isOpeningPreview,
      isSubmitting,
      issuesControl,
      onCancel,
      onPreview,
      openIssues,
      previewLabel,
      reviewControl,
      previewOptionsContent,
      previewOptionsOpen,
      previewUnavailable,
      walkthrough,
      intl,
    ],
  );

  useActionToolbar(toolbarProps);

  return null;
};

export default StageEditorNav;
