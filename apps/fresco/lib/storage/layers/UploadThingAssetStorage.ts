import { Effect, Layer } from 'effect';

import { deleteFromUploadThing } from '~/lib/storage/deleteStoredFiles';
import { AssetStorageError } from '~/lib/storage/errors';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';
import { getUTApi } from '~/lib/uploadthing/server-helpers';

async function openFile(key: string, signal: AbortSignal) {
  const utapi = await getUTApi();
  const { ufsUrl } = await utapi.generateSignedURL(key);
  const response = await fetch(ufsUrl, { signal });
  if (!response.ok) {
    throw new Error(`UploadThing answered ${response.status}`);
  }
  return response;
}

export const UploadThingAssetStorage = Layer.succeed(AssetStorage, {
  // UploadThing's ingest protocol is not a plain presigned-PUT; clients must
  // use the UploadThing SDK's uploader directly (which hits /api/uploadthing).
  // Callers should check the storage provider and route around this method.
  generatePresignedUploadUrls: () =>
    Effect.fail(
      new AssetStorageError({
        cause: new Error(
          'generatePresignedUploadUrls is not supported for UploadThing — use the UploadThing SDK client uploader instead.',
        ),
        userMessage: 'Upload flow misconfigured for UploadThing.',
      }),
    ),

  writeAsset: ({ name, contents }) =>
    Effect.tryPromise({
      try: async () => {
        const utapi = await getUTApi();
        const { data, error } = await utapi.uploadFiles(
          new File([contents], name),
        );
        if (!data) throw new Error(`UploadThing answered ${error.code}`);
        return data.key;
      },
      catch: (error) =>
        new AssetStorageError({
          cause: error,
          userMessage: 'Failed to store a file.',
        }),
    }),

  readAsset: (key) =>
    Effect.tryPromise({
      try: async (signal) => {
        const response = await openFile(key, signal);
        return new Uint8Array(await response.arrayBuffer());
      },
      catch: (error) =>
        new AssetStorageError({
          cause: error,
          userMessage: 'Failed to read a file from storage.',
        }),
    }),

  confirmAsset: (key) =>
    Effect.tryPromise({
      try: async (signal) => {
        const { body } = await openFile(key, signal);
        await body?.cancel();
      },
      catch: (error) =>
        new AssetStorageError({
          cause: error,
          userMessage: 'Failed to find a file in storage.',
        }),
    }),

  copyAsset: () =>
    Effect.fail(
      new AssetStorageError({
        cause: new Error('UploadThing cannot copy a file'),
        userMessage: 'Failed to copy a file in storage.',
      }),
    ),

  deleteAssets: (keys) =>
    Effect.gen(function* () {
      if (keys.length === 0) return undefined;

      const utapi = yield* Effect.tryPromise({
        try: () => getUTApi(),
        catch: (error) =>
          new AssetStorageError({
            cause: error,
            userMessage: 'Failed to connect to storage provider.',
          }),
      });

      yield* Effect.tryPromise({
        try: () => deleteFromUploadThing(utapi, keys),
        catch: (error) =>
          new AssetStorageError({
            cause: error,
            userMessage: 'Failed to delete assets from storage.',
          }),
      });

      return undefined;
    }),
});
