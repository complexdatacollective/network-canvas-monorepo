import { Plus } from 'lucide-react';
import { motion, Reorder, type Variants } from 'motion/react';
import {
  createElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSelector } from 'react-redux';
import { useLocation } from 'wouter';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages, createMessageError } from '@codaco/app-i18n/messages';
import {
  AppMessage,
  AppErrorMessage,
  useAppIntl,
} from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';
import { springs, stagger } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { getFamilyPedigreeDependentStages } from '@codaco/protocol-builder-core/stages/stageGuards';
import { declaredTranslationText } from '@codaco/protocol-builder/localization/localizedText';
import StageChooserDialog from '@codaco/protocol-builder/stageChooser/StageChooserDialog';
import {
  getFinishStageDeleteBlockedReason,
  getFinishStageReorderWarning,
  getSkipDestinationDeleteWarning,
  getSkipDestinationReorderGuard,
} from '@codaco/protocol-builder/stages/stageGuardText';
import { prefetchWalkthroughs } from '@codaco/protocol-builder/walkthrough/useWalkthrough';
import type { StageType } from '@codaco/protocol-validation';
import { useAppDispatch } from '~/ducks/hooks';
import { actionCreators as stageActions } from '~/ducks/modules/protocol/stages';
import { useProtocolReadOnly } from '~/hooks/useProtocolReadOnly';
import { useRunOnce } from '~/hooks/useRunOnce';
import { placeToPath } from '~/protocolBuilder/editorPlaces';
import {
  getProtocol,
  getStageIllustrationSettings,
  getStageList,
} from '~/selectors/protocol';
import { cx } from '~/utils/cva';

import {
  getStageDeletedAnnouncement,
  getStageMovedAnnouncement,
} from './announcements';
import InsertButton from './InsertButton';
import { timelineRowGrid } from './rowLayout';
import TimelineStageRow from './TimelineStageRow';
const messages = defineMessages({
  oK: {
    id: 'architect.timeline.timeline.oK',
    defaultMessage: 'OK',
    description:
      'Button that dismisses the warning dialogs on the timeline, such as the ones for a stage that cannot be deleted.',
  },
  cannotDeleteStage: {
    id: 'architect.timeline.timeline.cannotDeleteStage',
    defaultMessage: 'Cannot delete stage',
    description:
      'Title of the dialog shown when the researcher tries to delete a Family Pedigree stage that a Narrative Pedigree stage still uses.',
  },
  thisFamilyPedigreeStageIsUsed: {
    id: 'architect.timeline.timeline.thisFamilyPedigreeStageIsUsed',
    defaultMessage:
      '{stageCount, plural, one {This Family Pedigree stage is used by the Narrative Pedigree stage {names}. Remove that stage or change its source before deleting this stage.} other {This Family Pedigree stage is used by the Narrative Pedigree stages {names}. Remove those stages or change their source before deleting this stage.}}',
    description:
      'Body of the Cannot delete stage dialog. stageCount is the number of Narrative Pedigree stages that use this Family Pedigree stage as their source; names is the list of those stages.',
  },
  deleteStage: {
    id: 'architect.timeline.timeline.deleteStage',
    defaultMessage: 'Delete stage',
    description:
      'Title of the dialog that asks the researcher to confirm deleting a stage from the timeline.',
  },
  areYouSureYouWantTo: {
    id: 'architect.timeline.timeline.areYouSureYouWantTo',
    defaultMessage:
      'Are you sure you want to delete this stage from your protocol? You can restore it with Undo while this protocol remains open.',
    description:
      "Body of the dialog that asks the researcher to confirm deleting a stage from the timeline. Undo is the protocol editor's undo command.",
  },
  addNewStage: {
    id: 'architect.timeline.timeline.addNewStage',
    defaultMessage: 'Add new stage',
    description:
      'Button at the end of the timeline. Opens the dialog for choosing the interface type of a new stage, which is added after the last stage.',
  },
});
const finalMessages = defineMessages({
  untitledStage: {
    id: 'architect.final.components.Timeline.Timeline.untitledStage',
    defaultMessage: 'Untitled stage',
    description:
      'Name shown for a stage on the timeline that has no title yet.',
  },
});

// The entrance orchestration, as two named numbers rather than two literals
// buried in a variant: the trailing "Add new stage" control sits outside the
// list now (see the render), so it has to work out for itself the step the
// stagger would have handed it.
const TIMELINE_ENTRANCE_DELAY = 0.6;
const TIMELINE_ENTRANCE_STAGGER = stagger.tight;

const timelineContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      delayChildren: TIMELINE_ENTRANCE_DELAY,
      staggerChildren: TIMELINE_ENTRANCE_STAGGER,
    },
  },
};

const timelineStageVariants: Variants = {
  hidden: { scale: 0, opacity: 0 },
  visible: {
    scale: 1,
    opacity: 1,
    transition: springs.pop,
  },
};

const timelineInsertVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.3 },
  },
};

/**
 * The guards hand back their wording as stored message errors, so it can be
 * checked without a React tree. Decode it here, in the active locale, before it
 * reaches the dialog: passed through as it is, the dialog shows the encoded
 * descriptor instead of the sentence.
 */
const warningDialogText = (warning: {
  title: string;
  description: string;
}) => ({
  title: createElement(AppErrorMessage, { error: warning.title }),
  description: createElement(AppErrorMessage, { error: warning.description }),
});

const Timeline = () => {
  const intl = useAppIntl();
  const stages = useSelector(getStageList);
  const illustrationSettings = useSelector(getStageIllustrationSettings);
  // `getStageList` maps each stage down to `{id, type, label, hasFilter,
  // hasSkipLogic, skipLogic: {destination}}` for cheap render diffing — the
  // skip destination is on it because the reorder and delete guards below read
  // it — while dropping stage-type-specific fields like NarrativePedigree's
  // `sourceStageId`. The FamilyPedigree delete guard needs that one to find
  // dependents, so it reads the full protocol separately (mirroring
  // `deleteStageAsync`'s own dependents check in
  // ducks/modules/protocol/stages.ts, which already does this correctly)
  // rather than off the pruned list.
  const protocol = useSelector(getProtocol);
  // Each stage editor opened from here then has its walkthrough at hand.
  useEffect(() => {
    prefetchWalkthroughs(new Set(stages.map(({ type }) => type)));
  }, [stages]);
  const dispatch = useAppDispatch();
  const { confirm, openDialog } = useDialog();
  const shouldReduceMotion = usePrefersReducedMotion();
  const isFirstMount = useRunOnce('timeline-entrance');
  const animate = !shouldReduceMotion && isFirstMount;
  const { announce } = useAccessibilityAnnouncements();
  const readOnly = useProtocolReadOnly();

  const deleteBlockedReason = (stageId: string) => {
    const reason = getFinishStageDeleteBlockedReason(stages, stageId);
    return reason ? intl.formatMessage(reason) : undefined;
  };

  // Local order the Reorder list renders from. motion's onReorder fires per
  // row-crossing during a drag; we track the visual order here and only commit a
  // single moveStage on drag end, so one drag == one undo entry. Kept in sync
  // with redux (the source of truth) whenever the committed stage list changes.
  const [orderedStages, setOrderedStages] = useState(stages);

  // Adopting a newly committed list is a change in a value we already have, so
  // it is compared during render rather than synced from an effect: the drag
  // order is replaced in the same render that receives the new list, without a
  // commit that paints the stale order first.
  const [committedStages, setCommittedStages] = useState(stages);
  if (committedStages !== stages) {
    setCommittedStages(stages);
    setOrderedStages(stages);
  }

  // Every row's "open" control, so a deleted row can hand focus to a surviving
  // neighbour. WHICH neighbour is decided eagerly, before the delete, from the
  // pre-deletion list: the next stage, or the previous one when the last row
  // goes (see `successor` below). Only the ELEMENT lookup is deferred to this
  // map, because the surviving row's DOM node does not exist until the
  // deletion has rendered. The add control is the fallback for exactly one
  // case — deleting the only stage, where there is no neighbour to go to.
  const openControlsRef = useRef(new Map<string, HTMLButtonElement>());
  const addStageRef = useRef<HTMLButtonElement>(null);

  const registerOpenControl = useCallback(
    (stageId: string, element: HTMLButtonElement | null) => {
      if (element) {
        openControlsRef.current.set(stageId, element);
      } else {
        openControlsRef.current.delete(stageId);
      }
    },
    [],
  );

  const deleteStage = useCallback(
    (stageId: string) => {
      void dispatch(stageActions.deleteStage(stageId));
    },
    [dispatch],
  );

  const [, setLocation] = useLocation();
  const [showNewStageDialog, setShowNewStageDialog] = useState(false);
  const [insertAtIndex, setInsertAtIndex] = useState<number | undefined>(
    undefined,
  );

  // Another tab taking the protocol closes a new-stage screen that was open,
  // rather than leaving it to start a stage this tab can no longer add.
  if (readOnly && showNewStageDialog) setShowNewStageDialog(false);

  const handleInsertStage = useCallback((index: number) => {
    setInsertAtIndex(index);
    setShowNewStageDialog(true);
  }, []);

  const handleChooseStageType = useCallback(
    (type: StageType) => {
      setLocation(
        placeToPath({ page: 'newStage', type, position: insertAtIndex }),
      );
    },
    [insertAtIndex, setLocation],
  );

  // The add control used to be the Reorder.Group's last staggered child. It is
  // not in the list any more, so it carries the delay the orchestration would
  // have given it: `delayChildren`, then one stagger step for each of the
  // group's children — an insertion point and a row per stage.
  const addStageVariants = useMemo<Variants>(
    () => ({
      hidden: { opacity: 0 },
      visible: {
        opacity: 1,
        transition: {
          duration: 0.3,
          delay:
            TIMELINE_ENTRANCE_DELAY +
            TIMELINE_ENTRANCE_STAGGER * orderedStages.length * 2,
        },
      },
    }),
    [orderedStages.length],
  );

  const handleDeleteStage = useCallback(
    (stageId: string) => {
      const stageIndex = stages.findIndex(
        (candidate) => candidate.id === stageId,
      );
      const stage = stages[stageIndex];
      // The row disables this stage's delete control and says why in its
      // tooltip; the store refuses the delete as well.
      if (getFinishStageDeleteBlockedReason(stages, stageId)) return;

      const skipDestinationWarning = getSkipDestinationDeleteWarning(
        stages,
        stageId,
      );
      if (skipDestinationWarning) {
        void openDialog({
          type: 'acknowledge',
          intent: 'warning',
          ...warningDialogText(skipDestinationWarning),
          actions: {
            primary: {
              label: createElement(AppMessage, { message: messages.oK }),
              value: true,
            },
          },
        });
        return;
      }

      if (stage?.type === 'FamilyPedigree') {
        const dependents = getFamilyPedigreeDependentStages(
          protocol?.stages ?? [],
          stageId,
        );
        if (dependents.length > 0) {
          const names = {
            list: dependents.map(
              (dependent) =>
                declaredTranslationText(
                  dependent.label,
                  protocol?.localization,
                ) || {
                  messageError: createMessageError(finalMessages.untitledStage),
                },
            ),
          };
          void openDialog({
            type: 'acknowledge',
            intent: 'warning',
            title: createElement(AppMessage, {
              message: messages.cannotDeleteStage,
            }),
            description: createElement(AppErrorMessage, {
              error: createMessageError(
                messages.thisFamilyPedigreeStageIsUsed,
                { names, stageCount: dependents.length },
              ),
            }),
            actions: {
              primary: {
                label: createElement(AppMessage, { message: messages.oK }),
                value: true,
              },
            },
          });
          return;
        }
      }

      // The row that will occupy this position once the stage is gone — the
      // next stage, or the previous one when deleting the last row.
      const successor = stages[stageIndex + 1] ?? stages[stageIndex - 1];
      const remaining = stages.length - 1;

      void confirm({
        title: createElement(AppMessage, { message: messages.deleteStage }),
        // `stages/deleteStage` is inside the protocol timeline
        // (`ducks/modules/root.ts`), so Undo restores the stage — the old
        // "cannot be undone!" was simply false (#1400). Same sentence as the
        // resource delete shipped in #1396 (`ResourceLibrary.tsx`): four adjacent
        // destructive dialogs stating one fact must state it one way.
        description: createElement(AppMessage, {
          message: messages.areYouSureYouWantTo,
        }),
        confirmLabel: createElement(AppMessage, {
          message: messages.deleteStage,
        }),
        cancelLabel: createElement(AppMessage, {
          message: commonMessages.cancel,
        }),
        intent: 'destructive',
        onConfirm: () => {
          deleteStage(stageId);
          announce(getStageDeletedAnnouncement(stageIndex + 1, remaining));
        },
        // Cancel returns to the row's own Delete control, which survives.
        // Confirm destroys it, and without an answer here focus would land on
        // `<body>` — silently, in the middle of a destructive action.
        finalFocus: () =>
          (successor ? openControlsRef.current.get(successor.id) : undefined) ??
          addStageRef.current,
      });
    },
    [announce, confirm, deleteStage, openDialog, stages, protocol],
  );

  const handleEditStage = useCallback(
    (id: string) => {
      setLocation(`/protocol/stage/${id}`);
    },
    [setLocation],
  );

  // Visual-only during the drag: no dispatch, so the timeline isn't fragmented
  // into one undo entry per crossing. A drag that was already under way when
  // another tab took the protocol can still call this until its row stops it.
  //
  // An order that would take a finish stage above another kind of stage, or
  // another kind below one, is never shown: the row stops moving there, so a
  // finish stage can be dragged among the others but no higher than the
  // first of them.
  const handleReorder = useCallback(
    (newOrder: typeof stages) => {
      if (readOnly) return;
      if (getFinishStageReorderWarning(stages, newOrder)) return;
      setOrderedStages(newOrder);
    },
    [readOnly, stages],
  );

  // Returns whether the move was committed. The keyboard path passes that
  // answer back to the open control, which is otherwise left waiting to
  // reclaim focus for a move that never happened.
  const commitReorder = useCallback(
    (stageId: string, proposedStages: typeof stages) => {
      // A drag outliving the edit lock ends here, and the ownership gate would
      // drop its write: dispatching and announcing would report a move that
      // never persisted, while the order the drag left behind stayed on screen.
      if (readOnly) {
        setOrderedStages(stages);
        return false;
      }

      const oldIndex = stages.findIndex((s) => s.id === stageId);
      const newIndex = proposedStages.findIndex((s) => s.id === stageId);

      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
        return false;
      }

      const reorderGuard = getSkipDestinationReorderGuard(
        stages,
        proposedStages,
      );
      const reorderWarning =
        getFinishStageReorderWarning(stages, proposedStages) ??
        (reorderGuard.allowed ? null : reorderGuard.warning);

      if (reorderWarning) {
        setOrderedStages(stages);
        void openDialog({
          type: 'acknowledge',
          intent: 'warning',
          ...warningDialogText(reorderWarning),
          actions: {
            primary: {
              label: createElement(AppMessage, { message: messages.oK }),
              value: true,
            },
          },
        });
        return false;
      }

      setOrderedStages(proposedStages);
      dispatch(stageActions.moveStage(oldIndex, newIndex));
      announce(
        getStageMovedAnnouncement(oldIndex + 1, newIndex + 1, stages.length),
      );
      return true;
    },
    [announce, dispatch, openDialog, readOnly, stages],
  );

  // Commit the whole reorder as a single moveStage once the drag ends, using the
  // dragged stage's final position relative to the committed list.
  const handleReorderCommit = useCallback(
    (stageId: string) => {
      commitReorder(stageId, orderedStages);
    },
    [commitReorder, orderedStages],
  );

  // One arrow press is one moveStage, matching the drag contract's one-drag-one-
  // undo-entry. Runs the proposed order through the same skip-destination guard
  // the drag path uses, so the keyboard cannot reach an order the pointer can't.
  const handleKeyboardMove = useCallback(
    (stageId: string, targetIndex: number) => {
      const currentIndex = stages.findIndex((s) => s.id === stageId);
      if (currentIndex === -1) return false;
      if (targetIndex < 0 || targetIndex > stages.length - 1) return false;

      const proposedStages = [...stages];
      const [moved] = proposedStages.splice(currentIndex, 1);
      if (!moved) return false;
      proposedStages.splice(targetIndex, 0, moved);

      return commitReorder(stageId, proposedStages);
    },
    [commitReorder, stages],
  );

  return (
    <>
      {/* Wrapper with timeline line. Top padding leaves a stretch of line below
                the protocol overview card so the timeline visually connects to it.
                `w-full` (the wrapper used to shrink-wrap the old fixed-width rows)
                so rows can be fluid, and an `@container` so each row sizes itself
                from the timeline's own width rather than the viewport's. */}
      <div className="@container relative flex w-full flex-col items-center gap-1 pt-10">
        {/* Line — clipped from below on initial mount so it reveals top-to-bottom.
            clip-path doesn't share the transform property with Tailwind's
            -translate-x-1/2, so there's no positioning conflict.

            The `data-testid` is how the e2e suite finds this element
            (`e2e/pageobjects/timeline.ts`), and it is the only way in: the line
            is decorative, so it has no text, no role and no accessible name to
            be addressed by. Every visual property it does have — absolute,
            half-way across, one unit wide — is what `responsive.spec.ts`
            measures the badges against, which disqualifies all of it from also
            being what locates it. */}
        <motion.div
          data-testid="timeline-spine"
          className="bg-timeline pointer-events-none absolute top-0 left-1/2 h-[calc(100%-1.25rem)] w-1 -translate-x-1/2"
          initial={animate ? { clipPath: 'inset(0 0 100% 0)' } : false}
          animate={{ clipPath: 'inset(0 0 0% 0)' }}
          transition={{ delay: 0.5, duration: 1.4, ease: 'easeOut' }}
        />

        <Reorder.Group
          axis="y"
          onReorder={handleReorder}
          aria-label="Protocol stages"
          // `role="list"` is redundant in the abstract, which is what the lint
          // rule objects to, but not on a Tailwind page: preflight sets
          // `list-style: none` on every `ul`, and Safari drops list semantics
          // from an unstyled list. Without it VoiceOver announces no list and
          // no count — which is the whole point of this element, and would
          // have left the "wrong number of stages" defect fixed on one of the
          // two engines Architect ships to. Same reason, same fix as
          // fresco-ui's `ArrayField`.
          // oxlint-disable-next-line jsx-a11y/no-redundant-roles, jsx-a11y/prefer-tag-over-role
          role="list"
          className="relative grid w-full grid-cols-1 justify-items-center gap-1"
          values={orderedStages}
          initial={animate ? 'hidden' : false}
          animate="visible"
          variants={timelineContainerVariants}
        >
          {/* One `<li>` per stage and nothing else in the list. A `<ul>` whose
              children are anything but `<li>` is invalid content, and every
              insertion point and the trailing add control used to be direct
              children of this one — so a 32-stage protocol reached assistive
              technology as a list of 65 things, only half of which were stages.

              The insertion point stays INSIDE the item it sits above rather
              than beside it. It is the affordance for adding a stage before
              this one — its accessible name already says exactly that — so it
              reads as part of that stage's entry, and keeping it here leaves
              DOM order, and therefore the tab order a researcher has learned,
              exactly as it was. It stays a sibling of the row rather than a
              child of it because the row is a drag surface with its own hover
              group and click-to-open: inside it, pressing the insertion point
              would start a stage drag and hovering it would light up the stage
              below. */}
          {orderedStages.map((stage, index) => (
            <li
              key={stage.id}
              // `display: grid` takes this element out of `list-item`, and an
              // `li` that is not a list item is not guaranteed to keep the
              // `listitem` role. Stated explicitly so the count the parent
              // advertises is actually backed by items.
              // oxlint-disable-next-line jsx-a11y/no-redundant-roles
              role="listitem"
              className="grid w-full grid-cols-1 justify-items-center gap-1"
            >
              <InsertButton
                position={index + 1}
                nextStageName={
                  stage.label || intl.formatMessage(finalMessages.untitledStage)
                }
                onClick={() => handleInsertStage(index)}
                variants={timelineInsertVariants}
              />
              <TimelineStageRow
                stage={stage}
                illustrationSettings={illustrationSettings.get(stage.id)}
                deleteBlockedReason={deleteBlockedReason(stage.id)}
                index={index}
                stageCount={orderedStages.length}
                onOpen={handleEditStage}
                onMove={handleKeyboardMove}
                onDelete={handleDeleteStage}
                onDragCommit={handleReorderCommit}
                registerOpenControl={registerOpenControl}
                variants={timelineStageVariants}
              />
            </li>
          ))}
        </Reorder.Group>

        {/* Outside the list. Appending a stage is an action ON the timeline, not
            one of its stages; inside the `<ul>` it would have to be an `<li>` to
            be valid content, which would only trade invalid markup for a list
            that claims one stage more than the protocol has. */}
        <motion.button
          type="button"
          ref={addStageRef}
          disabled={readOnly}
          // The fade is on the circle and the label, not here: the entrance
          // animation owns this element's inline `opacity`, which would
          // override a class. Dropping `group` silences the hover styling.
          className={cx(
            timelineRowGrid,
            'focusable relative z-1 mt-3 p-4',
            readOnly ? 'cursor-not-allowed' : 'group cursor-pointer',
          )}
          // Asked for at the very end: a new finish stage goes there, after the
          // other endings, and any other stage before the first of them
          // (`creationIndex`).
          onClick={() => handleInsertStage(stages.length)}
          initial={animate ? 'hidden' : false}
          animate="visible"
          variants={addStageVariants}
        >
          <div />
          <div
            className={cx(
              'bg-action text-primary-contrast flex h-10 w-10 items-center justify-center rounded-full transition-transform duration-300 ease-in-out group-hover:scale-110',
              readOnly && 'opacity-50',
            )}
          >
            <Plus className="h-6 w-6" strokeWidth={2.5} />
          </div>
          <span
            className={cx(
              'justify-self-start text-lg font-semibold transition-all group-hover:font-bold',
              readOnly && 'opacity-50',
            )}
          >
            {intl.formatMessage(messages.addNewStage)}
          </span>
        </motion.button>
      </div>
      {/* Mounted while closed too: it has to know that the pointer has moved
          before it opens, or the first row pointed at is not highlighted. */}
      <StageChooserDialog
        open={showNewStageDialog}
        onOpenChange={setShowNewStageDialog}
        onChoose={handleChooseStageType}
      />
    </>
  );
};

export default Timeline;
