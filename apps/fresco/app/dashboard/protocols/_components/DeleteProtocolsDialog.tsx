'use client';

import {
  Check,
  Download,
  PencilLine,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import {
  type ComponentProps,
  type ReactNode,
  useEffect,
  useState,
} from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { deleteProtocols, getDeletionSummary } from '~/actions/protocols';
import GuardedLink from '~/components/navigation/GuardedLink';
import type { DeletionSummary } from '~/lib/protocol/deletionSummary';

import StatusBadge from './status/StatusBadge';
import VersionChip from './status/VersionChip';

const messages = defineMessages({
  title: {
    id: 'fresco.deleteProtocol.title',
    defaultMessage: 'Delete {name}?',
    description:
      'Title of the dialog that asks for confirmation before a protocol is deleted. name is the name of the protocol.',
  },
  description: {
    id: 'fresco.deleteProtocol.description',
    defaultMessage:
      'This permanently deletes every version of the protocol, its draft and all of its interviews. You cannot undo it.',
    description: 'Warning in the dialog that deletes a protocol.',
  },
  unpublishedChanges: {
    id: 'fresco.deleteProtocol.unpublishedChanges',
    defaultMessage: 'Unpublished changes',
    description:
      'Shown beside the draft of a protocol that is about to be deleted, when the draft was changed after the last publication.',
  },
  noUnpublishedChanges: {
    id: 'fresco.deleteProtocol.noUnpublishedChanges',
    defaultMessage: 'No unpublished changes',
    description:
      'Shown beside the draft of a protocol that is about to be deleted, when the draft is the same as a published version.',
  },
  youAreEditing: {
    id: 'fresco.deleteProtocol.youAreEditing',
    defaultMessage: 'You are editing',
    description:
      'Shown beside the draft of a protocol that is about to be deleted, when the researcher who deletes it is editing it in a tab of the browser.',
  },
  interviews: {
    id: 'fresco.deleteProtocol.interviews',
    defaultMessage:
      '{count, plural, =0 {No interviews} one {# interview} other {# interviews}}',
    description:
      'Number of interviews that are deleted with one version of a protocol. count is that number.',
  },
  notExported: {
    id: 'fresco.deleteProtocol.notExported',
    defaultMessage: '{count, plural, other {# not exported}}',
    description:
      'Number of interviews of one version of a protocol that were not exported. It can be joined in a list with the number that are in progress. count is that number.',
  },
  inProgress: {
    id: 'fresco.deleteProtocol.inProgress',
    defaultMessage: '{count, plural, other {# in progress}}',
    description:
      'Number of interviews of one version of a protocol that are not completed. It can be joined in a list with the number that were not exported. count is that number.',
  },
  allExported: {
    id: 'fresco.deleteProtocol.allExported',
    defaultMessage: 'All exported',
    description:
      'Says that all the interviews of one version of a protocol were exported.',
  },
  unexported: {
    id: 'fresco.deleteProtocol.unexported',
    defaultMessage:
      '<strong>{count, plural, one {# interview has not been exported.} other {# interviews have not been exported.}}</strong> Export the data first if you need to keep it.',
    description:
      'Warning in the dialog that deletes a protocol. The strong element is bold. count is the number of interviews that were not exported.',
  },
  export: {
    id: 'fresco.deleteProtocol.export',
    defaultMessage: 'Go to interviews',
    description:
      'Link in the dialog that deletes a protocol. It leads to the Interviews page, where interviews can be exported.',
  },
  deleting: {
    id: 'fresco.deleteProtocol.deleting',
    defaultMessage: 'Deleting…',
    description:
      'Label of the confirmation button while a protocol is deleted.',
  },
  confirm: {
    id: 'fresco.deleteProtocol.confirm',
    defaultMessage:
      '{count, plural, =0 {Delete protocol} one {Delete protocol and # interview} other {Delete protocol and # interviews}}',
    description:
      'Button that deletes a protocol with its interviews. count is the number of interviews.',
  },
  notDeleted: {
    id: 'fresco.deleteProtocol.notDeleted',
    defaultMessage: 'Nothing was deleted',
    description:
      'Heading of an alert in the dialog that deletes a protocol, shown when the deletion that the researcher confirmed did not take place.',
  },
  changed: {
    id: 'fresco.deleteProtocol.changed',
    defaultMessage:
      'An interview was started or the protocol was changed after you opened this dialog. The information in this dialog is now up to date. Check it before you try again.',
    description:
      'Explains why the confirmed deletion of a protocol did not take place. Shown below the heading "Nothing was deleted".',
  },
  failed: {
    id: 'fresco.deleteProtocol.failed',
    defaultMessage: 'An error occurred',
    description:
      'Heading of an alert in the dialog that deletes a protocol, shown when an error occurred during the deletion that the researcher confirmed.',
  },
  failedDescription: {
    id: 'fresco.deleteProtocol.failedDescription',
    defaultMessage:
      'The protocol may not have been deleted. Close this dialog and check the list of protocols.',
    description:
      'Explains what to do after an error during the deletion of a protocol, when it is not known whether it was deleted. Shown below the heading "An error occurred".',
  },
  notLoaded: {
    id: 'fresco.deleteProtocol.notLoaded',
    defaultMessage: 'The protocol cannot be deleted now',
    description:
      'Heading of an alert in the dialog that deletes a protocol, shown when Fresco could not find out what the deletion would delete.',
  },
  notLoadedDescription: {
    id: 'fresco.deleteProtocol.notLoadedDescription',
    defaultMessage:
      'An error occurred while Fresco was checking which interviews would be deleted. Close this dialog and try again.',
    description:
      'Explains why the button that deletes the protocol is not available. Shown below the heading "The protocol cannot be deleted now".',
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

type DeleteProtocolsDialogProps = Readonly<{
  open: boolean;
  onClose: (wasDeleted: boolean) => void;
  protocol: Readonly<{ lineageId: string; name: string }>;
  finalFocus?: ComponentProps<typeof Dialog>['finalFocus'];
}>;

/** Says what is deleted with a protocol, and deletes it after confirmation. */
export const DeleteProtocolsDialog = ({
  open,
  onClose,
  protocol: { lineageId, name },
  finalFocus,
}: DeleteProtocolsDialogProps) => {
  const intl = useAppIntl();

  const [isDeleting, setIsDeleting] = useState(false);
  const [summary, setSummary] = useState<DeletionSummary[] | null>(null);
  const [problem, setProblem] = useState<keyof typeof problems | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    let closed = false;
    const load = async () => {
      try {
        const loaded = await getDeletionSummary([lineageId]);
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
  }, [open, lineageId]);

  const deleteAsShown = async (shown: DeletionSummary[]) => {
    const lineageIds = [lineageId];
    const { status } = await deleteProtocols({ lineageIds, expected: shown });
    if (status === 'deleted') {
      onClose(true);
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

  const [deletion] = summary ?? [];
  const versions = deletion?.versions ?? [];
  const total = (count: 'interviews' | 'notExported') =>
    versions.reduce((sum, version) => sum + version[count], 0);
  const notExported = total('notExported');

  return (
    <Dialog
      open={open}
      closeDialog={() => onClose(false)}
      // The deletion runs to completion once started, so leaving mid-way would
      // look like a cancel while the protocol is still deleted.
      dismissible={!isDeleting}
      accent="destructive"
      finalFocus={finalFocus}
      title={intl.formatMessage(messages.title, { name })}
      description={intl.formatMessage(messages.description)}
      footer={
        <>
          <Button disabled={isDeleting} onClick={() => onClose(false)}>
            {intl.formatMessage(commonMessages.cancel)}
          </Button>
          <Button
            disabled={isDeleting || !deletion}
            onClick={() => void handleConfirm()}
            icon={<Trash2 />}
            color="destructive"
          >
            {isDeleting
              ? intl.formatMessage(messages.deleting)
              : intl.formatMessage(messages.confirm, {
                  count: total('interviews'),
                })}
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
      {deletion && (
        <ul className="border-outline divide-outline mb-6 divide-y rounded-sm border">
          {deletion.draftSequence !== null && (
            <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
              <StatusBadge status="draft" />
              <span className="flex flex-1 basis-40 items-center gap-2 font-bold">
                {intl.formatMessage(
                  deletion.hasUnpublishedChanges
                    ? messages.unpublishedChanges
                    : messages.noUnpublishedChanges,
                )}
              </span>
              {deletion.editor &&
                (deletion.editor.isYou ? (
                  <span className="flex items-center gap-2 text-sm">
                    <PencilLine aria-hidden className="size-4 shrink-0" />
                    {intl.formatMessage(messages.youAreEditing)}
                  </span>
                ) : (
                  <StatusBadge status="editing" person={deletion.editor} />
                ))}
            </li>
          )}
          {deletion.versions.map((version) => (
            <VersionItem key={version.id} version={version} />
          ))}
        </ul>
      )}
      {notExported > 0 && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Paragraph margin="none" className="flex-1 basis-60">
            {intl.formatMessage(messages.unexported, {
              count: notExported,
              strong: renderStrongChunks,
            })}
          </Paragraph>
          <Button size="sm" asChild icon={<Download aria-hidden />}>
            <GuardedLink href="/dashboard/interviews">
              {intl.formatMessage(messages.export)}
            </GuardedLink>
          </Button>
        </div>
      )}
    </Dialog>
  );
};

function VersionItem({
  version: { versionNumber, interviews, notExported, inProgress },
}: Readonly<{ version: DeletionSummary['versions'][number] }>) {
  const intl = useAppIntl();
  const notes = [
    { message: messages.notExported, count: notExported },
    { message: messages.inProgress, count: inProgress },
  ]
    .filter(({ count }) => count > 0)
    .map(({ message, count }) => intl.formatMessage(message, { count }));

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
      <VersionChip version={versionNumber} neutral />
      <strong className="flex-1 whitespace-nowrap">
        {intl.formatMessage(messages.interviews, { count: interviews })}
      </strong>
      {interviews > 0 && (
        <span className="flex items-center gap-2 text-sm">
          {notes.length > 0 ? (
            <TriangleAlert
              aria-hidden
              className="text-warning size-4 shrink-0"
            />
          ) : (
            <Check aria-hidden className="text-success size-4 shrink-0" />
          )}
          {notes.length > 0
            ? intl.formatList(notes, { type: 'unit' })
            : intl.formatMessage(messages.allExported)}
        </span>
      )}
    </li>
  );
}
