import { Context, type Effect } from 'effect';

import type { AssetStorageError } from '~/lib/storage/errors';

export type PresignedUploadUrl = {
  uploadUrl: string;
  fileKey: string;
};

export class AssetStorage extends Context.Service<
  AssetStorage,
  {
    readonly generatePresignedUploadUrls: (
      files: { name: string; size: number }[],
    ) => Effect.Effect<PresignedUploadUrl[], AssetStorageError>;
    readonly readAsset: (
      key: string,
    ) => Effect.Effect<Uint8Array, AssetStorageError>;
    /** Fails when the file cannot be read, without reading its contents. */
    readonly confirmAsset: (
      key: string,
    ) => Effect.Effect<void, AssetStorageError>;
    readonly deleteAssets: (
      keys: string[],
    ) => Effect.Effect<void, AssetStorageError>;
  }
>()('AssetStorage') {}
