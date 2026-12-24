'use client';

import { Trash2 } from 'lucide-react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { useEffect, useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import { deleteProtocols, getDeletionSummary } from '~/actions/protocols';
import type { DeletionSummary } from '~/lib/protocol/deletionSummary';

import type { ProtocolWithInterviews } from '../../_components/ProtocolsTable/ProtocolsTableClient';

const messages = defineMessages({
  title: {
    id: 'fresco.deleteProtocols.title',
    defaultMessage: 'Are you absolutely sure?',
    description: 'Permanent protocol deletion confirmation title.',
  },
  description: {
    id: 'fresco.deleteProtocols.description',
    defaultMessage:
      'This action cannot be undone. This will permanently delete {count, plural, one {# protocol} other {# protocols}}.',
    description: 'Permanent deletion warning; count is the selection size.',
  },
  warning: {
    id: 'fresco.deleteProtocols.warning',
    defaultMessage: 'Warning',
    description: 'Heading for a warning about related interview data.',
  },
  unexported: {
    id: 'fresco.deleteProtocols.unexported',
    defaultMessage:
      '{count, plural, one {The selected protocol has interview data that <strong>has not yet been exported.</strong> Deleting this protocol will also delete the interview data.} other {One or more of the selected protocols have interview data that <strong>has not yet been exported.</strong> Deleting these protocols will also delete the interview data.}}',
    description: 'Warns about deleting related unexported interview data.',
  },
  exported: {
    id: 'fresco.deleteProtocols.exported',
    defaultMessage:
      '{count, plural, one {The selected protocol has interview data that will also be deleted.} other {One or more of the selected protocols have interview data that will also be deleted.}} This data is marked as having been exported, but you may wish to confirm this before proceeding.',
    description: 'Warning for related interview data marked as exported.',
  },
  deleting: {
    id: 'fresco.deleteProtocols.deleting',
    defaultMessage: 'Deleting\u2026',
    description: 'Busy state while deleting selected protocols.',
  },
  confirm: {
    id: 'fresco.deleteProtocols.confirm',
    defaultMessage: 'Permanently Delete',
    description: 'Confirmation button for permanent deletion.',
  },
  notDeleted: {
    id: 'fresco.deleteProtocols.notDeleted',
    defaultMessage: 'Nothing was deleted',
    description:
      'Heading of an alert in the protocol deletion dialog, shown when the deletion that the researcher confirmed did not take place.',
  },
  changed: {
    id: 'fresco.deleteProtocols.changed',
    defaultMessage:
      'An interview was started or a protocol was changed after you opened this dialog. The information in this dialog is now up to date. Check it before you try again.',
    description:
      'Explains why the confirmed deletion of protocols did not take place. Shown below the heading "Nothing was deleted".',
  },
  failed: {
    id: 'fresco.deleteProtocols.failed',
    defaultMessage: 'An error occurred',
    description:
      'Heading of an alert in the protocol deletion dialog, shown when an error occurred during the deletion that the researcher confirmed.',
  },
  failedDescription: {
    id: 'fresco.deleteProtocols.failedDescription',
    defaultMessage:
      'The protocols may not have been deleted. Close this dialog and check the list of protocols.',
    description:
      'Explains what to do after an error during the deletion of protocols, when it is not known whether they were deleted. Shown below the heading "An error occurred".',
  },
  notLoaded: {
    id: 'fresco.deleteProtocols.notLoaded',
    defaultMessage: 'The protocols cannot be deleted now',
    description:
      'Heading of an alert in the protocol deletion dialog, shown when Fresco could not find out what the deletion would delete.',
  },
  notLoadedDescription: {
    id: 'fresco.deleteProtocols.notLoadedDescription',
    defaultMessage:
      'An error occurred while Fresco was checking which interviews would be deleted. Close this dialog and try again.',
    description:
      'Explains why the button that deletes the protocols is not available. Shown below the heading "The protocols cannot be deleted now".',
  },
});

const problems = {
  changed: { title: messages.notDeleted, description: messages.changed },
  failed: { title: messages.failed, description: messages.failedDescription },
  notLoaded: {
    title: messages.notLoaded,
    description: messages.notLoadedDescription,
  },
};

const renderStrongChunks = (chunks: ReactNode[]) => <strong>{chunks}</strong>;

type DeleteProtocolsDialogProps = {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  protocolsToDelete: ProtocolWithInterviews[];
};

export const DeleteProtocolsDialog = ({
  open,
  setOpen,
  protocolsToDelete,
}: DeleteProtocolsDialogProps) => {
  const intl = useAppIntl();

  const [isDeleting, setIsDeleting] = useState(false);
  const [summary, setSummary] = useState<DeletionSummary[] | null>(null);
  const [problem, setProblem] = useState<keyof typeof problems | null>(null);

  // The list is a new array whenever the page is refreshed.
  const idsToDelete = protocolsToDelete.map(({ id }) => id).join();

  useEffect(() => {
    if (!open) return undefined;
    let closed = false;
    const load = async () => {
      try {
        const loaded = await getDeletionSummary(idsToDelete.split(','));
        if (!closed) setSummary(loaded);
      } catch {
        if (!closed) setProblem('notLoaded');
      }
    };
    void load();
    return () => {
      closed = true;
      setSummary(null);
      setProblem(null);
    };
  }, [open, idsToDelete]);

  const versions = summary?.flatMap((protocol) => protocol.versions) ?? [];
  const protocolsInfo = {
    hasInterviews: versions.some(({ interviews }) => interviews > 0),
    hasUnexportedInterviews: versions.some(
      ({ notExported }) => notExported > 0,
    ),
  };

  const deleteAsShown = async (shown: DeletionSummary[]) => {
    const lineageIds = shown.map(({ lineageId }) => lineageId);
    const { status } = await deleteProtocols({ lineageIds, expected: shown });
    if (status === 'deleted') {
      setOpen(false);
      return;
    }
    if (status === 'changed') setSummary(await getDeletionSummary(lineageIds));
    setProblem(status);
  };

  const handleConfirm = async () => {
    if (!summary) return;
    setIsDeleting(true);
    setProblem(null);
    try {
      await deleteAsShown(summary);
    } catch {
      setProblem('failed');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCancelDialog = () => {
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      closeDialog={() => handleCancelDialog()}
      // The deletion runs to completion once started, so leaving mid-way would
      // look like a cancel while the protocols are still deleted.
      dismissible={!isDeleting}
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(messages.description, {
        count: protocolsToDelete.length,
      })}
      footer={
        <>
          <Button disabled={isDeleting} onClick={handleCancelDialog}>
            {intl.formatMessage(commonMessages.cancel)}
          </Button>
          <Button
            disabled={isDeleting || !summary?.length}
            onClick={() => void handleConfirm()}
            icon={<Trash2 />}
            color="destructive"
          >
            {isDeleting
              ? intl.formatMessage(messages.deleting)
              : intl.formatMessage(messages.confirm)}
          </Button>
        </>
      }
    >
      {problem && (
        <Alert variant="destructive">
          <AlertTitle>{intl.formatMessage(problems[problem].title)}</AlertTitle>
          <AlertDescription>
            {intl.formatMessage(problems[problem].description)}
          </AlertDescription>
        </Alert>
      )}
      {protocolsInfo.hasInterviews &&
        !protocolsInfo.hasUnexportedInterviews && (
          <Alert variant="info">
            <AlertTitle>{intl.formatMessage(messages.warning)}</AlertTitle>
            <AlertDescription>
              {intl.formatMessage(messages.exported, {
                count: protocolsToDelete.length,
                strong: renderStrongChunks,
              })}
            </AlertDescription>
          </Alert>
        )}
      {protocolsInfo.hasUnexportedInterviews && (
        <Alert variant="destructive">
          <AlertTitle>{intl.formatMessage(messages.warning)}</AlertTitle>
          <AlertDescription>
            {intl.formatMessage(messages.unexported, {
              count: protocolsToDelete.length,
              strong: renderStrongChunks,
            })}
          </AlertDescription>
        </Alert>
      )}
    </Dialog>
  );
};
