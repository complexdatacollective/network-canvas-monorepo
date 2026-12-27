'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import { useIsMounted } from '~/hooks/useIsMounted';
import type {
  EditedFrom,
  ProtocolEditingClient,
} from '~/lib/protocol-editing/client';
import { protocolPath } from '~/lib/protocol-editing/paths';
import type { VersionSummary } from '~/lib/protocol-editing/viewModels';

import { useLostNamesNotice } from '../../_components/useLostNamesNotice';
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
  failed: {
    id: 'fresco.useEditFromVersion.failed',
    defaultMessage: 'You cannot edit from this version now',
    description:
      'Title of the dialog shown when a draft could not be started from a published version of a protocol. The body says why.',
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
  const tellLostNames = useLostNamesNotice();

  const isMounted = useIsMounted();
  const [isStarting, setIsStarting] = useState(false);

  const start = async ({ rowId, versionNumber }: Version) => {
    const { data, error } = await client.versions.editFrom({
      rowId,
      replaceChanges: false,
    });
    if (error !== null) {
      if (!isMounted.current) return;
      await openDialog({
        type: 'acknowledge',
        intent: 'info',
        title: intl.formatMessage(messages.failed),
        description: error,
      });
      return;
    }
    let edited: EditedFrom = data;
    if (edited.status === 'hasChanges') {
      if (!isMounted.current) return;
      const isConfirmed = await confirm({
        intent: 'warning',
        title: intl.formatMessage(messages.title),
        description: intl.formatMessage(messages.description, {
          version: versionNumber,
        }),
        confirmLabel: intl.formatMessage(messages.confirm),
        describeError: sentenceOf,
        onConfirm: async () => {
          edited = succeed(
            await client.versions.editFrom({ rowId, replaceChanges: true }),
          );
        },
      });
      if (isConfirmed !== true) return;
    }
    if (edited.status === 'open') await tellLostNames(edited);
    if (!isMounted.current) return;
    await push(protocolPath(lineageId, 'draft', { page: 'stages' }));
    router.refresh();
  };

  const editFromVersion = async (version: Version) => {
    setIsStarting(true);
    try {
      await start(version);
    } finally {
      setIsStarting(false);
    }
  };
  return { editFromVersion, isStarting };
}
