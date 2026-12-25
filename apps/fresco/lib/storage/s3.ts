import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';

import { DeleteObjectsCommand, S3Client } from '@aws-sdk/client-s3';

import { type S3StorageConfig } from '~/lib/storage/resolveStorageConfig';
import { assertStorageIsNotShared } from '~/lib/storage/sharedStorage';

// `scripts/setup-database.ts` uses this module, so it must not import anything
// that only runs inside Next.js.

export function createS3Client(
  endpoint: string,
  config: Pick<S3StorageConfig, 'region' | 'accessKeyId' | 'secretAccessKey'>,
): S3Client {
  return new S3Client({
    endpoint,
    region: config.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    // Required for MinIO and for bucket-in-path URLs that the reverse-proxy
    // path route depends on.
    forcePathStyle: true,
    // Upload URLs are presigned before the browser has sent a body, so the
    // SDK's default checksum would be the checksum of an empty body, and a
    // store that verifies it (Garage among them) rejects the real upload.
    requestChecksumCalculation: 'WHEN_REQUIRED',
  });
}

/** A new key, with the extension of the file name or of another key. */
export function generateS3Key(fileName: string): string {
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

export async function deleteFromS3(
  client: S3Client,
  bucket: string,
  keys: string[],
): Promise<void> {
  assertStorageIsNotShared();
  for (let i = 0; i < keys.length; i += MAX_KEYS_PER_DELETE) {
    await deleteBatch(client, bucket, keys.slice(i, i + MAX_KEYS_PER_DELETE));
  }
}
