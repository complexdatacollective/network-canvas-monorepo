import {
  CopyObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Effect, Layer } from 'effect';

import { AssetStorageError } from '~/lib/storage/errors';
import {
  getS3Bucket,
  getS3PublicClient,
  getS3ServerClient,
} from '~/lib/storage/layers/S3Client';
import { deleteFromS3, generateS3Key } from '~/lib/storage/s3';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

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
          };
        }),
      );

      return results;
    }),

  writeAsset: ({ name, contents }) =>
    Effect.tryPromise({
      try: async (abortSignal) => {
        const [client, bucket] = await Promise.all([
          getS3ServerClient(),
          getS3Bucket(),
        ]);
        const key = generateS3Key(name);
        await client.send(
          new PutObjectCommand({ Bucket: bucket, Key: key, Body: contents }),
          { abortSignal },
        );
        return key;
      },
      catch: (error) =>
        new AssetStorageError({
          cause: error,
          userMessage: 'Failed to store a file.',
        }),
    }),

  readAsset: (key) =>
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

  confirmAsset: (key) =>
    Effect.tryPromise({
      try: async (abortSignal) => {
        const [client, bucket] = await Promise.all([
          getS3ServerClient(),
          getS3Bucket(),
        ]);
        await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }), {
          abortSignal,
        });
      },
      catch: (error) =>
        new AssetStorageError({
          cause: error,
          userMessage: 'Failed to find a file in storage.',
        }),
    }),

  copyAsset: (from, to) =>
    Effect.tryPromise({
      try: async (abortSignal) => {
        const [client, bucket] = await Promise.all([
          getS3ServerClient(),
          getS3Bucket(),
        ]);
        await client.send(
          new CopyObjectCommand({
            Bucket: bucket,
            CopySource: `${bucket}/${encodeURIComponent(from)}`,
            Key: to,
          }),
          { abortSignal },
        );
      },
      catch: (error) =>
        new AssetStorageError({
          cause: error,
          userMessage: 'Failed to copy a file in storage.',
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
        try: () => deleteFromS3(client, bucket, keys),
        catch: (error) =>
          new AssetStorageError({
            cause: error,
            userMessage: 'Failed to delete assets from storage.',
          }),
      });
    }),
});
