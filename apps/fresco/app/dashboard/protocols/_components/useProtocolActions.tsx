'use client';

import type { Route } from 'next';
import { useRouter } from 'next/navigation';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage } from '@codaco/app-i18n/react';
import { useToast } from '@codaco/fresco-ui/Toast';
import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';
import { duplicateProtocol, startDraft } from '~/actions/createProtocol';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import { versionFileUrl } from '~/lib/protocol-editing/downloadProtocol';
import { protocolPath, upgradePath } from '~/lib/protocol-editing/paths';
import type { ListedProtocol } from '~/queries/protocolSummary';

import { useDownloadFile } from './useDownloadFile';

const messages = defineMessages({
  copying: {
    id: 'fresco.useProtocolActions.copying',
    defaultMessage: 'Copying URL to clipboard...',
    description:
      'Toast shown on the Protocols page while the participant link of a protocol is being copied to the clipboard.',
  },
  copied: {
    id: 'fresco.useProtocolActions.copied',
    defaultMessage: 'URL copied to clipboard!',
    description:
      'Toast shown on the Protocols page after the participant link of a protocol has been copied to the clipboard.',
  },
  notCopied: {
    id: 'fresco.useProtocolActions.notCopied',
    defaultMessage: 'Failed to copy URL to clipboard.',
    description:
      'Error toast shown on the Protocols page when copying the participant link of a protocol failed, for example because the browser refused access.',
  },
  duplicating: {
    id: 'fresco.useProtocolActions.duplicating',
    defaultMessage: 'Duplicating “{name}”...',
    description:
      'Toast shown on the Protocols page while a copy of a protocol is being made. name is the name of the protocol.',
  },
  duplicated: {
    id: 'fresco.useProtocolActions.duplicated',
    defaultMessage: '“{name}” is a new protocol.',
    description:
      'Toast shown on the Protocols page after a copy of a protocol was made. name is the name of the copy.',
  },
  notDuplicated: {
    id: 'fresco.useProtocolActions.notDuplicated',
    defaultMessage: 'The protocol was not duplicated. Try again.',
    description:
      'Error toast shown on the Protocols page when making a copy of a protocol failed.',
  },
  notEdited: {
    id: 'fresco.useProtocolActions.notEdited',
    defaultMessage: 'The protocol cannot be edited now',
    description:
      'Title of the error toast shown on the Protocols page when Fresco could not make a draft of a published protocol.',
  },
  notEditedDescription: {
    id: 'fresco.useProtocolActions.notEditedDescription',
    defaultMessage: 'An error occurred. Reload the page and try again.',
    description:
      'Body of the error toast shown on the Protocols page when Fresco could not make a draft of a published protocol.',
  },
});

/** What can be done with a protocol, from its row or from the menu there. */
export function useProtocolActions(
  { lineageId, name, live, draft }: ListedProtocol,
  viewerId: string,
) {
  const router = useRouter();
  const { push } = useGuardedRouter();
  const { add, promise } = useToast();
  const { download } = useDownloadFile();

  const isOlderSchema =
    live !== null && live.schemaVersion < CURRENT_SCHEMA_VERSION;
  const draftPath = protocolPath(lineageId, 'draft', { page: 'stages' });

  const startEditing = async () => {
    try {
      const { status } = await startDraft(lineageId);
      if (status !== 'open') throw new Error(`Not opened: ${status}`);
      void push(draftPath);
    } catch {
      add({
        variant: 'destructive',
        title: <AppMessage message={messages.notEdited} />,
        description: <AppMessage message={messages.notEditedDescription} />,
      });
    }
  };

  const edit: Readonly<{
    kind: 'viewDraft' | 'editDraft' | 'edit';
    /** Without one, there is no draft yet, and `start` makes it. */
    href?: Route;
    start: () => void;
  }> = {
    kind:
      draft === null
        ? 'edit'
        : draft.editor !== null && draft.editor.userId !== viewerId
          ? 'viewDraft'
          : 'editDraft',
    href:
      draft !== null
        ? draftPath
        : isOlderSchema
          ? upgradePath(lineageId, live.versionNumber)
          : undefined,
    start: () => void startEditing(),
  };

  const copyLink = () => {
    const url = `${window.location.origin}/onboard/${lineageId}`;
    void promise(navigator.clipboard.writeText(url), {
      loading: { description: <AppMessage message={messages.copying} /> },
      success: { description: <AppMessage message={messages.copied} /> },
      error: { description: <AppMessage message={messages.notCopied} /> },
    });
  };

  const copyProtocol = async () => {
    const outcome = await duplicateProtocol(lineageId);
    if (outcome.status !== 'created') {
      throw new Error(`Not duplicated: ${outcome.status}`);
    }
    router.refresh();
    return outcome.name;
  };
  const duplicate = () => {
    void promise(copyProtocol(), {
      loading: {
        description: (
          <AppMessage message={messages.duplicating} values={{ name }} />
        ),
      },
      success: (copy) => ({
        description: (
          <AppMessage message={messages.duplicated} values={{ name: copy }} />
        ),
      }),
      error: { description: <AppMessage message={messages.notDuplicated} /> },
    });
  };

  return {
    isOlderSchema,
    edit,
    copyLink,
    downloadVersion: (rowId: string) =>
      void download(versionFileUrl(rowId), name),
    duplicate,
  };
}
