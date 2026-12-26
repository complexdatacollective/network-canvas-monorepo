'use server';

import { getServerIntl } from '~/i18n/server';
import { addEvent } from '~/lib/activityFeed';
import { requireApiAuth } from '~/lib/auth/guards';
import { safeUpdateTag } from '~/lib/cache';
import { editFromVersion } from '~/lib/protocol-draft/editFromVersion';
import { discardDraft } from '~/lib/protocol-draft/openDraft';
import type { LostNames } from '~/lib/protocol-draft/types';
import {
  recordCreation,
  savedCopyMessages,
} from '~/lib/protocol/recordCreation';
import { sweepAfterResponse } from '~/lib/storage/unreferencedFiles';
import { getProtocolSummary } from '~/queries/protocolSummary';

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
  | ({ status: 'open' } & LostNames)
  | { status: 'hasChanges' | 'unavailable' }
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
      ? (name) => intl.formatMessage(savedCopyMessages.name, { name })
      : null,
  });
  if (outcome.status === 'open') {
    const { savedCopy, ...opened } = outcome;
    if (savedCopy !== null) recordCreation(username, savedCopy);
    return opened;
  }
  if (outcome.status !== 'held') return outcome;
  const { holder } = outcome.lease;
  return holder === null
    ? { status: 'unavailable' }
    : { status: 'held', username: holder.username, isYou: holder.isYou };
}
