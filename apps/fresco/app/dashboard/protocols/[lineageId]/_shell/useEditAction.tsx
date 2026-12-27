'use client';

import { Hand, PencilLine } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { type ReactNode, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import { protocolPath } from '~/lib/protocol-editing/paths';
import type { Outcome } from '~/lib/protocol-editing/viewModels';

import { useProtocol } from './ProtocolContext';
import { placeOf } from './sections';

const messages = defineMessages({
  ask: {
    id: 'fresco.useEditAction.ask',
    defaultMessage: 'Ask to edit',
    description:
      'Button that asks the person who is editing a protocol to let you edit it.',
  },
  asked: {
    id: 'fresco.useEditAction.asked',
    defaultMessage:
      'You have asked {username} to let you edit. Please wait for an answer.',
    description:
      'Reason why the “Ask to edit” button is unavailable. username is the full user name of the person who is editing the protocol.',
  },
  start: {
    id: 'fresco.useEditAction.start',
    defaultMessage: 'Start editing',
    description:
      'Button that lets a person edit the draft of a protocol that nobody else is editing at the moment.',
  },
  startHere: {
    id: 'fresco.useEditAction.startHere',
    defaultMessage: 'Edit here instead',
    description:
      'Button that lets a person edit the draft of a protocol in this tab of the browser. The same person was editing it in another tab, which can then only show it.',
  },
  editVersion: {
    id: 'fresco.useEditAction.editVersion',
    defaultMessage: 'Edit from this version',
    description:
      'Button that makes a new draft of a protocol from the published version that is shown.',
  },
  busy: {
    id: 'fresco.useEditAction.busy',
    defaultMessage: 'Please wait a moment.',
    description:
      'Reason why a button is unavailable while the action that it started is running.',
  },
  draftExists: {
    id: 'fresco.useEditAction.draftExists',
    defaultMessage:
      'You cannot edit from this version, because it uses an older schema and the protocol already has a draft.',
    description:
      'Reason why the button “Edit from this version” is unavailable. A schema is the format in which a protocol is stored. A version with an older schema can only be upgraded when the protocol has no draft.',
  },
  failed: {
    id: 'fresco.useEditAction.failed',
    defaultMessage: 'You cannot edit the draft now',
    description:
      'Title of the dialog shown when a request to edit a protocol did not succeed. The body says why.',
  },
  unreachable: {
    id: 'fresco.useEditAction.unreachable',
    defaultMessage:
      'Fresco could not reach the server. Check your internet connection, and then try again.',
    description:
      'Body of the dialog shown when a request to edit a protocol got no answer from the server.',
  },
});

export type EditAction = Readonly<{
  label: string;
  icon: ReactNode;
  /** Why the button does nothing now, or null when it works. */
  unavailable: string | null;
  onClick: (() => void) | undefined;
}>;

/**
 * What a person who can only read the draft or the version does to edit it.
 * Null while they are editing, and while the page is finding out.
 */
export function useEditAction({
  onEditFromVersion,
  isStartingEdit = false,
}: Readonly<{
  onEditFromVersion?: () => void;
  isStartingEdit?: boolean;
}> = {}): EditAction | null {
  const intl = useAppIntl();
  const { openDialog } = useDialog();
  const { push } = useGuardedRouter();
  const { client, lease, source, summary } = useProtocol();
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
    return {
      label: intl.formatMessage(messages.editVersion),
      icon: <PencilLine />,
      unavailable: onEditFromVersion
        ? busy
        : intl.formatMessage(messages.draftExists),
      onClick: onEditFromVersion,
    };
  }
  if (lease.status === 'free') {
    return {
      label: intl.formatMessage(messages.start),
      icon: <PencilLine />,
      unavailable: null,
      // Nothing can be changed on the overview, and the stages take the lease.
      onClick: () => {
        if (section !== 'overview') client.lease.acquire();
        else {
          void push(
            protocolPath(summary.lineageId, 'draft', { page: 'stages' }),
          );
        }
      },
    };
  }
  if (lease.status !== 'following') return null;

  const isOwn = lease.tab === 'own-other-tab';
  if (isOwn || lease.canStartNow) {
    return {
      label: intl.formatMessage(isOwn ? messages.startHere : messages.start),
      icon: <PencilLine />,
      unavailable: busy,
      onClick: () => void attempt(client.lease.startNow),
    };
  }
  return {
    label: intl.formatMessage(messages.ask),
    icon: <Hand />,
    unavailable: lease.requested
      ? intl.formatMessage(messages.asked, { username: lease.editor.username })
      : busy,
    onClick: () => void attempt(client.lease.request),
  };
}
