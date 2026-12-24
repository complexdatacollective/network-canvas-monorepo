import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';

import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Effect, Layer } from 'effect';

import { AssetStorageError } from '~/lib/storage/errors';
import {
  getS3Bucket,
  getS3PublicClient,
  getS3ServerClient,
} from '~/lib/storage/layers/S3Client';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

function generateS3Key(fileName: string): string {
  // The key is embedded in /api/assets/{key} URLs, so strip any
  // URL-significant characters (#, ?, etc.) the user's filename may carry.
  const ext = extname(fileName)
    .toLowerCase()
    .replace(/[^.a-z0-9]/g, '');
  return `${randomUUID()}${ext}`;
}

// The most that one DeleteObjects request accepts.
const MAX_KEYS_PER_DELETE = 1000;

async function deleteBatch(client: S3Client, bucket: string, keys: string[]) {
  const { Errors = [] } = await client.send(
    new DeleteObjectsCommand({
      Bucket: bucket,
      Delete: { Objects: keys.map((key) => ({ Key: key })) },
    }),
  );
  // S3 answers 200 even when it deleted nothing. Some stores also report a file
  // that is not there, such as one whose upload URL was never used.
  const failures = Errors.filter(({ Code }) => Code !== 'NoSuchKey');
  if (failures.length > 0) {
    throw new Error(
      `${failures.length} files were not deleted: ${failures[0]?.Code}`,
    );
  }
}

export const S3AssetStorage = Layer.succeed(AssetStorage, {
  generatePresignedUploadUrls: (files) =>
    Effect.gen(function* () {
      const [client, bucket] = yield* Effect.tryPromise({
        try: () => Promise.all([getS3PublicClient(), getS3Bucket()]),
        catch: (error) =>
          new AssetStorageError({
            cause: error,
            userMessage: 'Failed to connect to storage provider.',
          }),
      });

      const results = yield* Effect.forEach(files, (file) =>
        Effect.gen(function* () {
          const fileKey = generateS3Key(file.name);

          const command = new PutObjectCommand({
            Bucket: bucket,
            Key: fileKey,
            ContentLength: file.size,
          });

          const uploadUrl = yield* Effect.tryPromise({
            try: () => getSignedUrl(client, command, { expiresIn: 3600 }),
            catch: (error) =>
              new AssetStorageError({
                cause: error,
                userMessage: `Failed to generate upload URL for ${file.name}.`,
              }),
          });

          return {
            uploadUrl,
            fileKey,
            publicUrl: `/api/assets/${fileKey}`,
          };
        }),
      );

      return results;
    }),

  readAsset: ({ key }) =>
    Effect.tryPromise({
      try: async (abortSignal) => {
        const [client, bucket] = await Promise.all([
          getS3ServerClient(),
          getS3Bucket(),
        ]);
        const { Body } = await client.send(
          new GetObjectCommand({ Bucket: bucket, Key: key }),
          { abortSignal },
        );
        if (!Body) throw new Error('The answer from storage has no content');
        return Body.transformToByteArray();
      },
      catch: (error) =>
        new AssetStorageError({
          cause: error,
          userMessage: 'Failed to read a file from storage.',
        }),
    }),

  deleteAssets: (keys) =>
    Effect.gen(function* () {
      if (keys.length === 0) return;

      const [client, bucket] = yield* Effect.tryPromise({
        try: () => Promise.all([getS3ServerClient(), getS3Bucket()]),
        catch: (error) =>
          new AssetStorageError({
            cause: error,
            userMessage: 'Failed to connect to storage provider.',
          }),
      });

      yield* Effect.tryPromise({
        try: async () => {
          for (let i = 0; i < keys.length; i += MAX_KEYS_PER_DELETE) {
            await deleteBatch(
              client,
              bucket,
              keys.slice(i, i + MAX_KEYS_PER_DELETE),
            );
          }
        },
        catch: (error) =>
          new AssetStorageError({
            cause: error,
            userMessage: 'Failed to delete assets from storage.',
          }),
      });
    }),
});
