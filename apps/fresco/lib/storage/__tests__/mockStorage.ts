import { Effect, Layer } from 'effect';

import { tryStorage } from '../errors';
import { AssetStorage } from '../services/AssetStorage';

type Operations = Readonly<{
  readAsset?: (key: string) => Promise<Uint8Array>;
  confirmAsset?: (key: string) => Promise<unknown>;
  copyAsset?: (from: string, to: string) => Promise<void>;
  deleteAssets?: (keys: string[]) => Promise<void>;
}>;

/**
 * What a test puts in place of `~/lib/storage/layers/StorageLayer`: storage
 * with only these operations, which fails where one of them rejects.
 */
export const mockStorage = (
  { readAsset, confirmAsset, copyAsset, deleteAssets }: Operations,
  isMissing?: (error: unknown) => boolean,
) => ({
  getStorageLayer: () =>
    Promise.resolve(
      Layer.mock(AssetStorage, {
        ...(readAsset && {
          readAsset: (key) => tryStorage(() => readAsset(key), isMissing),
        }),
        ...(confirmAsset && {
          confirmAsset: (key) =>
            Effect.asVoid(tryStorage(() => confirmAsset(key))),
        }),
        ...(copyAsset && {
          copyAsset: (from, to) => tryStorage(() => copyAsset(from, to)),
        }),
        ...(deleteAssets && {
          deleteAssets: (keys) => tryStorage(() => deleteAssets(keys)),
        }),
      }),
    ),
});
