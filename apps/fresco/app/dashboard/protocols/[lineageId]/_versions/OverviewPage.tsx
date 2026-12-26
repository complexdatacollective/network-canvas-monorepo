'use client';

import { Copy, GitCompare, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import Link from '~/components/Link';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import {
  comparePath,
  protocolPath,
  publishPath,
  reviewPath,
} from '~/lib/protocol-editing/paths';

import { useLostNamesNotice } from '../../_components/useLostNamesNotice';
import { useProtocol } from '../_shell/ProtocolContext';
import ProtocolMain from '../_shell/ProtocolMain';
import ReasonButton from '../_shell/ReasonButton';
import { useProtocolDialog } from '../_shell/useProtocolDialog';
import { ActionRow, Group } from './Group';
import ParticipantLinks, { type LinkParticipant } from './ParticipantLinks';
import { useDiscardDraft } from './useDiscardDraft';
import VersionRow, { DraftRow } from './VersionRow';

const messages = defineMessages({
  title: {
    id: 'fresco.OverviewPage.title',
    defaultMessage: 'Overview',
    description:
      'Title of the page with the versions, the links and the files of a protocol.',
  },
  live: {
    id: 'fresco.OverviewPage.live',
    defaultMessage:
      'Version {version, number} is live, so new interviews use it.',
    description:
      'Below the title of the overview of a protocol: the version that new interviews use.',
  },
  notLive: {
    id: 'fresco.OverviewPage.notLive',
    defaultMessage:
      'This protocol has only a draft. Publish it so that participants can take part.',
    description:
      'Below the title of the overview of a protocol that has no published version.',
  },
  versions: {
    id: 'fresco.OverviewPage.versions',
    defaultMessage: 'Versions',
    description:
      'Heading of the list with the draft and the versions of a protocol.',
  },
  interviews: {
    id: 'fresco.OverviewPage.interviews',
    defaultMessage:
      '{count, plural, =0 {There are no interviews yet. Each one stays on the version that it starts with.} one {# interview in total, {inProgress, number} in progress. It stays on the version that it started with.} other {# interviews in total, {inProgress, number} in progress. Each one stays on the version that it started with.}}',
    description:
      'Above the list of the versions of a protocol. count is the number of all interviews, and inProgress is the number of those that are not finished.',
  },
  compare: {
    id: 'fresco.OverviewPage.compare',
    defaultMessage: 'Compare versions',
    description:
      'Button that opens the page that shows what is different between two versions of a protocol.',
  },
  review: {
    id: 'fresco.OverviewPage.review',
    defaultMessage: 'Review protocol',
    description:
      'Link that opens the page on which a language model reviews a protocol. Verb.',
  },
  files: {
    id: 'fresco.OverviewPage.files',
    defaultMessage: 'Files and copies',
    description:
      'Heading of the actions that copy a protocol or discard its draft.',
  },
  duplicate: {
    id: 'fresco.OverviewPage.duplicate',
    defaultMessage: 'Duplicate as a new protocol',
    description: 'Name of the action that makes a separate copy of a protocol.',
  },
  duplicateText: {
    id: 'fresco.OverviewPage.duplicateText',
    defaultMessage: 'The copy has its own link, versions and interviews.',
    description:
      'Explains the action that makes a separate copy of a protocol.',
  },
  duplicateButton: {
    id: 'fresco.OverviewPage.duplicateButton',
    defaultMessage: 'Duplicate',
    description: 'Button that makes a separate copy of a protocol. Verb.',
  },
  duplicating: {
    id: 'fresco.OverviewPage.duplicating',
    defaultMessage: 'The protocol is being copied.',
    description:
      'Reason why the button that copies a protocol does nothing at the moment.',
  },
  notDuplicated: {
    id: 'fresco.OverviewPage.notDuplicated',
    defaultMessage: 'The protocol was not duplicated',
    description:
      'Title of the dialog shown when a protocol could not be copied. The body says why.',
  },
  discard: {
    id: 'fresco.OverviewPage.discard',
    defaultMessage: 'Discard the draft',
    description:
      'Name of the action that removes the unpublished changes of a protocol.',
  },
  discardText: {
    id: 'fresco.OverviewPage.discardText',
    defaultMessage:
      'Removes all unpublished changes. Version {live, number} and all interviews stay as they are.',
    description:
      'Explains the action that removes the unpublished changes of a protocol. live is the version that new interviews use.',
  },
  discardTextFirst: {
    id: 'fresco.OverviewPage.discardTextFirst',
    defaultMessage: 'No version is published, so this deletes the protocol.',
    description:
      'Explains the action that discards the draft of a protocol without a published version.',
  },
  discardButton: {
    id: 'fresco.OverviewPage.discardButton',
    defaultMessage: 'Discard draft',
    description: 'Button that removes the unpublished changes of a protocol.',
  },
  nothingToDiscard: {
    id: 'fresco.OverviewPage.nothingToDiscard',
    defaultMessage: 'The draft has no unpublished changes.',
    description:
      'Reason why the draft of a protocol cannot be discarded: it is the same as the published version.',
  },
});

const DuplicateRow = () => {
  const intl = useAppIntl();
  const { openDialog } = useDialog();
  const { push } = useGuardedRouter();
  const { client } = useProtocol();
  const tellLostNames = useLostNamesNotice();
  const [isBusy, setIsBusy] = useState(false);

  const duplicate = async () => {
    setIsBusy(true);
    const { data, error } = await client.versions
      .duplicate()
      .finally(() => setIsBusy(false));
    if (error === null) {
      await tellLostNames(data);
      await push(protocolPath(data.lineageId, 'draft', { page: 'overview' }));
      return;
    }
    await openDialog({
      type: 'acknowledge',
      intent: 'info',
      title: intl.formatMessage(messages.notDuplicated),
      description: error,
    });
  };

  return (
    <ActionRow
      icon={Copy}
      title={intl.formatMessage(messages.duplicate)}
      text={intl.formatMessage(messages.duplicateText)}
    >
      <ReasonButton
        unavailable={isBusy ? intl.formatMessage(messages.duplicating) : null}
        onClick={() => void duplicate()}
      >
        {intl.formatMessage(messages.duplicateButton)}
      </ReasonButton>
    </ActionRow>
  );
};

const DiscardRow = ({ hasChanges }: Readonly<{ hasChanges: boolean }>) => {
  const intl = useAppIntl();
  const discard = useDiscardDraft();
  const {
    summary: { live },
    lease,
    readOnlyReason,
  } = useProtocol();
  const nothing = !hasChanges
    ? intl.formatMessage(messages.nothingToDiscard)
    : null;

  return (
    <ActionRow
      icon={Trash2}
      title={intl.formatMessage(messages.discard)}
      text={
        nothing ??
        (live === null
          ? intl.formatMessage(messages.discardTextFirst)
          : intl.formatMessage(messages.discardText, {
              live: live.versionNumber,
            }))
      }
    >
      <ReasonButton
        // While nobody edits, this person begins to when they confirm.
        unavailable={
          (lease.status === 'free' ? null : readOnlyReason) ?? nothing
        }
        onClick={() => void discard()}
      >
        {intl.formatMessage(messages.discardButton)}
      </ReasonButton>
    </ActionRow>
  );
};

/** The draft and all versions of a protocol, with its links and files. */
export default function OverviewPage(
  links: Readonly<{
    participants: readonly LinkParticipant[];
    allowsAnonymous: boolean;
  }>,
) {
  const intl = useAppIntl();
  const router = useRouter();
  const { push } = useGuardedRouter();
  const [, setDialog] = useProtocolDialog();
  const {
    client,
    source,
    protocol,
    lease,
    summary: { lineageId, live, draft, versions, interviews },
  } = useProtocol();

  // The draft was read when the protocol was opened.
  useEffect(() => {
    let isOpen = true;
    const update = async () => {
      await client.saves.settled();
      if (isOpen) router.refresh();
    };
    void update();
    return () => {
      isOpen = false;
    };
  }, [client, router]);

  const isUnchanged =
    draft?.changedSincePublish === 0 && draft.basedOnVersion !== null;
  // The browser's Back button can lead here, for example after a publication.
  const isLeftover =
    source === 'draft' && lease.status === 'free' && isUnchanged;
  const liveSource = live && (`v${live.versionNumber}` as const);
  useEffect(() => {
    if (!isLeftover || liveSource === null) return;
    router.replace(protocolPath(lineageId, liveSource, { page: 'overview' }));
  }, [isLeftover, lineageId, liveSource, router]);

  const [newest, previous] = versions;
  const comparison =
    draft !== null && live !== null
      ? comparePath(lineageId, 'draft', `v${live.versionNumber}`)
      : newest &&
        previous &&
        comparePath(
          lineageId,
          `v${newest.versionNumber}`,
          `v${previous.versionNumber}`,
        );

  return (
    <ProtocolMain>
      <PageHeader
        className="mb-8"
        headerText={intl.formatMessage(messages.title)}
        subHeaderText={
          live === null
            ? intl.formatMessage(messages.notLive)
            : intl.formatMessage(messages.live, { version: live.versionNumber })
        }
      />
      <Group
        title={intl.formatMessage(messages.versions)}
        lead={intl.formatMessage(messages.interviews, {
          count: interviews.total,
          inProgress: interviews.inProgress,
        })}
        action={
          <div className="flex flex-wrap items-center gap-4">
            {protocol?.experiments?.protocolReview !== undefined && (
              <Link
                href={reviewPath(lineageId, source)}
                className="[--link-underline-rest:100%_1px]"
              >
                {intl.formatMessage(messages.review)}
              </Link>
            )}
            {comparison && (
              <Button
                icon={<GitCompare />}
                onClick={() => void push(comparison)}
              >
                {intl.formatMessage(messages.compare)}
              </Button>
            )}
          </div>
        }
      >
        <ol className="divide-outline divide-y">
          {draft !== null && (
            <DraftRow
              draft={draft}
              onReview={() =>
                void (source === 'draft'
                  ? setDialog('publish')
                  : push(publishPath(lineageId)))
              }
            />
          )}
          {versions.map((version) => (
            <VersionRow key={version.rowId} version={version} />
          ))}
        </ol>
      </Group>
      <ParticipantLinks {...links} />
      <Group title={intl.formatMessage(messages.files)}>
        <ul className="divide-outline divide-y">
          <DuplicateRow />
          {draft !== null && source === 'draft' && (
            <DiscardRow hasChanges={!isUnchanged} />
          )}
        </ul>
      </Group>
    </ProtocolMain>
  );
}
