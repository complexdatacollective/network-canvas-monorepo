'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IdentityMark } from '@codaco/fresco-ui/IdentityMark';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { focusRouteTarget } from '@codaco/fresco-ui/navigation/RouteFocus';
import type { LeaseRequest } from '~/lib/protocol-editing/viewModels';

import { useStageToolbarSlot } from '../_shell/PageSlots';
import { useProtocol } from '../_shell/ProtocolContext';
import ReasonButton from '../_shell/ReasonButton';

const messages = defineMessages({
  title: {
    id: 'fresco.EditRequestDialog.title',
    defaultMessage: '{username} would like to edit',
    description:
      'Title of the message shown to the person who is editing a protocol when another person asks to edit it. username is the full user name of the person who asks.',
  },
  saved: {
    id: 'fresco.EditRequestDialog.saved',
    defaultMessage:
      'Your changes are saved. When you hand over, you can still view the draft and ask for it back.',
    description:
      'Body of the message shown when another person asks to edit a protocol and there are no unsaved changes.',
  },
  unsaved: {
    id: 'fresco.EditRequestDialog.unsaved',
    defaultMessage:
      'This stage has changes that you have not saved. They are saved before you hand over. You can still view the draft and ask for it back.',
    description:
      'Body of the message shown when another person asks to edit a protocol while a stage with unsaved changes is open.',
  },
  idle: {
    id: 'fresco.EditRequestDialog.idle',
    defaultMessage:
      'If you do nothing for 10 minutes, {username} can start without an answer.',
    description:
      'Last sentence of the message shown when another person asks to edit a protocol. username is the full user name of the person who asks.',
  },
  handOver: {
    id: 'fresco.EditRequestDialog.handOver',
    defaultMessage: 'Save and hand over',
    description:
      'Button that saves all changes and lets the person who asked edit the protocol.',
  },
  keep: {
    id: 'fresco.EditRequestDialog.keep',
    defaultMessage: 'Keep editing',
    description:
      'Button that refuses the request of another person to edit the protocol.',
  },
  busy: {
    id: 'fresco.EditRequestDialog.busy',
    defaultMessage: 'Your answer is being sent.',
    description:
      'Reason why the buttons are unavailable for a moment after a person answers a request to edit a protocol.',
  },
  stageRefused: {
    id: 'fresco.EditRequestDialog.stageRefused',
    defaultMessage:
      'This stage could not be saved, so you are still editing. Correct its problems, and then hand over again.',
    description:
      'Shown when a person hands a protocol over and the open stage cannot be saved because something in it is missing or wrong. The list of issues opens at the same time.',
  },
  notSaved: {
    id: 'fresco.EditRequestDialog.notSaved',
    defaultMessage:
      'Your last change could not be saved, so you are still editing. Save it, and then hand over again.',
    description:
      'Shown when a person hands a protocol over and the last change could not be saved.',
  },
  failed: {
    id: 'fresco.EditRequestDialog.failed',
    defaultMessage: 'Your answer could not be sent. Please try again.',
    description:
      'Shown when the answer to a request to edit a protocol did not reach the server.',
  },
});

/**
 * Asks the person who is editing whether another person may edit. It waits at
 * the edge of the page and takes no focus, because that person may be typing.
 */
export default function EditRequestDialog() {
  const intl = useAppIntl();
  const id = useId();
  const { client, lease } = useProtocol();
  const save = useStageToolbarSlot()?.finish?.save ?? null;
  const request = lease.status === 'editing' ? lease.request : null;
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const cameFrom = useRef<HTMLElement | null>(null);
  const hadFocus = useRef(false);

  const isOpen = request !== null;
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    setProblem(null);
  }
  useEffect(() => {
    if (isOpen || !hadFocus.current) return;
    hadFocus.current = false;
    const { current } = cameFrom;
    if (current?.isConnected) current.focus();
    else focusRouteTarget();
  }, [isOpen]);

  const answer = async (asked: LeaseRequest, give: boolean) => {
    setIsBusy(true);
    setProblem(null);
    try {
      if (give && save !== null && !(await save())) {
        setProblem(intl.formatMessage(messages.stageRefused));
        return;
      }
      if (give && !(await client.saves.settled())) {
        setProblem(intl.formatMessage(messages.notSaved));
        return;
      }
      setProblem((await client.lease.answer(asked, give)).error);
    } catch {
      setProblem(intl.formatMessage(messages.failed));
    } finally {
      setIsBusy(false);
    }
  };
  const unavailable = isBusy ? intl.formatMessage(messages.busy) : null;

  return (
    <div
      aria-live="assertive"
      className="tablet-landscape:bottom-24 pointer-events-none fixed inset-e-4 bottom-20 z-40 w-[min(27rem,calc(100vw-2rem))] print:hidden"
    >
      {request !== null && (
        <Surface
          noContainer
          floating
          maxWidth="none"
          spacing="none"
          shadow="lg"
          role="alertdialog"
          data-edit-request
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-body`}
          onFocus={({ currentTarget, relatedTarget }) => {
            hadFocus.current = true;
            if (
              relatedTarget instanceof HTMLElement &&
              !currentTarget.contains(relatedTarget)
            ) {
              cameFrom.current = relatedTarget;
            }
          }}
          onBlur={({ currentTarget, relatedTarget }) => {
            // Without a target the card itself is going away.
            if (
              relatedTarget !== null &&
              !currentTarget.contains(relatedTarget)
            ) {
              hadFocus.current = false;
            }
          }}
          className="pointer-events-auto max-h-[calc(100dvh-10rem)] overflow-y-auto rounded p-5"
        >
          <div className="flex items-start gap-3">
            <IdentityMark
              id={request.person.username}
              name={request.person.username}
              size="sm"
              className="mt-0.5"
            />
            <p
              id={`${id}-title`}
              dir="auto"
              className="font-heading text-match-parent min-w-0 text-lg leading-tight font-extrabold wrap-anywhere"
            >
              {intl.formatMessage(messages.title, {
                username: request.person.username,
              })}
            </p>
          </div>
          <div id={`${id}-body`} className="mt-3 text-sm leading-5">
            <p>
              {intl.formatMessage(
                save === null ? messages.saved : messages.unsaved,
              )}
            </p>
            <p
              dir="auto"
              className="text-match-parent text-text/75 mt-2 wrap-anywhere"
            >
              {intl.formatMessage(messages.idle, {
                username: request.person.username,
              })}
            </p>
          </div>
          {problem !== null && (
            <p className="text-destructive-ink mt-3 text-sm leading-5 font-bold">
              {problem}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <ReasonButton
              size="sm"
              unavailable={unavailable}
              onClick={() => void answer(request, true)}
            >
              {intl.formatMessage(messages.handOver)}
            </ReasonButton>
            <ReasonButton
              size="sm"
              unavailable={unavailable}
              onClick={() => void answer(request, false)}
            >
              {intl.formatMessage(messages.keep)}
            </ReasonButton>
          </div>
        </Surface>
      )}
    </div>
  );
}
