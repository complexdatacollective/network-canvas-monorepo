import {
  CopyObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NoSuchKey,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Layer } from 'effect';

import { tryStorage } from '~/lib/storage/errors';
import { getS3Public, getS3Server } from '~/lib/storage/layers/S3Client';
import { deleteFromS3, generateS3Key } from '~/lib/storage/s3';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

export const S3AssetStorage = Layer.succeed(AssetStorage, {
  generatePresignedUploadUrls: (files) =>
    tryStorage(async () => {
      const { client, bucket } = await getS3Public();
      return Promise.all(
        files.map(async ({ name, size }) => {
          const fileKey = generateS3Key(name);
          const command = new PutObjectCommand({
            Bucket: bucket,
            Key: fileKey,
            ContentLength: size,
          });
          const uploadUrl = await getSignedUrl(client, command, {
            expiresIn: 3600,
          });
          return { uploadUrl, fileKey };
        }),
      );
    }),

  writeAsset: ({ name, contents }) =>
    tryStorage(async (abortSignal) => {
      const { client, bucket } = await getS3Server();
      const key = generateS3Key(name);
      await client.send(
        new PutObjectCommand({ Bucket: bucket, Key: key, Body: contents }),
        { abortSignal },
      );
      return key;
    }),

  readAsset: (key) =>
    tryStorage(
      async (abortSignal) => {
        const { client, bucket } = await getS3Server();
        const { Body } = await client.send(
          new GetObjectCommand({ Bucket: bucket, Key: key }),
          { abortSignal },
        );
        if (!Body) throw new Error('The answer from storage has no content');
        return Body.transformToByteArray();
      },
      (error) => error instanceof NoSuchKey,
    ),

  confirmAsset: (key) =>
    tryStorage(async (abortSignal) => {
      const { client, bucket } = await getS3Server();
      await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }), {
        abortSignal,
      });
    }),

  copyAsset: (from, to) =>
    tryStorage(async (abortSignal) => {
      const { client, bucket } = await getS3Server();
      await client.send(
        new CopyObjectCommand({
          Bucket: bucket,
          CopySource: `${bucket}/${encodeURIComponent(from)}`,
          Key: to,
        }),
        { abortSignal },
      );
    }),

  deleteAssets: (keys) =>
    tryStorage(async () => {
      if (keys.length === 0) return;
      const { client, bucket } = await getS3Server();
      await deleteFromS3(client, bucket, keys);
    }),
});
