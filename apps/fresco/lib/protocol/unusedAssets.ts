import type { TransactionClient } from '~/lib/db';
import { hasFile } from '~/lib/storage/storedFile';
import { releaseFiles } from '~/lib/storage/unreferencedFiles';

/** Makes other transactions that use or delete these assets wait for this one. */
export const lockAssets = (tx: TransactionClient, keys: readonly string[]) =>
  tx.$queryRaw`
    SELECT key FROM "Asset"
    WHERE key = ANY(${[...keys]}::text[])
    ORDER BY key
    FOR UPDATE`;

/**
 * Deletes the assets that no version and no draft uses, and releases their
 * files. `among` limits it to the assets with these keys.
 */
export async function deleteUnusedAssets(
  tx: TransactionClient,
  among?: readonly string[],
): Promise<void> {
  const unused = { protocols: { none: {} }, drafts: { none: {} } };
  const candidates = await tx.asset.findMany({
    where: { ...unused, key: among && { in: [...among] } },
    select: { key: true },
  });
  if (candidates.length === 0) return;
  // Waits for an import that is taking one of them into use, which the second
  // query then sees.
  await lockAssets(
    tx,
    candidates.map(({ key }) => key),
  );
  const assets = await tx.asset.findMany({
    where: { ...unused, key: { in: candidates.map(({ key }) => key) } },
    select: { key: true, type: true },
  });
  await tx.asset.deleteMany({
    where: { key: { in: assets.map(({ key }) => key) } },
  });
  await releaseFiles(
    tx,
    assets.filter(hasFile).map(({ key }) => key),
  );
}
