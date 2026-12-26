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
    /** Stores a file that the server has itself, and gives its key. */
    readonly writeAsset: (file: {
      name: string;
      contents: Uint8Array<ArrayBuffer>;
    }) => Effect.Effect<string, AssetStorageError>;
    readonly readAsset: (
      key: string,
    ) => Effect.Effect<Uint8Array, AssetStorageError>;
    /** Fails when the file cannot be read, without reading its contents. */
    readonly confirmAsset: (
      key: string,
    ) => Effect.Effect<void, AssetStorageError>;
    /**
     * Copies a file of S3 to another key. UploadThing cannot copy a file, so
     * check the storage provider first.
     */
    readonly copyAsset: (
      from: string,
      to: string,
    ) => Effect.Effect<void, AssetStorageError>;
    readonly deleteAssets: (
      keys: string[],
    ) => Effect.Effect<void, AssetStorageError>;
  }
>()('AssetStorage') {}
