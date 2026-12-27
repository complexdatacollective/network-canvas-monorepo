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
  useId,
  useRef,
  useState,
} from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { resolveInterviewIds } from '~/actions/interviews';
import { deleteProtocols, getDeletionSummary } from '~/actions/protocols';
import type { InterviewsSearchParams } from '~/app/dashboard/_components/InterviewsTable/searchParams';
import { ExportInterviewsDialog } from '~/app/dashboard/interviews/_components/ExportInterviewsDialog';
import type { DeletionSummary } from '~/lib/protocol/deletionSummary';

import StatusBadge from './status/StatusBadge';
import VersionChip from './status/VersionChip';

const messages = defineMessages({
  title: {
    id: 'fresco.deleteProtocol.title',
    defaultMessage:
      '{count, plural, =1 {Delete {name}?} other {Delete # protocols?}}',
    description:
      'Title of the dialog that asks for confirmation before one or more protocols are deleted. count is the number of protocols. name is the name of the protocol when there is only one.',
  },
  description: {
    id: 'fresco.deleteProtocol.description',
    defaultMessage:
      '{count, plural, one {This permanently deletes every version of the protocol, its draft and all of its interviews.} other {This permanently deletes every version of these protocols, their drafts and all of their interviews.}} You cannot undo it.',
    description:
      'Warning in the dialog that deletes one or more protocols. count is the number of protocols.',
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
    defaultMessage: 'Export',
    description:
      'Button in the dialog that deletes a protocol. It opens the dialog that exports the interviews of the protocol. A verb.',
  },
  exporting: {
    id: 'fresco.deleteProtocol.exporting',
    defaultMessage:
      'The export is in progress. You can delete {count, plural, one {the protocol} other {the protocols}} after it has finished.',
    description:
      'Shown in the dialog that deletes one or more protocols while their interviews are being exported, when the button that deletes them is not available. count is the number of protocols.',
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
      '{protocols, plural, one {Delete protocol} other {Delete # protocols}}{count, plural, =0 {} one { and # interview} other { and # interviews}}',
    description:
      'Button that deletes one or more protocols with their interviews. protocols is the number of protocols, and count is the number of interviews.',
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
      'An interview was started or a protocol was changed after you opened this dialog. The information in this dialog is now up to date. Check it before you try again.',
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
      '{count, plural, one {The protocol} other {The protocols}} may not have been deleted. Close this dialog and check the list of protocols.',
    description:
      'Explains what to do after an error during the deletion of one or more protocols, when it is not known whether they were deleted. Shown below the heading "An error occurred". count is the number of protocols.',
  },
  notLoaded: {
    id: 'fresco.deleteProtocol.notLoaded',
    defaultMessage:
      '{count, plural, one {The protocol} other {The protocols}} cannot be deleted now',
    description:
      'Heading of an alert in the dialog that deletes one or more protocols, shown when Fresco could not find out what the deletion would delete. count is the number of protocols.',
  },
  notLoadedDescription: {
    id: 'fresco.deleteProtocol.notLoadedDescription',
    defaultMessage:
      'An error occurred while Fresco was checking which interviews would be deleted. Close this dialog and try again.',
    description:
      'Explains why the button that deletes the protocol is not available. Shown below the heading "The protocol cannot be deleted now".',
  },
  notExportable: {
    id: 'fresco.deleteProtocol.notExportable',
    defaultMessage: 'The interviews cannot be exported now',
    description:
      'Heading of an alert in the dialog that deletes a protocol, shown when Fresco could not find the interviews that the researcher wants to export first.',
  },
  notExportableDescription: {
    id: 'fresco.deleteProtocol.notExportableDescription',
    defaultMessage:
      'An error occurred while Fresco was looking for the interviews. Try again.',
    description:
      'Explains why an export did not start. Shown below the heading "The interviews cannot be exported now".',
  },
  gone: {
    id: 'fresco.deleteProtocol.gone',
    defaultMessage:
      '{count, plural, one {The protocol was already deleted} other {The protocols were already deleted}}',
    description:
      'Heading of an alert in the dialog that deletes one or more protocols, shown when none of them exists any longer. count is the number of protocols.',
  },
  goneDescription: {
    id: 'fresco.deleteProtocol.goneDescription',
    defaultMessage:
      '{count, plural, one {It was} other {They were}} deleted after you opened the list of protocols.',
    description:
      'Shown below the heading "The protocol was already deleted". It means that another researcher, or the same researcher in another tab, deleted the protocol. count is the number of protocols.',
  },
});

const problems = {
  changed: { title: messages.notDeleted, description: messages.changed },
  failed: { title: messages.failed, description: messages.failedDescription },
  notLoaded: {
    title: messages.notLoaded,
    description: messages.notLoadedDescription,
  },
  notExportable: {
    title: messages.notExportable,
    description: messages.notExportableDescription,
  },
};

const renderStrongChunks = (chunks: ReactNode[]) => <strong>{chunks}</strong>;

type DeleteProtocolsDialogProps = Readonly<{
  open: boolean;
  onClose: (wasDeleted: boolean) => void;
  protocols: readonly Readonly<{ lineageId: string; name: string }>[];
  finalFocus?: ComponentProps<typeof Dialog>['finalFocus'];
}>;

/** All the interviews of these protocols, whatever else the page filters. */
const interviewsOf = (
  lineageIds: readonly string[],
): InterviewsSearchParams => ({
  page: 1,
  perPage: 10,
  sort: 'none',
  sortField: 'lastUpdated',
  q: null,
  protocol: lineageIds.map((lineageId) => ({ lineageId, versions: 'all' })),
  started: null,
  updated: null,
  progress: null,
  exported: null,
  network: null,
});

const total = (
  summary: readonly DeletionSummary[],
  count: 'interviews' | 'notExported',
) =>
  summary
    .flatMap(({ versions }) => versions)
    .reduce((sum, version) => sum + version[count], 0);

/** Says what is deleted with the protocols, and deletes after confirmation. */
export const DeleteProtocolsDialog = ({
  open,
  onClose,
  protocols,
  finalFocus,
}: DeleteProtocolsDialogProps) => {
  const intl = useAppIntl();

  const [isDeleting, setIsDeleting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportIds, setExportIds] = useState<string[]>([]);
  const [isChoosingExport, setIsChoosingExport] = useState(false);
  const [summary, setSummary] = useState<DeletionSummary[] | null>(null);
  const [problem, setProblem] = useState<keyof typeof problems | null>(null);

  // The page passes new objects after each refresh, so compare the ids.
  const requested = protocols.map(({ lineageId }) => lineageId).join(',');
  const reload = useRef<() => Promise<void>>(null);
  useEffect(() => {
    if (!open) return undefined;
    let closed = false;
    const load = async () => {
      try {
        const loaded = await getDeletionSummary(requested.split(','));
        if (!closed) setSummary(loaded);
      } catch {
        if (!closed) setProblem('notLoaded');
      }
    };
    reload.current = load;
    void load();
    return () => {
      closed = true;
      reload.current = null;
      setSummary(null);
      setProblem(null);
      setIsChoosingExport(false);
    };
  }, [open, requested]);

  const lineageIds = summary?.map(({ lineageId }) => lineageId) ?? [];

  const deleteAsShown = async (expected: DeletionSummary[]) => {
    const { status } = await deleteProtocols({ lineageIds, expected });
    if (status === 'deleted') {
      onClose(true);
      return;
    }
    if (status === 'changed') await reload.current?.();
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

  const chooseExport = async () => {
    setProblem(null);
    // Each opening of the dialog has a function of its own.
    const opening = reload.current;
    const { error, ids } = await resolveInterviewIds(
      interviewsOf(lineageIds),
    ).catch(() => ({ error: true, ids: [] }));
    if (reload.current !== opening) return;
    if (error) {
      setProblem('notExportable');
      return;
    }
    setExportIds(ids);
    setIsChoosingExport(true);
  };

  const waitForExport = async (finished: Promise<void>) => {
    setIsExporting(true);
    await finished;
    setIsExporting(false);
    await reload.current?.();
  };

  const isGone = summary?.length === 0;
  const count = protocols.length;
  const notExported = total(summary ?? [], 'notExported');
  const close = () => onClose(isGone);

  return (
    <Dialog
      open={open}
      closeDialog={close}
      // The deletion runs to completion once started, so leaving mid-way would
      // look like a cancel while the protocol is still deleted.
      dismissible={!isDeleting}
      accent={isGone ? 'default' : 'destructive'}
      finalFocus={finalFocus}
      title={intl.formatMessage(messages.title, {
        count,
        name: protocols[0]?.name,
      })}
      description={intl.formatMessage(messages.description, { count })}
      footer={
        isGone ? (
          <Button color="primary" onClick={close}>
            {intl.formatMessage(commonMessages.close)}
          </Button>
        ) : (
          <>
            <Button disabled={isDeleting} onClick={close}>
              {intl.formatMessage(commonMessages.cancel)}
            </Button>
            <Button
              disabled={isDeleting || isExporting || !summary}
              onClick={() => void handleConfirm()}
              icon={<Trash2 />}
              color="destructive"
              className="h-auto min-h-12 max-w-full py-2 text-wrap"
            >
              {isDeleting
                ? intl.formatMessage(messages.deleting)
                : intl.formatMessage(messages.confirm, {
                    protocols: summary?.length ?? count,
                    count: total(summary ?? [], 'interviews'),
                  })}
            </Button>
          </>
        )
      }
    >
      {isGone && (
        <Alert variant="info">
          <AlertTitle>
            {intl.formatMessage(messages.gone, { count })}
          </AlertTitle>
          <AlertDescription>
            {intl.formatMessage(messages.goneDescription, { count })}
          </AlertDescription>
        </Alert>
      )}
      {problem && !isGone && (
        <Alert variant="destructive">
          <AlertTitle>
            {intl.formatMessage(problems[problem].title, { count })}
          </AlertTitle>
          <AlertDescription>
            {intl.formatMessage(problems[problem].description, { count })}
          </AlertDescription>
        </Alert>
      )}
      {summary?.map((deletion) => (
        <DeletedProtocol
          key={deletion.lineageId}
          deletion={deletion}
          showName={count > 1}
        />
      ))}
      {isExporting ? (
        <Paragraph margin="none" role="status">
          {intl.formatMessage(messages.exporting, { count })}
        </Paragraph>
      ) : (
        notExported > 0 && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Paragraph margin="none" className="flex-1 basis-60">
              {intl.formatMessage(messages.unexported, {
                count: notExported,
                strong: renderStrongChunks,
              })}
            </Paragraph>
            <Button
              size="sm"
              icon={<Download aria-hidden />}
              disabled={isDeleting}
              onClick={() => void chooseExport()}
            >
              {intl.formatMessage(messages.export)}
            </Button>
          </div>
        )
      )}
      <ExportInterviewsDialog
        open={isChoosingExport}
        handleCancel={() => setIsChoosingExport(false)}
        interviewIds={exportIds}
        onStart={(finished) => void waitForExport(finished)}
      />
    </Dialog>
  );
};

function DeletedProtocol({
  deletion: { name, versions, draftSequence, hasUnpublishedChanges, editor },
  showName,
}: Readonly<{ deletion: DeletionSummary; showName: boolean }>) {
  const intl = useAppIntl();
  const headingId = useId();
  // A draft without changes is not shown, unless somebody is editing it.
  const showsDraft =
    draftSequence !== null && (hasUnpublishedChanges || editor !== null);
  return (
    <>
      {showName && (
        <Heading id={headingId} level="h3" className="text-lg wrap-anywhere">
          <bdi>{name}</bdi>
        </Heading>
      )}
      <ul
        aria-labelledby={showName ? headingId : undefined}
        className="border-outline divide-outline mb-6 divide-y rounded-sm border"
      >
        {showsDraft && (
          <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
            <StatusBadge status="draft" />
            <span className="flex flex-1 basis-40 items-center gap-2 font-bold">
              {intl.formatMessage(
                hasUnpublishedChanges
                  ? messages.unpublishedChanges
                  : messages.noUnpublishedChanges,
              )}
            </span>
            {editor &&
              (editor.isYou ? (
                <span className="flex items-center gap-2 text-sm">
                  <PencilLine aria-hidden className="size-4 shrink-0" />
                  {intl.formatMessage(messages.youAreEditing)}
                </span>
              ) : (
                <StatusBadge status="editing" person={editor} />
              ))}
          </li>
        )}
        {versions.map((version) => (
          <VersionItem key={version.id} version={version} />
        ))}
      </ul>
    </>
  );
}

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
            <Check aria-hidden className="text-success-ink size-4 shrink-0" />
          )}
          {notes.length > 0
            ? intl.formatList(notes, { type: 'unit' })
            : intl.formatMessage(messages.allExported)}
        </span>
      )}
    </li>
  );
}
