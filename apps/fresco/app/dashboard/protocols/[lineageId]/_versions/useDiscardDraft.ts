'use client';

import { useRouter } from 'next/navigation';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import { protocolPath } from '~/lib/protocol-editing/paths';

import { useProtocol } from '../_shell/ProtocolContext';
import { sentenceOf, succeed } from './confirmOutcome';

const messages = defineMessages({
  title: {
    id: 'fresco.useDiscardDraft.title',
    defaultMessage: 'Discard the draft?',
    description:
      'Title of the question before the unpublished changes of a protocol are removed.',
  },
  description: {
    id: 'fresco.useDiscardDraft.description',
    defaultMessage:
      '{count, plural, one {The # unpublished change is removed.} other {The # unpublished changes are removed.}} The draft is then the same as version {live, number}. All published versions and all interviews stay as they are. You cannot undo this.',
    description:
      'Explains what happens when the draft of a protocol is discarded. live is the version that new interviews use.',
  },
  confirm: {
    id: 'fresco.useDiscardDraft.confirm',
    defaultMessage: 'Discard draft',
    description: 'Button that removes the unpublished changes of a protocol.',
  },
  deleteTitle: {
    id: 'fresco.useDiscardDraft.deleteTitle',
    defaultMessage: 'Delete this protocol?',
    description:
      'Title of the question before the draft of a protocol without a published version is removed, which removes the protocol.',
  },
  deleteDescription: {
    id: 'fresco.useDiscardDraft.deleteDescription',
    defaultMessage:
      'No version of this protocol was published, so the protocol is deleted with its draft. You cannot undo this.',
    description:
      'Explains what happens when the draft of a protocol without a published version is discarded.',
  },
  deleteConfirm: {
    id: 'fresco.useDiscardDraft.deleteConfirm',
    defaultMessage: 'Delete protocol',
    description: 'Button that removes a protocol that has only a draft.',
  },
  cancel: {
    id: 'fresco.useDiscardDraft.cancel',
    defaultMessage: 'Keep draft',
    description: 'Button that leaves the draft of a protocol as it is.',
  },
});

/** Asks, and then removes the unpublished changes of the draft. */
export function useDiscardDraft() {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  const router = useRouter();
  const { push } = useGuardedRouter();
  const {
    client,
    summary: { lineageId, live, draft },
  } = useProtocol();

  return async () => {
    let isDeleted = false;
    const isConfirmed = await confirm({
      intent: 'destructive',
      title: intl.formatMessage(live ? messages.title : messages.deleteTitle),
      description: live
        ? intl.formatMessage(messages.description, {
            count: draft?.changedSincePublish ?? 0,
            live: live.versionNumber,
          })
        : intl.formatMessage(messages.deleteDescription),
      confirmLabel: intl.formatMessage(
        live ? messages.confirm : messages.deleteConfirm,
      ),
      cancelLabel: intl.formatMessage(messages.cancel),
      describeError: sentenceOf,
      onConfirm: async () => {
        isDeleted = succeed(await client.versions.discard()) === 'deleted';
      },
    });
    if (isConfirmed !== true) return;
    if (isDeleted || live === null) {
      await push('/dashboard/protocols');
    } else if (live.schemaVersion < CURRENT_SCHEMA_VERSION) {
      // The protocol then has no draft, because Fresco cannot edit the version.
      await push(
        protocolPath(lineageId, `v${live.versionNumber}`, { page: 'overview' }),
      );
    }
    router.refresh();
  };
}
