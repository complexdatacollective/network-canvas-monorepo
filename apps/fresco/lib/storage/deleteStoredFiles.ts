import { UTApi } from 'uploadthing/server';

import { type StorageConfig } from '~/lib/storage/resolveStorageConfig';
import { createS3Client, deleteFromS3 } from '~/lib/storage/s3';
import { assertStorageIsNotShared } from '~/lib/storage/sharedStorage';

// `scripts/setup-database.ts` uses this module, so it must not import anything
// that only runs inside Next.js.

export async function deleteFromUploadThing(
  utapi: UTApi,
  keys: string[],
): Promise<void> {
  assertStorageIsNotShared();
  const { success } = await utapi.deleteFiles(keys);
  if (!success) throw new Error('Delete returned unsuccessful');
}

export function deleteStoredFiles(
  config: StorageConfig,
  keys: string[],
): Promise<void> {
  return config.provider === 's3'
    ? deleteFromS3(createS3Client(config.endpoint, config), config.bucket, keys)
    : deleteFromUploadThing(new UTApi({ token: config.token }), keys);
}
