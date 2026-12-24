'use server';

import { addEvent } from '~/lib/activityFeed';
import { requireApiAuth } from '~/lib/auth/guards';
import { safeUpdateTag } from '~/lib/cache';
import { makeLive } from '~/lib/protocol/insertVersion';
import {
  displayNameOf,
  lineageIdOf,
  versionNumberOf,
} from '~/lib/protocol/lineage';
import { fillInRoot, withLineageLock } from '~/lib/protocol/lineageLock';
import { resolveLiveVersion } from '~/lib/protocol/liveVersion';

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
    await fillInRoot(tx, lineageId);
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
    safeUpdateTag('getProtocols');
    safeUpdateTag('getInterviews');
    safeUpdateTag('summaryStatistics');
    safeUpdateTag('activityFeed');
  }
  return { status: 'live', versionNumber };
}
