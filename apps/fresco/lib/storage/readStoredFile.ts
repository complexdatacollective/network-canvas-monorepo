import { Effect } from 'effect';

import { runWithStorage } from '~/lib/storage/runWithStorage';

/** The contents of a file in the current storage. Throws without them. */
export const readStoredFile = (key: string) =>
  runWithStorage((storage) =>
    Effect.map(storage.readAsset(key), (bytes) => new Uint8Array(bytes)),
  );

/** The contents of a file, or `null` when storage cannot give them. */
export const findStoredFile = (key: string) =>
  runWithStorage((storage) =>
    storage.readAsset(key).pipe(
      Effect.map((bytes) => new Uint8Array(bytes)),
      Effect.catchTag('AssetStorageError', () => Effect.succeed(null)),
    ),
  );
