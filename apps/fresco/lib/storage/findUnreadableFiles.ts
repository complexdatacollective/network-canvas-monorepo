import { Effect } from 'effect';

import { getStorageLayer } from '~/lib/storage/layers/StorageLayer';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

/** The keys of the files that storage does not have, or cannot give. */
export async function findUnreadableFiles(
  keys: readonly string[],
): Promise<ReadonlySet<string>> {
  if (keys.length === 0) return new Set();

  const storageLayer = await getStorageLayer();
  const unreadable = await Effect.gen(function* () {
    const assetStorage = yield* AssetStorage;
    return yield* Effect.forEach(
      keys,
      (key) =>
        assetStorage.confirmAsset(key).pipe(
          Effect.as([]),
          Effect.catch((error) =>
            Effect.sync(() => {
              // eslint-disable-next-line no-console
              console.error('Could not find a resource file:', error);
              return [key];
            }),
          ),
        ),
      { concurrency: 10 },
    );
  }).pipe(Effect.provide(storageLayer), Effect.runPromise);
  return new Set(unreadable.flat());
}
