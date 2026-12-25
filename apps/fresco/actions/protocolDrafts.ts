'use server';

import { defineMessages } from '@codaco/app-i18n/messages';
import { getServerIntl } from '~/i18n/server';
import { addEvent } from '~/lib/activityFeed';
import { requireApiAuth } from '~/lib/auth/guards';
import { safeUpdateTag } from '~/lib/cache';
import { copyLiveVersion } from '~/lib/protocol-draft/copyLiveVersion';
import { editFromVersion } from '~/lib/protocol-draft/editFromVersion';
import { copyDraft, discardDraft } from '~/lib/protocol-draft/openDraft';
import { sweepAfterResponse } from '~/lib/storage/unreferencedFiles';
import { getProtocolSummary } from '~/queries/protocolSummary';

const messages = defineMessages({
  copyName: {
    id: 'fresco.actions.protocolDrafts.copyName',
    defaultMessage: '{name} (copy)',
    description:
      'Name that is given to a protocol that is a duplicate of another protocol. name is the name of the other protocol.',
  },
  savedCopyName: {
    id: 'fresco.actions.protocolDrafts.savedCopyName',
    defaultMessage: '{name} (saved copy)',
    description:
      'Name that is given to a copy of a protocol. The copy keeps the unpublished changes that somebody made to the protocol before the draft was replaced by an earlier version. name is the name of the protocol.',
  },
});

const recordCreation = (username: string, protocol: string) => {
  void addEvent(
    'Protocol Created',
    `User ${username} created protocol "${protocol}"`,
    { kind: 'protocolCreated', values: { username, protocol } },
  );
  safeUpdateTag('activityFeed');
};

/**
 * Removes the unpublished changes of a draft, for the person who has the
 * lease. A protocol without a version is deleted with its draft.
 */
export async function discardProtocolDraft({
  lineageId,
  tabId,
  fence,
  requestId,
}: {
  lineageId: string;
  tabId: string;
  fence: bigint;
  requestId: string;
}): Promise<{
  status: 'discarded' | 'deleted' | 'leaseLost' | 'noDraft' | 'requestIdTaken';
}> {
  const { user } = await requireApiAuth();
  const { userId, username } = user;
  const summary = await getProtocolSummary(lineageId);

  const outcome = await discardDraft({
    lineageId,
    editor: { userId, username, tabId, fence },
    requestId,
  });
  switch (outcome.status) {
    case 'discarded': {
      const protocol = summary?.name ?? '';
      void addEvent(
        'Protocol Draft Discarded',
        `User ${username} discarded the draft of protocol "${protocol}"`,
        {
          kind: 'protocolDraftDiscarded',
          values: { username, protocol },
        },
      );
      safeUpdateTag('activityFeed');
      sweepAfterResponse();
      return { status: 'discarded' };
    }
    case 'deleted': {
      const { name: protocol } = outcome;
      void addEvent(
        'Protocol Uninstalled',
        `User ${username} uninstalled protocol "${protocol}"`,
        { kind: 'protocolUninstalled', values: { username, protocol } },
      );
      safeUpdateTag('activityFeed');
      safeUpdateTag('getProtocols');
      safeUpdateTag('summaryStatistics');
      sweepAfterResponse();
      return { status: 'deleted' };
    }
    case 'repeated':
      return { status: 'discarded' };
    case 'leaseLost':
    case 'noDraft':
    case 'requestIdTaken':
    default:
      return { status: outcome.status };
  }
}

/** Copies the draft of a protocol, or its live version, to a new protocol. */
export async function duplicateAsNewProtocol(
  lineageId: string,
): Promise<
  | { status: 'created'; lineageId: string; name: string }
  | { status: 'needsUpgrade' | 'notFound' }
> {
  const { user } = await requireApiAuth();
  const summary = await getProtocolSummary(lineageId);
  if (!summary) return { status: 'notFound' };
  const intl = await getServerIntl();
  const name = intl.formatMessage(messages.copyName, { name: summary.name });

  const fromDraft = await copyDraft({ lineageId, name });
  const copy =
    fromDraft.status === 'copied'
      ? fromDraft
      : await copyLiveVersion({ lineageId, name });
  if (copy.status !== 'copied') return { status: copy.status };
  recordCreation(user.username, name);
  return { status: 'created', lineageId: copy.lineageId, name };
}

/**
 * Starts the draft again from a version, for the person who asks. Without
 * `replaceChanges`, a draft with unpublished changes is left as it is.
 */
export async function editProtocolFromVersion({
  lineageId,
  versionId,
  tabId,
  requestId,
  replaceChanges,
}: {
  lineageId: string;
  versionId: string;
  tabId: string;
  requestId: string;
  replaceChanges: boolean;
}): Promise<
  | { status: 'open' | 'hasChanges' | 'unavailable' }
  | { status: 'held'; username: string; isYou: boolean }
> {
  const { user } = await requireApiAuth();
  const { userId, username } = user;
  const intl = await getServerIntl();

  const outcome = await editFromVersion({
    lineageId,
    versionId,
    person: { userId, username, tabId },
    requestId,
    savedCopyName: replaceChanges
      ? (name) => intl.formatMessage(messages.savedCopyName, { name })
      : null,
  });
  if (outcome.status === 'open' && outcome.savedCopy !== null) {
    recordCreation(username, outcome.savedCopy);
  }
  if (outcome.status !== 'held') return { status: outcome.status };
  const { holder } = outcome.lease;
  return holder === null
    ? { status: 'unavailable' }
    : { status: 'held', username: holder.username, isYou: holder.isYou };
}
