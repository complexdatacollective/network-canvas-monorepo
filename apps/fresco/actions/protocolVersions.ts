'use server';

import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';
import { addEvent } from '~/lib/activityFeed';
import { requireApiAuth } from '~/lib/auth/guards';
import { safeUpdateTag } from '~/lib/cache';
import {
  publishDraft,
  type PublishReview,
  reviewDraft,
} from '~/lib/protocol-draft/publish';
import { makeLive } from '~/lib/protocol/insertVersion';
import {
  displayNameOf,
  lineageIdOf,
  versionNumberOf,
} from '~/lib/protocol/lineage';
import { withLineageLock } from '~/lib/protocol/lineageLock';
import { resolveLiveVersion } from '~/lib/protocol/liveVersion';
import { sweepAfterResponse } from '~/lib/storage/unreferencedFiles';

function updateCachedVersions() {
  safeUpdateTag('getProtocols');
  safeUpdateTag('getInterviews');
  safeUpdateTag('summaryStatistics');
  safeUpdateTag('activityFeed');
}

/** What a publication would do. `null` when the protocol has no draft. */
export async function reviewPublication(
  lineageId: string,
): Promise<PublishReview | null> {
  await requireApiAuth();
  return reviewDraft(lineageId);
}

/** Publishes the draft that was reviewed, for the person who has the lease. */
export async function publishProtocol({
  lineageId,
  tabId,
  fence,
  requestId,
  reviewedSequence,
  note,
}: {
  lineageId: string;
  tabId: string;
  fence: bigint;
  requestId: string;
  reviewedSequence: bigint;
  note?: string;
}): ReturnType<typeof publishDraft> {
  const { user } = await requireApiAuth();
  const { userId, username } = user;

  const outcome = await publishDraft({
    lineageId,
    editor: { userId, username, tabId, fence },
    requestId,
    reviewedSequence,
    note,
  });
  if (outcome.status !== 'published') return outcome;

  const { name: protocol, versionNumber } = outcome;
  void addEvent(
    'Protocol Published',
    `User ${username} published version ${versionNumber} of protocol "${protocol}"`,
    {
      kind: 'protocolPublished',
      values: { username, protocol, version: versionNumber },
    },
    { schemaVersion: CURRENT_SCHEMA_VERSION, versionNumber },
  );
  sweepAfterResponse();
  updateCachedVersions();
  return outcome;
}

/**
 * Uses a version of a protocol for new interviews. The interviews that exist
 * stay on their version, and the draft does not change.
 */
export async function makeVersionLive({
  lineageId,
  versionId,
}: {
  lineageId: string;
  versionId: string;
}): Promise<
  { status: 'live'; versionNumber: number } | { status: 'notFound' }
> {
  const { user } = await requireApiAuth();

  const outcome = await withLineageLock(lineageId, async (tx) => {
    const version = await tx.protocol.findUnique({
      where: { id: versionId },
      select: {
        id: true,
        lineageId: true,
        versionNumber: true,
        name: true,
        ownName: true,
        schemaVersion: true,
      },
    });
    if (!version || lineageIdOf(version) !== lineageId) return null;
    const live = await resolveLiveVersion(lineageId, tx);
    if (live?.id === versionId) return { version, changed: false };
    await makeLive(tx, lineageId, versionId);
    return { version, changed: true };
  });
  if (!outcome) return { status: 'notFound' };

  const { version, changed } = outcome;
  const versionNumber = versionNumberOf(version);
  if (changed) {
    const { username } = user;
    const protocol = displayNameOf(version);
    void addEvent(
      'Protocol Version Made Live',
      `User ${username} made version ${versionNumber} of protocol "${protocol}" the live version`,
      {
        kind: 'protocolVersionMadeLive',
        values: { username, protocol, version: versionNumber },
      },
      { schemaVersion: version.schemaVersion, versionNumber },
    );
    updateCachedVersions();
  }
  return { status: 'live', versionNumber };
}
