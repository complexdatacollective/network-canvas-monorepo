import { useEffect, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import { useDialogSession } from '@codaco/fresco-ui/dialogs/useDialogSession';
import ProtocolValidationFailedDetails, {
  protocolValidationFailedContentClass,
  protocolValidationFailedTitle,
} from '@codaco/protocol-builder/issues/ProtocolValidationFailedDetails';
import { posthog } from '~/analytics';
import { returnToStartScreenMessage } from '~/components/returnToStartScreenMessage';
import {
  collapseProtocolHistory,
  guardState,
} from '~/hooks/useProtocolNavGuard';
import {
  type ProtocolValidationDialogEvent,
  subscribeProtocolValidationDialogEvents,
  takeProtocolValidationDialogEvents,
} from '~/utils/protocolValidationDialogQueue';

const messages = defineMessages({
  revertToLastValidState: {
    id: 'architect.protocolValidationDialogReporter.revertToLastValidState',
    defaultMessage: 'Revert to Last Valid State',
    description:
      'Button in the dialog titled Protocol Validation Failed. Pressing it undoes the latest change by restoring the last valid state of the protocol so editing can continue.',
  },
});

type OpenEvent = Extract<ProtocolValidationDialogEvent, { type: 'open' }>;

const ProtocolValidationDialogReporter = () => {
  const intl = useAppIntl();
  // The event is held across the close so the dialog animates out: rendered
  // only while there was an event, closing unmounted it in the same tick and
  // took the `AnimatePresence` running the exit with it.
  const {
    session: currentEvent,
    openSession,
    closeSession,
    onSessionExited,
  } = useDialogSession<OpenEvent>();
  const currentEventRef = useRef<OpenEvent | null>(null);

  useEffect(() => {
    const consumeEvents = () => {
      for (const event of takeProtocolValidationDialogEvents()) {
        if (event.type === 'close') {
          if (currentEventRef.current?.id === event.id) {
            currentEventRef.current = null;
            closeSession();
          }
          continue;
        }

        currentEventRef.current = event;
        openSession(event);
      }
    };

    consumeEvents();
    return subscribeProtocolValidationDialogEvents(consumeEvents);
  }, [closeSession, openSession]);

  if (!currentEvent) return null;

  const finish = (action: () => void) => {
    const event = currentEvent;
    currentEventRef.current = null;
    closeSession();
    action();
    event.onClose();
  };

  const returnToStart = () => {
    const event = currentEvent;
    currentEventRef.current = null;
    closeSession();
    event.onReturnToStart();
    event.onClose();

    // Invalid recovery is already an explicit destructive choice, so bypass
    // the standard leave-editor prompt and remove the protocol session from
    // browser history. Back must not reopen the invalid editor state.
    guardState.bypass = true;
    const collapsed = collapseProtocolHistory('/', () => {
      history.replaceState(null, '', '/');
    });
    void Promise.resolve(collapsed).finally(() => {
      guardState.bypass = false;
    });
  };

  return (
    <Dialog
      open={currentEvent.open}
      onExitComplete={onSessionExited}
      dismissible={false}
      accent="destructive"
      title={intl.formatMessage(protocolValidationFailedTitle)}
      contentClassName={protocolValidationFailedContentClass}
      footer={
        <>
          <Button onClick={returnToStart}>
            {intl.formatMessage(returnToStartScreenMessage)}
          </Button>
          <Button
            autoFocus
            color="destructive"
            onClick={() => finish(currentEvent.onRevert)}
          >
            {intl.formatMessage(messages.revertToLastValidState)}
          </Button>
        </>
      }
    >
      <ProtocolValidationFailedDetails
        failure={currentEvent.failure}
        technicalDetails={currentEvent.technicalDetails}
        context="editing"
        appName="Architect"
        onCopyError={(error) => posthog.captureException(error)}
      />
    </Dialog>
  );
};

export default ProtocolValidationDialogReporter;
