'use client';

import { Redo2, Undo2 } from 'lucide-react';
import { usePathname } from 'next/navigation';
import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useSyncExternalStore,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';
import {
  defineToolbarChild,
  ToolbarGroup,
  type ToolbarGroupProps,
  ToolbarIconButton,
} from '@codaco/fresco-ui/SegmentedToolbar';
import type { EditorPlace } from '@codaco/protocol-builder/host/editorHost';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import {
  historyStepOf,
  isKeyTakenElsewhere,
} from '@codaco/protocol-builder/stagePage/useStageUndoRedo';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import { protocolPath } from '~/lib/protocol-editing/paths';

import { type StageToolbarSlot } from './PageSlots';
import { useProtocol } from './ProtocolContext';
import { placeOf, sectionOf } from './sections';

const messages = defineMessages({
  history: {
    id: 'fresco.HistoryControls.history',
    defaultMessage: 'Undo and redo',
    description: 'Accessible name of the group with the Undo and Redo buttons.',
  },
  undo: {
    id: 'fresco.HistoryControls.undo',
    defaultMessage: 'Undo',
    description:
      'Accessible name of the button that takes back the last change to the draft of a protocol, or to the open stage.',
  },
  redo: {
    id: 'fresco.HistoryControls.redo',
    defaultMessage: 'Redo',
    description:
      'Accessible name of the button that makes a change again after it was undone.',
  },
  undone: {
    id: 'fresco.HistoryControls.undone',
    defaultMessage: 'Change undone.',
    description:
      'Said to people who use a screen reader when the last change to the open stage was undone.',
  },
  redone: {
    id: 'fresco.HistoryControls.redone',
    defaultMessage: 'Change redone.',
    description:
      'Said to people who use a screen reader when a change to the open stage was made again.',
  },
  stageUndone: {
    id: 'fresco.HistoryControls.stageUndone',
    defaultMessage: 'A change to the stage “{stage}” was undone.',
    description:
      'Said to people who use a screen reader when a change to one stage of the draft of a protocol was undone. stage is the name of the stage.',
  },
  stageRedone: {
    id: 'fresco.HistoryControls.stageRedone',
    defaultMessage: 'A change to the stage “{stage}” was made again.',
    description:
      'Said to people who use a screen reader when a change to one stage of the draft of a protocol was undone and is now made again. stage is the name of the stage.',
  },
  sectionUndone: {
    id: 'fresco.HistoryControls.sectionUndone',
    defaultMessage:
      '{section, select, stages {A change to the stages was undone.} codebook {A change to the codebook was undone.} resources {A change to the resources was undone.} languages {A change to the languages was undone.} details {A change to the details of the protocol was undone.} other {A change to the protocol was undone.}}',
    description:
      'Said to people who use a screen reader when a change to the draft of a protocol was undone. section is the page of the protocol that shows the change.',
  },
  sectionRedone: {
    id: 'fresco.HistoryControls.sectionRedone',
    defaultMessage:
      '{section, select, stages {A change to the stages was made again.} codebook {A change to the codebook was made again.} resources {A change to the resources was made again.} languages {A change to the languages was made again.} details {A change to the details of the protocol was made again.} other {A change to the protocol was made again.}}',
    description:
      'Said to people who use a screen reader when a change to the draft of a protocol was undone and is now made again. section is the page of the protocol that shows the change.',
  },
});

type Step = 'undo' | 'redo';

type History = Readonly<{
  canUndo: boolean;
  canRedo: boolean;
  step: (direction: Step) => Promise<void>;
}>;

/**
 * Steps through the open stage, or through the draft when no stage is open.
 * `region` is the element whose document says what was undone.
 */
export const useHistory = (
  slot: StageToolbarSlot | null,
  region: RefObject<HTMLElement | null>,
): History => {
  const intl = useAppIntl();
  const { push } = useGuardedRouter();
  const { summary, source } = useProtocol();
  const { announce } = useAccessibilityAnnouncements();
  const { history, protocol: stored } = useEditorHost();
  const pathname = usePathname();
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
    announce(message, region.current ?? undefined);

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
    const direction = historyStepOf(event);
    if (
      direction === null ||
      isKeyTakenElsewhere(event, '[data-edit-request]')
    ) {
      return;
    }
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

  return {
    canUndo: canUndo && !isLoading,
    canRedo: canRedo && !isLoading,
    step,
  };
};

/**
 * Both buttons stay while either has something to do, so that they keep their
 * places as a person steps back and forward.
 */
function HistoryControls({
  canUndo,
  canRedo,
  step,
  ref,
}: History & { ref?: ToolbarGroupProps['ref'] }) {
  const intl = useAppIntl();
  return (
    <ToolbarGroup ref={ref} aria-label={intl.formatMessage(messages.history)}>
      <ToolbarIconButton
        key="undo"
        aria-label={intl.formatMessage(messages.undo)}
        icon={<Undo2 className="rtl:-scale-x-100" />}
        disabled={!canUndo}
        onClick={() => void step('undo')}
      />
      <ToolbarIconButton
        key="redo"
        aria-label={intl.formatMessage(messages.redo)}
        icon={<Redo2 className="rtl:-scale-x-100" />}
        disabled={!canRedo}
        onClick={() => void step('redo')}
      />
    </ToolbarGroup>
  );
}

export default defineToolbarChild(HistoryControls);
