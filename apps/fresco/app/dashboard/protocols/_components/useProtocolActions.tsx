'use client';

import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage } from '@codaco/app-i18n/react';
import { useToast } from '@codaco/fresco-ui/Toast';
import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';
import { duplicateProtocol, startDraft } from '~/actions/createProtocol';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import { useCopyLink } from '~/hooks/useCopyLink';
import { useIsMounted } from '~/hooks/useIsMounted';
import { versionFileUrl } from '~/lib/protocol-editing/downloadProtocol';
import {
  participantPath,
  protocolPath,
  upgradePath,
} from '~/lib/protocol-editing/paths';
import type { ListedProtocol } from '~/queries/protocolSummary';

import { useDownloadFile } from './useDownloadFile';
import { useLostNamesNotice } from './useLostNamesNotice';

const messages = defineMessages({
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
  const copyToClipboard = useCopyLink();
  const tellLostNames = useLostNamesNotice();
  const isMounted = useIsMounted();
  const [isStarting, setIsStarting] = useState(false);

  const isOlderSchema =
    live !== null && live.schemaVersion < CURRENT_SCHEMA_VERSION;
  const draftPath = protocolPath(lineageId, 'draft', { page: 'stages' });

  const startEditing = async () => {
    setIsStarting(true);
    try {
      const opened = await startDraft(lineageId);
      if (opened.status !== 'open') {
        throw new Error(`Not opened: ${opened.status}`);
      }
      await tellLostNames(opened);
      if (isMounted.current) void push(draftPath);
    } catch {
      add({
        variant: 'destructive',
        title: <AppMessage message={messages.notEdited} />,
        description: <AppMessage message={messages.notEditedDescription} />,
      });
    } finally {
      setIsStarting(false);
    }
  };

  const edit: Readonly<{
    kind: 'viewDraft' | 'editDraft' | 'edit';
    /** Without one, there is no draft yet, and `start` makes it. */
    href?: Route;
    start: () => void;
    isStarting: boolean;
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
    isStarting,
  };

  const copyLink = () =>
    copyToClipboard(window.location.origin + participantPath(lineageId));

  const copyProtocol = async () => {
    const outcome = await duplicateProtocol(lineageId);
    if (outcome.status !== 'created') {
      throw new Error(`Not duplicated: ${outcome.status}`);
    }
    router.refresh();
    void tellLostNames(outcome);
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
