import { createHash } from 'node:crypto';

import { Effect } from 'effect';

import { prisma } from '~/lib/db';
import { type Asset } from '~/lib/db/generated/client';
import { getStorageLayer } from '~/lib/storage/layers/StorageLayer';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';
import { hasFile } from '~/lib/storage/storedFile';

/**
 * Fills in the content hash and the size of each file that has no hash yet. An
 * API key has no file, and a file that cannot be read keeps `sha256: null`. The
 * files are read one at a time, because each is wholly in memory meanwhile.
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
          size: contents.byteLength,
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

  const found = new Map<string, { sha256: string; size: number }>();
  for (const result of computed) {
    if (!result) continue;
    const { key, ...data } = result;
    found.set(key, data);
    await prisma.asset.updateMany({ where: { key, sha256: null }, data });
  }
  return assets.map((asset) => ({ ...asset, ...found.get(asset.key) }));
}
