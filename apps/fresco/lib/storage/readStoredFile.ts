import { Effect } from 'effect';

import { getStorageLayer } from '~/lib/storage/layers/StorageLayer';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

const readFile = Effect.fnUntraced(function* (key: string) {
  const storageLayer = yield* Effect.promise(getStorageLayer);
  const bytes = yield* AssetStorage.use((storage) =>
    storage.readAsset(key),
  ).pipe(Effect.provide(storageLayer));
  return new Uint8Array(bytes);
});

/** The contents of a file in the current storage. Throws without them. */
export const readStoredFile = (key: string) => Effect.runPromise(readFile(key));

/** The contents of a file, or `null` when storage cannot give them. */
export const findStoredFile = (key: string) =>
  Effect.runPromise(
    readFile(key).pipe(
      Effect.catchTag('AssetStorageError', () => Effect.succeed(null)),
    ),
  );
