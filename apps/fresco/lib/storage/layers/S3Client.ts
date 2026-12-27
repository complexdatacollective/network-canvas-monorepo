import { getStorageConfig } from '~/lib/storage/config';
import { type S3StorageConfig } from '~/lib/storage/resolveStorageConfig';
import { createS3Client } from '~/lib/storage/s3';

async function getS3Config(): Promise<S3StorageConfig> {
  const config = await getStorageConfig();
  if (config.provider !== 's3') {
    throw new Error('S3 is not the configured storage provider');
  }
  return config;
}

/** Sends requests to the (possibly internal) S3 endpoint. */
export async function getS3Server() {
  const config = await getS3Config();
  return {
    client: createS3Client(config.endpoint, config),
    bucket: config.bucket,
  };
}

/**
 * Never sends requests — used only to SIGN browser-facing presigned URLs.
 * SigV4 binds host and path, so signing must happen against the public URL.
 */
export async function getS3Public() {
  const config = await getS3Config();
  return {
    client: createS3Client(config.publicUrl, config),
    bucket: config.bucket,
  };
}
