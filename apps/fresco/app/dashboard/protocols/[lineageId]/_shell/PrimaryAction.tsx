'use client';

import { Hand, PencilLine, Rocket } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { type ComponentProps, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import { protocolPath } from '~/lib/protocol-editing/paths';
import type { Outcome } from '~/lib/protocol-editing/viewModels';

import { useProtocol } from './ProtocolContext';
import ReasonButton from './ReasonButton';
import { placeOf } from './sections';

const messages = defineMessages({
  publish: {
    id: 'fresco.PrimaryAction.publish',
    defaultMessage: 'Publish',
    description:
      'Button that starts to publish the draft of a protocol as a new version.',
  },
  ask: {
    id: 'fresco.PrimaryAction.ask',
    defaultMessage: 'Ask to edit',
    description:
      'Button that asks the person who is editing a protocol to let you edit it.',
  },
  asked: {
    id: 'fresco.PrimaryAction.asked',
    defaultMessage:
      'You have asked {username} to let you edit. Please wait for an answer.',
    description:
      'Reason why the “Ask to edit” button is unavailable. username is the full user name of the person who is editing the protocol.',
  },
  start: {
    id: 'fresco.PrimaryAction.start',
    defaultMessage: 'Start editing',
    description:
      'Button that lets a person edit the draft of a protocol that nobody else is editing at the moment.',
  },
  startHere: {
    id: 'fresco.PrimaryAction.startHere',
    defaultMessage: 'Edit here instead',
    description:
      'Button that lets a person edit the draft of a protocol in this tab of the browser. The same person was editing it in another tab, which can then only show it.',
  },
  editVersion: {
    id: 'fresco.PrimaryAction.editVersion',
    defaultMessage: 'Edit from this version',
    description:
      'Button that makes a new draft of a protocol from the published version that is shown.',
  },
  busy: {
    id: 'fresco.PrimaryAction.busy',
    defaultMessage: 'Please wait a moment.',
    description:
      'Reason why a button is unavailable while the action that it started is running.',
  },
  draftExists: {
    id: 'fresco.PrimaryAction.draftExists',
    defaultMessage:
      'You cannot edit from this version, because it uses an older schema and the protocol already has a draft.',
    description:
      'Reason why the button “Edit from this version” is unavailable. A schema is the format in which a protocol is stored. A version with an older schema can only be upgraded when the protocol has no draft.',
  },
  failed: {
    id: 'fresco.PrimaryAction.failed',
    defaultMessage: 'You cannot edit the draft now',
    description:
      'Title of the dialog shown when a request to edit a protocol did not succeed. The body says why.',
  },
  unreachable: {
    id: 'fresco.PrimaryAction.unreachable',
    defaultMessage:
      'Fresco could not reach the server. Check your internet connection, and then try again.',
    description:
      'Body of the dialog shown when a request to edit a protocol got no answer from the server.',
  },
});

const Action = (props: ComponentProps<typeof ReasonButton>) => (
  <ReasonButton {...props} wrap size="md" className="grow px-4" />
);

/** The one thing to do next with the draft or the version that is shown. */
export default function PrimaryAction({
  onPublish,
  onEditFromVersion,
  isStartingEdit = false,
  color = 'primary',
}: Readonly<{
  onPublish?: () => void;
  onEditFromVersion?: () => void;
  isStartingEdit?: boolean;
  /** Not primary where the menu, with the same action, is also on the screen. */
  color?: 'default' | 'primary';
}>) {
  const intl = useAppIntl();
  const { openDialog } = useDialog();
  const { push } = useGuardedRouter();
  const { client, lease, source, summary, readOnlyReason } = useProtocol();
  const { section } = placeOf(usePathname());
  const [isBusy, setIsBusy] = useState(false);

  const attempt = async (action: () => Promise<Outcome<null>>) => {
    setIsBusy(true);
    const error = await action().then(
      (outcome) => outcome.error,
      () => intl.formatMessage(messages.unreachable),
    );
    setIsBusy(false);
    if (error === null) return;
    await openDialog({
      type: 'acknowledge',
      intent: 'info',
      title: intl.formatMessage(messages.failed),
      description: error,
    });
  };
  const busy =
    isBusy || isStartingEdit ? intl.formatMessage(messages.busy) : null;

  if (source !== 'draft') {
    return (
      <Action
        color={color}
        icon={<PencilLine />}
        unavailable={
          onEditFromVersion ? busy : intl.formatMessage(messages.draftExists)
        }
        onClick={onEditFromVersion}
      >
        {intl.formatMessage(messages.editVersion)}
      </Action>
    );
  }
  if (lease.status === 'free') {
    return (
      <Action
        color={color}
        icon={<PencilLine />}
        unavailable={null}
        // Nothing can be changed on the overview, and the stages take the lease.
        onClick={() => {
          if (section !== 'overview') client.lease.acquire();
          else {
            void push(
              protocolPath(summary.lineageId, 'draft', { page: 'stages' }),
            );
          }
        }}
      >
        {intl.formatMessage(messages.start)}
      </Action>
    );
  }
  if (lease.status === 'following') {
    const isOwn = lease.tab === 'own-other-tab';
    if (isOwn || lease.canStartNow) {
      return (
        <Action
          color={color}
          icon={<PencilLine />}
          unavailable={busy}
          onClick={() => void attempt(client.lease.startNow)}
        >
          {intl.formatMessage(isOwn ? messages.startHere : messages.start)}
        </Action>
      );
    }
    return (
      <Action
        color={color}
        icon={<Hand />}
        unavailable={
          lease.requested
            ? intl.formatMessage(messages.asked, {
                username: lease.editor.username,
              })
            : busy
        }
        onClick={() => void attempt(client.lease.request)}
      >
        {intl.formatMessage(messages.ask)}
      </Action>
    );
  }
  return (
    <Action
      color={color}
      icon={<Rocket />}
      unavailable={readOnlyReason}
      onClick={onPublish}
    >
      {intl.formatMessage(messages.publish)}
    </Action>
  );
}
