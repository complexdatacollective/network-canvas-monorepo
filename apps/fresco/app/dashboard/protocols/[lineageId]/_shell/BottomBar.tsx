'use client';

import { ArrowLeft, Check, Printer, Rocket, X } from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useIsPresent,
  type Variants,
} from 'motion/react';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useRef } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import HistoryToolbarGroup from '@codaco/fresco-ui/HistoryToolbarGroup';
import { reduced, springs } from '@codaco/fresco-ui/motion';
import { focusRouteTarget } from '@codaco/fresco-ui/navigation/RouteFocus';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import {
  defineToolbarChild,
  SegmentedToolbar,
  type SegmentedToolbarProps,
  ToolbarButton,
  type ToolbarButtonProps,
  ToolbarGroup,
  type ToolbarGroupProps,
  ToolbarRow,
  ToolbarSeparator,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { useProtocolIssues } from '@codaco/protocol-builder/issues/useProtocolIssues';
import ReviewSparklesIcon from '@codaco/protocol-builder/review/ReviewSparklesIcon';
import { useAnnounceNewLabel } from '@codaco/protocol-builder/stagePage/useAnnounceNewLabel';
import { useWideLayout } from '@codaco/protocol-builder/stagePage/useWideLayout';
import { usePrintProtocol } from '@codaco/protocol-builder/summary/usePrintProtocol';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import { reviewPath } from '~/lib/protocol-editing/paths';

import IssuesControl from '../_issues/IssuesControl';
import {
  type StageToolbarSlot,
  useStageIssuesSlot,
  useStageToolbarSlot,
} from './PageSlots';
import PreviewControls from './PreviewControls';
import { useProtocol } from './ProtocolContext';
import SaveStatus, { useSaves } from './SaveStatus';
import { placeOf } from './sections';
import { type EditAction, useEditAction } from './useEditAction';
import { useHistory } from './useHistory';

const messages = defineMessages({
  actions: {
    id: 'fresco.BottomBar.actions',
    defaultMessage: 'Protocol actions',
    description:
      'Accessible name of the toolbar at the start of the bar below a page of a protocol. It contains buttons such as Preview, Publish, Print and the list of issues.',
  },
  editing: {
    id: 'fresco.BottomBar.editing',
    defaultMessage: 'Editing',
    description:
      'Accessible name of the toolbar at the end of the bar below a page of a protocol. It contains the Undo and Redo buttons, the buttons that close an open stage, and the button that starts editing.',
  },
  close: {
    id: 'fresco.BottomBar.close',
    defaultMessage: 'Close the stage',
    description:
      'Accessible name of the group with the buttons that close the open stage. Also the label of the only button in it when the stage can no longer be edited but still has unsaved changes.',
  },
  returnToStages: {
    id: 'fresco.BottomBar.returnToStages',
    defaultMessage: 'Return to Stages',
    description:
      'Button that closes the open stage and goes back to the Stages page. It is shown while the stage has no unsaved changes.',
  },
  finish: {
    id: 'fresco.BottomBar.finish',
    defaultMessage: 'Finished Editing',
    description: 'Button that saves the open stage and closes it.',
  },
  saving: {
    id: 'fresco.BottomBar.saving',
    defaultMessage: 'The stage is being saved.',
    description:
      'Reason why the Finished Editing button is unavailable for a moment after it was pressed.',
  },
  publish: {
    id: 'fresco.BottomBar.publish',
    defaultMessage: 'Publish',
    description:
      'Button on the Stages page that starts to publish the draft of a protocol as a new version.',
  },
  print: {
    id: 'fresco.BottomBar.print',
    defaultMessage: 'Print',
    description:
      'Button that prints the summary of a protocol or saves it as a PDF. Print is a verb.',
  },
  review: {
    id: 'fresco.BottomBar.review',
    defaultMessage: 'Review protocol',
    description:
      'Button on the Stages page that opens the page where a model of the researcher reviews the protocol.',
  },
});

/** Up from below the bar, and back down, as the toolbars of Architect move. */
const riseFromBelow = {
  hidden: { opacity: 0, y: 'calc(100% + 1.25rem)' },
  visible: { opacity: 1, y: 0 },
} satisfies Variants;

/**
 * A button that closed the page has the focus, and the page can change before
 * the button goes away. The focus would then be lost with it.
 */
const useInertOnExit = () => {
  const isPresent = useIsPresent();
  useEffect(() => {
    if (!isPresent) focusRouteTarget();
  }, [isPresent]);
  return !isPresent;
};

/** The buttons at one end of the bar, which leave together after the last. */
const BarToolbar = ({
  className,
  ...props
}: Omit<SegmentedToolbarProps, 'size'>) => {
  const isStill = usePrefersReducedMotion();
  const inert = useInertOnExit();
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      exit="hidden"
      variants={riseFromBelow}
      transition={reduced(springs.pop, isStill)}
      inert={inert}
      className={className}
    >
      {/* The bar is the surface, so the toolbar takes its colors. */}
      <SegmentedToolbar
        size="sm"
        className="bg-primary text-primary-contrast border-0 p-0 shadow-none!"
        {...props}
      />
    </motion.div>
  );
};

const PrintControl = defineToolbarChild(function PrintControl({
  ref,
}: {
  ref?: ToolbarButtonProps['ref'];
}) {
  const intl = useAppIntl();
  const { print } = usePrintProtocol();
  return (
    <ToolbarButton
      ref={ref}
      variant="default-inverted"
      color="primary"
      collapsible
      icon={<Printer />}
      onClick={print}
    >
      {intl.formatMessage(messages.print)}
    </ToolbarButton>
  );
});

const StageControls = defineToolbarChild(function StageControls({
  slot: { finish, isUnchanged, onCancel },
  ref,
}: {
  slot: StageToolbarSlot;
  ref?: ToolbarGroupProps['ref'];
}) {
  const intl = useAppIntl();
  const inert = useInertOnExit();
  const name = intl.formatMessage(messages.close);
  const canFinish = finish !== null && (finish.pending || !finish.disabled);
  // Cancel is only for a stage that has something to save.
  const isReturn = isUnchanged && !canFinish;
  const leaveLabel = () => {
    if (isReturn) return intl.formatMessage(messages.returnToStages);
    if (finish === null) return name;
    return intl.formatMessage(commonMessages.cancel);
  };
  const label = leaveLabel();
  const announceNewLabel = useAnnounceNewLabel(label);
  return (
    <ToolbarGroup ref={ref} aria-label={name} inert={inert}>
      <ToolbarButton
        key="leave"
        {...announceNewLabel}
        collapsible={canFinish || 'last'}
        icon={isReturn ? <ArrowLeft className="rtl:-scale-x-100" /> : <X />}
        onClick={onCancel}
      >
        {label}
      </ToolbarButton>
      {canFinish && (
        <ToolbarButton
          key="finish"
          form={finish.formId}
          type="submit"
          variant="default-inverted"
          color="primary"
          collapsible="last"
          icon={<Check />}
          disabled={finish.pending}
          aria-busy={finish.pending}
          tooltip={
            finish.pending ? intl.formatMessage(messages.saving) : undefined
          }
        >
          {intl.formatMessage(messages.finish)}
        </ToolbarButton>
      )}
    </ToolbarGroup>
  );
});

const EditControl = defineToolbarChild(function EditControl({
  action: { label, icon, unavailable, onClick },
  color,
  ref,
}: {
  action: EditAction;
  color: 'default' | 'primary';
  ref?: ToolbarButtonProps['ref'];
}) {
  return (
    <ToolbarButton
      ref={ref}
      variant={color === 'primary' ? 'default-inverted' : 'default'}
      color={color}
      collapsible="last"
      icon={icon}
      disabled={unavailable !== null}
      tooltip={unavailable ?? undefined}
      onClick={onClick}
    >
      {label}
    </ToolbarButton>
  );
});

/**
 * The bar at the foot of the editor, below the menu and the page. As in
 * Architect, what is done with the whole protocol is at the start: Publish is
 * beside Preview on the Stages page, where Architect has Export. What steps
 * through the changes, and starts or finishes editing, is at the end.
 * The bar stays while the page changes, so that only the buttons move. On a
 * narrow screen it covers the page, and leaves when it has no buttons.
 */
export default function BottomBar({
  onPublish,
  onEditFromVersion,
  isStartingEdit,
}: Readonly<{
  onPublish?: () => void;
  onEditFromVersion?: () => void;
  isStartingEdit?: boolean;
}>) {
  const intl = useAppIntl();
  const ref = useRef<HTMLDivElement>(null);
  const isWide = useWideLayout();
  const isStill = usePrefersReducedMotion();
  const { push } = useGuardedRouter();
  const { summary, source, protocol, readOnly, readOnlyReason } = useProtocol();
  const { page, isStageOpen } = placeOf(usePathname());
  const slot = useStageToolbarSlot();
  const stageIssues = useStageIssuesSlot();
  const { count: ofProtocol } = useProtocolIssues();
  const issueCount =
    source === 'draft' ? (stageIssues?.count ?? ofProtocol) : 0;
  const { canUndo, canRedo, step } = useHistory(slot, ref);

  const isSaveFailed = typeof useSaves() === 'object' && !readOnly;

  const editAction = useEditAction({ onEditFromVersion, isStartingEdit });

  const hasPreview = page === 'stages';
  const hasPublish =
    hasPreview && !isStageOpen && source === 'draft' && editAction === null;
  const hasReview =
    hasPreview &&
    !isStageOpen &&
    protocol?.experiments?.protocolReview !== undefined;
  const hasPrint = page === 'summary' && protocol !== null;
  const hasActions = hasPreview || hasPrint;
  const hasIssues = issueCount > 0;
  const hasHistory = !readOnly && slot?.finish !== null && (canUndo || canRedo);

  const actions: ReactNode = (hasActions || hasIssues) && (
    <BarToolbar
      key="actions"
      aria-label={intl.formatMessage(messages.actions)}
      className="flex min-w-0"
    >
      {hasPreview && <PreviewControls key="preview" />}
      {hasPublish && (
        <ToolbarButton
          key="publish"
          variant="default-inverted"
          color="primary"
          collapsible
          icon={<Rocket />}
          disabled={readOnly}
          tooltip={readOnlyReason ?? undefined}
          onClick={onPublish}
        >
          {intl.formatMessage(messages.publish)}
        </ToolbarButton>
      )}
      {hasReview && (
        <ToolbarButton
          key="review"
          variant="gradient-outline"
          collapsible
          icon={<ReviewSparklesIcon aria-hidden />}
          onClick={() => void push(reviewPath(summary.lineageId, source))}
        >
          {intl.formatMessage(messages.review)}
        </ToolbarButton>
      )}
      {hasPrint && <PrintControl key="print" />}
      {hasActions && hasIssues && <ToolbarSeparator key="issues-separator" />}
      {hasIssues && <IssuesControl key="issues" count={issueCount} />}
    </BarToolbar>
  );
  const editing: ReactNode = (hasHistory ||
    slot !== null ||
    editAction !== null) && (
    <BarToolbar
      key="editing"
      aria-label={intl.formatMessage(messages.editing)}
      restAt="end"
      collapseOrder={2}
      className="flex min-w-0"
    >
      {hasHistory && (
        <HistoryToolbarGroup
          key="history"
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={() => void step('undo')}
          onRedo={() => void step('redo')}
        />
      )}
      {hasHistory && slot !== null && (
        <ToolbarSeparator key="history-separator" />
      )}
      {slot !== null && <StageControls key="stage" slot={slot} />}
      {editAction !== null && (
        <EditControl
          key="edit"
          action={editAction}
          // Where Print is the main action, this is not in the main color.
          color={hasPrint ? 'default' : 'primary'}
        />
      )}
    </BarToolbar>
  );

  return (
    <AnimatePresence initial={false}>
      {(isWide || actions || editing || isSaveFailed) && (
        <motion.div
          key="bar"
          ref={ref}
          initial="hidden"
          animate="visible"
          exit="hidden"
          variants={riseFromBelow}
          transition={reduced(springs.pop, isStill)}
          className="bg-primary text-primary-contrast publish-colors [&_button]:focus-visible:outline-primary-contrast tablet-landscape:static tablet-landscape:px-4 fixed inset-x-0 bottom-0 z-30 h-(--protocol-bar-height) shrink-0 px-3 print:hidden"
        >
          {/* Finished Editing is not shown before a change. Without a submit
              button, Enter in a form with one text field would save the stage
              and close it. */}
          {slot?.finish?.disabled && !slot.finish.pending && (
            <button
              type="submit"
              form={slot.finish.formId}
              aria-label={intl.formatMessage(messages.finish)}
              disabled
              hidden
            />
          )}
          <ToolbarRow className="h-full items-center gap-2">
            <AnimatePresence mode="popLayout">
              {actions}
              <div key="space" className="flex-1" />
              <SaveStatus key="saves" isStageOpen={isStageOpen} />
              {editing}
            </AnimatePresence>
          </ToolbarRow>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
