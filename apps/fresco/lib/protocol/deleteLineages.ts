import type { TransactionClient } from '~/lib/db';
import {
  displayNameOf,
  groupByLineage,
  lineageIdOf,
} from '~/lib/protocol/lineage';
import { hasFile } from '~/lib/storage/storedFile';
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
    where: {
      OR: [
        { lineageId: { in: lineageIds } },
        { lineageId: null, id: { in: lineageIds } },
      ],
    },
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

  const unused = { protocols: { none: {} }, drafts: { none: {} } };
  const candidates = await tx.asset.findMany({
    where: unused,
    select: { key: true },
  });
  // Waits for an import that is taking one of them into use, which the second
  // query then sees.
  await tx.$queryRaw`
    SELECT key FROM "Asset"
    WHERE key = ANY(${candidates.map(({ key }) => key)}::text[])
    ORDER BY key
    FOR UPDATE`;
  const assets = await tx.asset.findMany({
    where: { ...unused, key: { in: candidates.map(({ key }) => key) } },
    select: { key: true, type: true },
  });
  await tx.asset.deleteMany({
    where: { key: { in: assets.map(({ key }) => key) } },
  });

  await releaseFiles(tx, [
    ...assets.filter(hasFile).map(({ key }) => key),
    ...versions.flatMap(({ originalFileKey }) => originalFileKey ?? []),
  ]);

  return [
    ...groupByLineage(versions).map(({ live }) => displayNameOf(live)),
    ...drafts
      .filter(({ lineageId }) => !published.has(lineageId))
      .map(({ name }) => name ?? ''),
  ];
}
