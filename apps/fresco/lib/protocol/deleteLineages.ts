import type { TransactionClient } from '~/lib/db';
import {
  displayNameOf,
  groupByLineage,
  lineageIdOf,
  lineagesWhere,
} from '~/lib/protocol/lineage';
import { deleteUnusedAssets } from '~/lib/protocol/unusedAssets';
import { releaseFiles } from '~/lib/storage/unreferencedFiles';

/**
 * Deletes protocols with their versions, interviews and drafts, and releases
 * the files that nothing uses any more. Returns the name of each protocol. Call
 * it with the lineages locked. The id of a later version deletes nothing,
 * because one version is never deleted without the others.
 */
export async function deleteLineages(
  tx: TransactionClient,
  lineageIds: string[],
): Promise<string[]> {
  const versions = await tx.protocol.findMany({
    where: lineagesWhere(lineageIds),
    select: {
      id: true,
      lineageId: true,
      versionNumber: true,
      liveSince: true,
      importedAt: true,
      name: true,
      ownName: true,
      originalFileKey: true,
    },
  });
  const published = new Set(versions.map(lineageIdOf));
  const drafts = await tx.protocolDraft.findMany({
    where: { lineageId: { in: lineageIds } },
    select: { lineageId: true, name: true },
  });
  await tx.protocolDraft.deleteMany({
    where: { lineageId: { in: lineageIds } },
  });
  await tx.protocol.deleteMany({
    where: { id: { in: versions.map(({ id }) => id) } },
  });

  await deleteUnusedAssets(tx);
  await releaseFiles(
    tx,
    versions.flatMap(({ originalFileKey }) => originalFileKey ?? []),
  );

  return [
    ...groupByLineage(versions).map(({ live }) => displayNameOf(live)),
    ...drafts
      .filter(({ lineageId }) => !published.has(lineageId))
      .map(({ name }) => name ?? ''),
  ];
}
