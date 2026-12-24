'use server';

import { ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';
import { z as zm } from 'zod/mini';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { setAppSetting } from '~/actions/appSettings';
import { requireApiAuth } from '~/lib/auth/guards';
import { captureException } from '~/lib/posthog-server';
import { getStorageEnvStatus } from '~/lib/storage/config';
import { storeAppSetting } from '~/lib/storeAppSetting';
import { getAppSetting } from '~/queries/appSettings';
import {
  getStorageProvider,
  hasProtocols,
  type StorageProvider,
} from '~/queries/storageProvider';
import { createS3SettingsSchemas } from '~/schemas/s3Settings';
import { leaveCurrentStorage } from '~/utils/leaveCurrentStorage';

const messages = defineMessages({
  copyTheStorageProviderIsConfiguredViaThe: {
    id: 'fresco.actions.storageProvider.copyTheStorageProviderIsConfiguredViaThe',
    defaultMessage:
      'The storage provider is configured via the STORAGE_PROVIDER environment variable and cannot be changed here.',
    description:
      'Error shown in the setup wizard storage step when the researcher picks a storage provider (S3 or UploadThing) but the installation fixes it through an environment variable. Keep STORAGE_PROVIDER as written.',
  },
  copyCannotChangeStorageProviderAfterProtocolsHave: {
    id: 'fresco.actions.storageProvider.copyCannotChangeStorageProviderAfterProtocolsHave',
    defaultMessage:
      'Cannot change storage provider after protocols have been uploaded.',
    description:
      'Error shown when the researcher tries to switch storage provider (S3 or UploadThing) after interview protocols have already been uploaded, because those files live in the current storage.',
  },
  copyS3StorageIsConfiguredViaEnvironmentVariables: {
    id: 'fresco.actions.storageProvider.copyS3StorageIsConfiguredViaEnvironmentVariables',
    defaultMessage:
      'S3 storage is configured via environment variables and cannot be changed here.',
    description:
      'Error shown in the S3 storage form when the researcher saves S3 settings but the installation already supplies them through environment variables.',
  },
  copyTheStorageProviderIsPinnedToUploadThing: {
    id: 'fresco.actions.storageProvider.copyTheStorageProviderIsPinnedToUploadThing',
    defaultMessage:
      'The storage provider is pinned to UploadThing via the STORAGE_PROVIDER environment variable.',
    description:
      'Error shown in the S3 storage form when the researcher saves S3 settings but an environment variable fixes the storage provider to UploadThing. Keep STORAGE_PROVIDER as written.',
  },
  copyCannotChangeStorageConfigurationAfterProtocolsHave: {
    id: 'fresco.actions.storageProvider.copyCannotChangeStorageConfigurationAfterProtocolsHave',
    defaultMessage:
      'Cannot change storage configuration after protocols have been uploaded.',
    description:
      'Error shown in the S3 storage form when the researcher saves new S3 settings after interview protocols have already been uploaded to the current storage.',
  },
  copyCouldNotConnectToS3Bucket: {
    id: 'fresco.actions.storageProvider.copyCouldNotConnectToS3Bucket',
    defaultMessage:
      'Could not connect to the S3 bucket. Check the endpoint, bucket name, and credentials.',
    description:
      'Error shown in the S3 storage form when saving settings and the connection test against the S3-compatible bucket fails. The endpoint is the storage service address; credentials are the access key ID and secret.',
  },
});

export async function setStorageProvider(provider: StorageProvider) {
  await requireApiAuth();

  const { pinnedProvider } = getStorageEnvStatus();
  if (pinnedProvider !== null) {
    // When STORAGE_PROVIDER pins the same provider the database value is
    // irrelevant, so treat this as a successful no-op. A conflicting value
    // is an error.
    if (pinnedProvider === provider) {
      return { success: true as const };
    }
    return {
      success: false as const,
      error: createMessageError(
        messages.copyTheStorageProviderIsConfiguredViaThe,
      ),
    };
  }

  const protocolsExist = await hasProtocols();
  if (protocolsExist) {
    return {
      success: false as const,
      error: createMessageError(
        messages.copyCannotChangeStorageProviderAfterProtocolsHave,
      ),
    };
  }

  return setAppSetting('storageProvider', provider);
}

export async function saveS3Config(rawData: unknown) {
  const { s3ConfigSchema } = createS3SettingsSchemas(createMessageError);

  const {
    user: { username },
  } = await requireApiAuth();

  const envStatus = getStorageEnvStatus();
  if (envStatus.s3EnvManaged) {
    return {
      success: false as const,
      fieldErrors: {},
      error: createMessageError(
        messages.copyS3StorageIsConfiguredViaEnvironmentVariables,
      ),
    };
  }
  if (envStatus.pinnedProvider && envStatus.pinnedProvider !== 's3') {
    return {
      success: false as const,
      fieldErrors: {},
      error: createMessageError(
        messages.copyTheStorageProviderIsPinnedToUploadThing,
      ),
    };
  }

  const protocolsExist = await hasProtocols();
  if (protocolsExist) {
    return {
      success: false as const,
      fieldErrors: {},
      error: createMessageError(
        messages.copyCannotChangeStorageConfigurationAfterProtocolsHave,
      ),
    };
  }

  const parsed = s3ConfigSchema.safeParse(rawData);
  if (!parsed.success) {
    const flattened = zm.flattenError(parsed.error);
    return {
      success: false as const,
      fieldErrors: flattened.fieldErrors,
    };
  }

  const {
    s3Endpoint,
    s3PublicUrl,
    s3Bucket,
    s3Region,
    s3AccessKeyId,
    s3SecretAccessKey,
  } = parsed.data;

  // Validate credentials by attempting a HeadBucket call
  try {
    const client = new S3Client({
      endpoint: s3Endpoint,
      region: s3Region,
      credentials: {
        accessKeyId: s3AccessKeyId,
        secretAccessKey: s3SecretAccessKey,
      },
      forcePathStyle: true,
    });

    await client.send(
      new ListObjectsV2Command({ Bucket: s3Bucket, MaxKeys: 0 }),
    );
  } catch (error) {
    await captureException(error);
    return {
      success: false as const,
      fieldErrors: {},
      error: createMessageError(messages.copyCouldNotConnectToS3Bucket),
    };
  }

  // Only a change of place: new credentials for the same bucket must be accepted
  // when the old ones no longer work.
  const [provider, currentEndpoint, currentBucket] = await Promise.all([
    getStorageProvider(),
    getAppSetting('s3Endpoint'),
    getAppSetting('s3Bucket'),
  ]);
  const changesPlace =
    provider !== 's3' ||
    currentEndpoint !== s3Endpoint ||
    currentBucket !== s3Bucket;
  const error = changesPlace ? await leaveCurrentStorage() : null;
  if (error) return { success: false as const, fieldErrors: {}, error };

  // When STORAGE_PROVIDER is pinned to 's3' via env the database provider
  // value is ignored.
  if (!envStatus.pinnedProvider) {
    await storeAppSetting('storageProvider', 's3', username);
  }
  await storeAppSetting('s3Endpoint', s3Endpoint, username);
  await storeAppSetting('s3PublicUrl', s3PublicUrl, username);
  await storeAppSetting('s3Bucket', s3Bucket, username);
  await storeAppSetting('s3Region', s3Region, username);
  await storeAppSetting('s3AccessKeyId', s3AccessKeyId, username);
  await storeAppSetting('s3SecretAccessKey', s3SecretAccessKey, username);

  return { success: true as const };
}
