'use client';

import { useRouter } from 'next/navigation';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import type { ProtocolEditingClient } from '~/lib/protocol-editing/client';
import { protocolPath } from '~/lib/protocol-editing/paths';
import type { VersionSummary } from '~/lib/protocol-editing/viewModels';

import { sentenceOf, succeed } from './confirmOutcome';

const messages = defineMessages({
  title: {
    id: 'fresco.useEditFromVersion.title',
    defaultMessage: 'The draft has unpublished changes',
    description:
      'Title of the question shown when a person wants to edit from a published version of a protocol, but the draft has changes that are not published.',
  },
  description: {
    id: 'fresco.useEditFromVersion.description',
    defaultMessage:
      'Fresco keeps a copy of the draft as a separate protocol, so that nothing is lost. The draft then starts again from version {version, number}.',
    description:
      'Explains what happens when a person edits from a published version of a protocol although the draft has changes that are not published.',
  },
  confirm: {
    id: 'fresco.useEditFromVersion.confirm',
    defaultMessage: 'Keep a copy and continue',
    description:
      'Button that copies the draft of a protocol to a separate protocol, and then starts the draft again from a published version.',
  },
  cancel: {
    id: 'fresco.useEditFromVersion.cancel',
    defaultMessage: 'Cancel',
    description: 'Button that leaves the draft of a protocol as it is.',
  },
  failed: {
    id: 'fresco.useEditFromVersion.failed',
    defaultMessage: 'You cannot edit from this version now',
    description:
      'Title of the dialog shown when a draft could not be started from a published version of a protocol. The body says why.',
  },
  ok: {
    id: 'fresco.useEditFromVersion.ok',
    defaultMessage: 'OK',
    description:
      'Button that closes the dialog about a draft that could not be started from a published version.',
  },
});

type Version = Pick<VersionSummary, 'rowId' | 'versionNumber'>;

/** Starts the draft again from a version, and opens it. */
export function useEditFromVersion({
  client,
  lineageId,
}: Readonly<{ client: ProtocolEditingClient; lineageId: string }>) {
  const intl = useAppIntl();
  const { confirm, openDialog } = useDialog();
  const router = useRouter();
  const { push } = useGuardedRouter();

  return async ({ rowId, versionNumber }: Version) => {
    const { data, error } = await client.versions.editFrom({
      rowId,
      replaceChanges: false,
    });
    if (error !== null) {
      await openDialog({
        type: 'acknowledge',
        intent: 'info',
        title: intl.formatMessage(messages.failed),
        description: error,
        actions: {
          primary: { label: intl.formatMessage(messages.ok), value: true },
        },
      });
      return;
    }
    if (data === 'hasChanges') {
      const isConfirmed = await confirm({
        intent: 'warning',
        title: intl.formatMessage(messages.title),
        description: intl.formatMessage(messages.description, {
          version: versionNumber,
        }),
        confirmLabel: intl.formatMessage(messages.confirm),
        cancelLabel: intl.formatMessage(messages.cancel),
        describeError: sentenceOf,
        onConfirm: async () => {
          succeed(
            await client.versions.editFrom({ rowId, replaceChanges: true }),
          );
        },
      });
      if (isConfirmed !== true) return;
    }
    await push(protocolPath(lineageId, 'draft', { page: 'stages' }));
    router.refresh();
  };
}
