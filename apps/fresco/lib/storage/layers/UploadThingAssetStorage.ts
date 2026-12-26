import { Effect, Layer } from 'effect';

import { prisma } from '~/lib/db';
import { deleteFromUploadThing } from '~/lib/storage/deleteStoredFiles';
import { AssetStorageError } from '~/lib/storage/errors';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';
import { getUTApi } from '~/lib/uploadthing/server-helpers';

const UPLOADTHING_HOST = /^(?:[a-z0-9-]+\.)?(?:ufs\.sh|utfs\.io)$/;

/**
 * The address that was stored with a file. It came from a browser, so it is
 * used only where it names UploadThing.
 */
async function findStoredAddress(key: string): Promise<URL | null> {
  const [asset, staged, version] = await Promise.all([
    prisma.asset.findUnique({ where: { key }, select: { url: true } }),
    prisma.stagedResource.findFirst({ where: { key }, select: { url: true } }),
    prisma.protocol.findFirst({
      where: { originalFileKey: key },
      select: { originalFileUrl: true },
    }),
  ]);
  const stored = asset?.url ?? staged?.url ?? version?.originalFileUrl;
  if (!stored || !URL.canParse(stored)) return null;
  const address = new URL(stored);
  return address.protocol === 'https:' && UPLOADTHING_HOST.test(address.host)
    ? address
    : null;
}

class NoSuchFileError extends Error {}

/**
 * Opens a file of the current UploadThing app. A file that was uploaded with an
 * earlier token stays in the app of that token, where interviews still find it,
 * so it is opened there.
 */
async function openFile(key: string, signal: AbortSignal) {
  const utapi = await getUTApi();
  const { ufsUrl } = await utapi.generateSignedURL(key);
  const response = await fetch(ufsUrl, { signal });
  if (response.ok) return response;
  await response.body?.cancel();

  const address = await findStoredAddress(key);
  const earlier = address && (await fetch(address, { signal }));
  if (earlier?.ok) return earlier;
  await earlier?.body?.cancel();
  const answers = earlier ? [response, earlier] : [response];
  const reason = `UploadThing answered ${answers.map(({ status }) => status).join(', then ')}`;
  throw answers.every(({ status }) => status === 404)
    ? new NoSuchFileError(reason)
    : new Error(reason);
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
          isMissing: error instanceof NoSuchFileError,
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
