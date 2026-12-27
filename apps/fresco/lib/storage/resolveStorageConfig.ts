import { env } from '~/env';

export type S3StorageConfig = {
  provider: 's3';
  /** Server-side S3 API target (internal in Docker deployments). */
  endpoint: string;
  /** Browser-facing base used to sign presigned PUT/GET URLs. */
  publicUrl: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  envManaged: boolean;
};

type UploadThingStorageConfig = {
  provider: 'uploadthing';
  token: string;
  envManaged: boolean;
};

export type StorageConfig = S3StorageConfig | UploadThingStorageConfig;

export function isProviderEnvManaged(provider: 'uploadthing' | 's3'): boolean {
  if (provider === 's3') {
    return Boolean(
      env.S3_ENDPOINT ??
      env.S3_PUBLIC_URL ??
      env.S3_BUCKET ??
      env.S3_REGION ??
      env.S3_ACCESS_KEY_ID ??
      env.S3_SECRET_ACCESS_KEY,
    );
  }
  return Boolean(env.UPLOADTHING_TOKEN);
}

type StorageSetting =
  | 'storageProvider'
  | 's3Endpoint'
  | 's3PublicUrl'
  | 's3Bucket'
  | 's3Region'
  | 's3AccessKeyId'
  | 's3SecretAccessKey'
  | 'uploadThingToken';

/**
 * Resolves the active storage configuration. `scripts/setup-database.ts` uses
 * it too, so it must not import anything that only runs inside Next.js.
 *
 * - Provider selection order: `STORAGE_PROVIDER` env var → `storageProvider`
 *   app setting → `'uploadthing'`.
 * - Each credential field independently prefers its env var over the
 *   database app setting.
 * - `envManaged` is true when any credential env var for the ACTIVE provider
 *   is set (used by the UI to lock env-controlled fields).
 * - Throws when the active provider is incompletely configured.
 */
export async function resolveStorageConfig(
  readSetting: (key: StorageSetting) => Promise<string | null | undefined>,
): Promise<StorageConfig> {
  const provider =
    env.STORAGE_PROVIDER ??
    (await readSetting('storageProvider')) ??
    'uploadthing';

  if (provider === 's3') {
    const [endpoint, publicUrl, bucket, region, accessKeyId, secretAccessKey] =
      await Promise.all([
        env.S3_ENDPOINT ?? readSetting('s3Endpoint'),
        env.S3_PUBLIC_URL ?? readSetting('s3PublicUrl'),
        env.S3_BUCKET ?? readSetting('s3Bucket'),
        env.S3_REGION ?? readSetting('s3Region'),
        env.S3_ACCESS_KEY_ID ?? readSetting('s3AccessKeyId'),
        env.S3_SECRET_ACCESS_KEY ?? readSetting('s3SecretAccessKey'),
      ]);

    if (
      !endpoint ||
      !publicUrl ||
      !bucket ||
      !region ||
      !accessKeyId ||
      !secretAccessKey
    ) {
      const fields: Record<string, string | null | undefined> = {
        endpoint,
        publicUrl,
        bucket,
        region,
        accessKeyId,
        secretAccessKey,
      };
      const missing = Object.keys(fields).filter((key) => !fields[key]);
      throw new Error(
        `S3 storage is not fully configured. Missing: ${missing.join(', ')}.`,
      );
    }

    return {
      provider: 's3',
      endpoint,
      publicUrl,
      bucket,
      region,
      accessKeyId,
      secretAccessKey,
      envManaged: isProviderEnvManaged('s3'),
    };
  }

  const token =
    env.UPLOADTHING_TOKEN ?? (await readSetting('uploadThingToken'));
  if (!token) {
    throw new Error('UploadThing token is not configured.');
  }

  return {
    provider: 'uploadthing',
    token,
    envManaged: isProviderEnvManaged('uploadthing'),
  };
}
