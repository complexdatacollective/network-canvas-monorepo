'use client';

import { Check, Redo2, Undo2, X } from 'lucide-react';
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { usePathname } from 'next/navigation';
import { useEffect, useEffectEvent, useRef, useSyncExternalStore } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';
import { floatingBarPresence } from '@codaco/fresco-ui/motion';
import { focusRouteTarget } from '@codaco/fresco-ui/navigation/RouteFocus';
import {
  SegmentedToolbar,
  ToolbarButton,
  ToolbarIconButton,
  ToolbarRow,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { textEntryOf } from '@codaco/protocol-builder/form/textEntry';
import type { EditorPlace } from '@codaco/protocol-builder/host/editorHost';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import { protocolPath } from '~/lib/protocol-editing/paths';

import { type StageToolbarSlot, useStageToolbarSlot } from './PageSlots';
import { useProtocol } from './ProtocolContext';
import { placeOf, sectionOf } from './sections';

const messages = defineMessages({
  history: {
    id: 'fresco.FloatingToolbars.history',
    defaultMessage: 'Undo and redo',
    description:
      'Accessible name of the toolbar with the Undo and Redo buttons.',
  },
  undo: {
    id: 'fresco.FloatingToolbars.undo',
    defaultMessage: 'Undo',
    description:
      'Accessible name of the button that takes back the last change to the draft of a protocol, or to the open stage.',
  },
  redo: {
    id: 'fresco.FloatingToolbars.redo',
    defaultMessage: 'Redo',
    description:
      'Accessible name of the button that makes a change again after it was undone.',
  },
  undone: {
    id: 'fresco.FloatingToolbars.undone',
    defaultMessage: 'Change undone.',
    description:
      'Said to people who use a screen reader when the last change to the open stage was undone.',
  },
  redone: {
    id: 'fresco.FloatingToolbars.redone',
    defaultMessage: 'Change redone.',
    description:
      'Said to people who use a screen reader when a change to the open stage was made again.',
  },
  stageUndone: {
    id: 'fresco.FloatingToolbars.stageUndone',
    defaultMessage: 'A change to the stage “{stage}” was undone.',
    description:
      'Said to people who use a screen reader when a change to one stage of the draft of a protocol was undone. stage is the name of the stage.',
  },
  stageRedone: {
    id: 'fresco.FloatingToolbars.stageRedone',
    defaultMessage: 'A change to the stage “{stage}” was made again.',
    description:
      'Said to people who use a screen reader when a change to one stage of the draft of a protocol was undone and is now made again. stage is the name of the stage.',
  },
  sectionUndone: {
    id: 'fresco.FloatingToolbars.sectionUndone',
    defaultMessage:
      '{section, select, stages {A change to the stages was undone.} codebook {A change to the codebook was undone.} resources {A change to the resources was undone.} languages {A change to the languages was undone.} details {A change to the details of the protocol was undone.} other {A change to the protocol was undone.}}',
    description:
      'Said to people who use a screen reader when a change to the draft of a protocol was undone. section is the page of the protocol that shows the change.',
  },
  sectionRedone: {
    id: 'fresco.FloatingToolbars.sectionRedone',
    defaultMessage:
      '{section, select, stages {A change to the stages was made again.} codebook {A change to the codebook was made again.} resources {A change to the resources was made again.} languages {A change to the languages was made again.} details {A change to the details of the protocol was made again.} other {A change to the protocol was made again.}}',
    description:
      'Said to people who use a screen reader when a change to the draft of a protocol was undone and is now made again. section is the page of the protocol that shows the change.',
  },
  close: {
    id: 'fresco.FloatingToolbars.close',
    defaultMessage: 'Close the stage',
    description:
      'Accessible name of the toolbar with the buttons that close the open stage. Also the label of the only button in it when the stage can only be read.',
  },
  cancel: {
    id: 'fresco.FloatingToolbars.cancel',
    defaultMessage: 'Cancel',
    description:
      'Button that closes the open stage without saving the changes to it.',
  },
  finish: {
    id: 'fresco.FloatingToolbars.finish',
    defaultMessage: 'Finished Editing',
    description: 'Button that saves the open stage and closes it.',
  },
  unchanged: {
    id: 'fresco.FloatingToolbars.unchanged',
    defaultMessage: 'You have not changed anything in this stage.',
    description:
      'Reason why the Finished Editing button is unavailable: there is nothing to save.',
  },
  saving: {
    id: 'fresco.FloatingToolbars.saving',
    defaultMessage: 'The stage is being saved.',
    description:
      'Reason why the Finished Editing button is unavailable for a moment after it was pressed.',
  },
});

type Step = 'undo' | 'redo';

const stepOf = (event: KeyboardEvent): Step | null => {
  const { key, metaKey, ctrlKey, altKey, shiftKey, isComposing } = event;
  if (isComposing || altKey || !(metaKey || ctrlKey)) return null;
  switch (key.toLowerCase()) {
    case 'z':
      return shiftKey ? 'redo' : 'undo';
    case 'y':
      return shiftKey ? null : 'redo';
    default:
      return null;
  }
};

/**
 * Whether the keys belong to something other than the stage: a text field,
 * which has an undo history of its own, an open dialog, or whatever has
 * answered them already. An unavailable button cancels every key and answers
 * none.
 */
const isTakenElsewhere = ({ defaultPrevented, target }: KeyboardEvent) =>
  (defaultPrevented &&
    !(
      target instanceof Element &&
      target.closest('button[aria-disabled="true"]')
    )) ||
  textEntryOf(target) !== undefined ||
  Array.from(
    document.querySelectorAll(
      '[role="dialog"], [role="alertdialog"]:not([data-edit-request])',
    ),
  ).some((dialog) => dialog.closest('[hidden]') === null);

/** Steps through the open stage, or through the draft when no stage is open. */
const HistoryToolbar = ({ slot }: { slot: StageToolbarSlot | null }) => {
  const intl = useAppIntl();
  const { push } = useGuardedRouter();
  const { summary, source } = useProtocol();
  const { announce } = useAccessibilityAnnouncements();
  const { history, protocol: stored } = useEditorHost();
  const pathname = usePathname();
  const toolbarRef = useRef<HTMLDivElement>(null);
  // Until the editor of a stage has loaded, the history is that of the whole
  // protocol, which a person on this page does not expect to change.
  const isLoading = slot === null && placeOf(pathname).isStageOpen;
  const { subscribe, getSnapshot } = slot?.history ?? history.state;
  const { canUndo, canRedo } = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getSnapshot,
  );

  const say = (message: string) =>
    announce(message, toolbarRef.current ?? undefined);

  /** Names what changed by the place that shows it, or by the open page. */
  const describe = (direction: Step, movedTo: EditorPlace | null) => {
    const stageId =
      movedTo !== null && 'stageId' in movedTo ? movedTo.stageId : undefined;
    const stage = stored
      .getSnapshot()
      .protocol.stages.find(({ id }) => id === stageId)?.label;
    if (stage) {
      return intl.formatMessage(
        direction === 'undo' ? messages.stageUndone : messages.stageRedone,
        { stage },
      );
    }
    const section =
      movedTo === null ? placeOf(pathname).section : sectionOf(movedTo);
    return intl.formatMessage(
      direction === 'undo' ? messages.sectionUndone : messages.sectionRedone,
      { section: section ?? 'other' },
    );
  };

  const step = async (direction: Step) => {
    if (slot !== null) {
      if (slot.history[direction]()) {
        say(
          intl.formatMessage(
            direction === 'undo' ? messages.undone : messages.redone,
          ),
        );
      }
      return;
    }
    const { applied, movedTo } = await history[direction]();
    if (!applied) return;
    say(describe(direction, movedTo));
    if (movedTo !== null) {
      await push(protocolPath(summary.lineageId, source, movedTo));
    }
  };
  const stepOnKey = useEffectEvent((event: KeyboardEvent) => {
    const direction = stepOf(event);
    if (direction === null || isTakenElsewhere(event)) return;
    event.preventDefault();
    void step(direction);
  });

  // Only for an open stage: a key that changed the whole protocol from
  // anywhere on the page would be easy to press by accident.
  const hasKeys = slot !== null;
  useEffect(() => {
    if (!hasKeys) return undefined;
    const onKeyDown = (event: KeyboardEvent) => stepOnKey(event);
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [hasKeys]);

  return (
    <SegmentedToolbar
      ref={toolbarRef}
      aria-label={intl.formatMessage(messages.history)}
      size="sm"
      className="pointer-events-auto"
    >
      <ToolbarIconButton
        key="undo"
        aria-label={intl.formatMessage(messages.undo)}
        icon={<Undo2 className="rtl:-scale-x-100" />}
        disabled={isLoading || !canUndo}
        onClick={() => void step('undo')}
      />
      <ToolbarIconButton
        key="redo"
        aria-label={intl.formatMessage(messages.redo)}
        icon={<Redo2 className="rtl:-scale-x-100" />}
        disabled={isLoading || !canRedo}
        onClick={() => void step('redo')}
      />
    </SegmentedToolbar>
  );
};

const CloseToolbar = ({ slot }: { slot: StageToolbarSlot }) => {
  const intl = useAppIntl();
  const { finish, onCancel } = slot;
  const name = intl.formatMessage(messages.close);
  const isPresent = useIsPresent();

  // The button that closed the stage has the focus, and the page can change
  // before the button goes away. The focus would then be lost with it.
  useEffect(() => {
    if (!isPresent) focusRouteTarget();
  }, [isPresent]);

  const reason = () => {
    if (finish?.pending) return intl.formatMessage(messages.saving);
    return finish?.disabled
      ? intl.formatMessage(messages.unchanged)
      : undefined;
  };
  return (
    <motion.div
      variants={floatingBarPresence}
      initial="initial"
      animate="animate"
      exit="exit"
      inert={!isPresent}
      className="ms-auto flex min-w-0"
    >
      <SegmentedToolbar
        aria-label={name}
        size="sm"
        restAt="end"
        className="pointer-events-auto"
      >
        <ToolbarButton
          key="cancel"
          collapsible={finish !== null}
          icon={<X />}
          onClick={onCancel}
        >
          {finish === null ? name : intl.formatMessage(messages.cancel)}
        </ToolbarButton>
        {finish !== null && (
          <ToolbarButton
            key="finish"
            form={finish.formId}
            type="submit"
            variant="default"
            color="primary"
            collapsible="last"
            icon={<Check />}
            disabled={finish.disabled || finish.pending}
            aria-busy={finish.pending}
            tooltip={reason()}
          >
            {intl.formatMessage(messages.finish)}
          </ToolbarButton>
        )}
      </SegmentedToolbar>
    </motion.div>
  );
};

/** At the bottom of the page: the history, and the ways to close a stage. */
export default function FloatingToolbars() {
  const { readOnly } = useProtocol();
  const slot = useStageToolbarSlot();
  return (
    <div className="tablet-portrait:inset-e-8 tablet-landscape:inset-s-[calc(1.5rem+var(--menu-start)+var(--menu))] pointer-events-none fixed inset-s-4 inset-e-4 bottom-4 z-30 print:hidden">
      <ToolbarRow className="gap-2">
        {!readOnly && slot?.finish !== null && <HistoryToolbar slot={slot} />}
        <AnimatePresence>
          {slot !== null && <CloseToolbar key="close" slot={slot} />}
        </AnimatePresence>
      </ToolbarRow>
    </div>
  );
}
