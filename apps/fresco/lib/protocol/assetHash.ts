import { createHash } from 'node:crypto';

import { Effect } from 'effect';

import { prisma } from '~/lib/db';
import { type Asset } from '~/lib/db/generated/client';
import { getStorageLayer } from '~/lib/storage/layers/StorageLayer';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';
import { hasFile } from '~/lib/storage/storedFile';

/**
 * Fills in the content hash of each file that has none yet. An API key has no
 * file, and a file that cannot be read keeps `sha256: null`. The files are read
 * one at a time, because each is wholly in memory while it is hashed.
 */
export async function ensureAssetHashes(assets: Asset[]): Promise<Asset[]> {
  const unhashed = assets.filter(
    (asset) => hasFile(asset) && asset.sha256 === null,
  );
  if (unhashed.length === 0) return assets;

  const storageLayer = await getStorageLayer();
  const computed = await Effect.gen(function* () {
    const assetStorage = yield* AssetStorage;
    return yield* Effect.forEach(unhashed, ({ key }) =>
      assetStorage.readAsset(key).pipe(
        Effect.map((contents) => ({
          key,
          sha256: createHash('sha256').update(contents).digest('hex'),
        })),
        Effect.catch((error) =>
          Effect.sync(() => {
            // eslint-disable-next-line no-console
            console.error('Could not read a resource file:', error);
            return null;
          }),
        ),
      ),
    );
  }).pipe(Effect.provide(storageLayer), Effect.runPromise);

  const hashes = new Map<string, string>();
  for (const result of computed) {
    if (!result) continue;
    hashes.set(result.key, result.sha256);
    await prisma.asset.updateMany({
      where: { key: result.key, sha256: null },
      data: { sha256: result.sha256 },
    });
  }
  return assets.map((asset) => ({
    ...asset,
    sha256: hashes.get(asset.key) ?? asset.sha256,
  }));
}
