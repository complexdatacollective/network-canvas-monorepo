'use server';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { addEvents } from '~/lib/activityFeed';
import { requireApiAuth } from '~/lib/auth/guards';
import { safeUpdateTag } from '~/lib/cache';
import { prisma } from '~/lib/db';
import { deleteLineages } from '~/lib/protocol/deleteLineages';
import {
  type DeletionSummary,
  type ExpectedDeletion,
  isAsExpected,
  readDeletionSummary,
} from '~/lib/protocol/deletionSummary';
import { lockLineages } from '~/lib/protocol/lineageLock';
import {
  expireUploads,
  sweepAfterResponse,
  sweepUnreferencedFiles,
} from '~/lib/storage/unreferencedFiles';

const messages = defineMessages({
  copyFailedToDeleteProtocols: {
    id: 'fresco.actions.protocols.copyFailedToDeleteProtocols',
    defaultMessage: 'Failed to delete protocols',
    description:
      'Error message returned by the server action that deletes protocols from the Protocols page, when deleting the selected protocols failed.',
  },
  copyFailedToCleanUpUploadedFiles: {
    id: 'fresco.actions.protocols.copyFailedToCleanUpUploadedFiles',
    defaultMessage: 'Failed to clean up uploaded files',
    description:
      'Error message returned when removing the files already uploaded to storage failed, after a protocol import was abandoned. The import has already failed; this concerns the leftover files.',
  },
});

/** What `deleteProtocols` would delete, for the dialog that asks about it. */
export async function getDeletionSummary(
  lineageIds: string[],
): Promise<DeletionSummary[]> {
  const { user } = await requireApiAuth();
  return readDeletionSummary(lineageIds, user.userId);
}

/**
 * Deletes every version and the draft of the protocols, and the resources that
 * no other version and no other draft uses. Their files are released in the
 * same transaction and deleted by a sweep, so a file that storage cannot delete
 * now is tried again later.
 *
 * `expected` is what the person was shown. When an interview has started or a
 * draft has changed since, nothing is deleted.
 */
export async function deleteProtocols({
  lineageIds,
  expected,
}: {
  lineageIds: string[];
  expected: readonly ExpectedDeletion[];
}): Promise<
  | { status: 'deleted' }
  | { status: 'changed' }
  | { status: 'failed'; error: string }
> {
  const { user } = await requireApiAuth();

  try {
    const names = await prisma.$transaction(
      async (tx) => {
        await lockLineages(tx, lineageIds);
        return (await isAsExpected(tx, lineageIds, user.userId, expected))
          ? deleteLineages(tx, lineageIds)
          : null;
      },
      { maxWait: 10_000, timeout: 20_000 },
    );
    if (names === null) return { status: 'changed' };

    sweepAfterResponse();

    // One entry per protocol, matching how installation is recorded. This goes
    // through addEvents rather than writing the rows directly so the deletion
    // reaches analytics as well as the feed — an uninstalled protocol is what
    // invalidates any recruitment URL already given to participants.
    await addEvents(
      names.map((protocol) => ({
        type: 'Protocol Uninstalled',
        message: `User ${user.username} uninstalled protocol "${protocol}"`,
        localization: {
          kind: 'protocolUninstalled',
          values: { username: user.username, protocol },
        },
      })),
    );

    safeUpdateTag('summaryStatistics');
    safeUpdateTag('getProtocols');
    safeUpdateTag('getInterviews');
    safeUpdateTag('getParticipants');

    return { status: 'deleted' };
  } catch (error) {
    // eslint-disable-next-line no-console
    console.log('delete protocols error: ', error);
    return {
      status: 'failed',
      error: createMessageError(messages.copyFailedToDeleteProtocols),
    };
  }
}

/**
 * Best-effort cleanup of storage blobs that were uploaded during a protocol
 * import that ultimately failed. A blob that a stored protocol uses, or that
 * Fresco has no record of uploading, is left alone. Never throws: cleanup
 * failures must not mask the import error, and the blobs that remain are deleted
 * by a later sweep.
 */
export async function cleanupUploadedFiles(keys: string[]) {
  await requireApiAuth();

  try {
    await expireUploads(keys);
    await sweepUnreferencedFiles();
    return { error: null };
  } catch (error) {
    // eslint-disable-next-line no-console
    console.log('Error cleaning up uploaded files after failed import:', error);
    return {
      error: createMessageError(messages.copyFailedToCleanUpUploadedFiles),
    };
  }
}
