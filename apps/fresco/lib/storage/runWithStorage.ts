import { Effect } from 'effect';

import { getStorageLayer } from '~/lib/storage/layers/StorageLayer';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

/** Uses the storage that Fresco is set up with. */
export async function runWithStorage<A, E>(
  operation: (storage: AssetStorage['Service']) => Effect.Effect<A, E>,
): Promise<A> {
  const storageLayer = await getStorageLayer();
  return Effect.flatMap(AssetStorage, operation).pipe(
    Effect.provide(storageLayer),
    Effect.runPromise,
  );
}
