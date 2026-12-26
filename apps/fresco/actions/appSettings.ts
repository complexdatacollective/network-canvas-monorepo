'use server';

import { createId } from '@paralleldrive/cuid2';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { type z } from 'zod';
import { z as zm } from 'zod/mini';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { requireApiAuth } from '~/lib/auth/guards';
import { ensureInstallationId } from '~/lib/installationId';
import {
  captureEvent,
  captureException,
  flushPostHog,
} from '~/lib/posthog-server';
import { getStorageEnvStatus } from '~/lib/storage/config';
import { storeAppSetting } from '~/lib/storeAppSetting';
import { getUploadThingAppId } from '~/lib/uploadthing/appId';
import { getAppSetting } from '~/queries/appSettings';
import { getStorageProvider } from '~/queries/storageProvider';
import {
  type AppSetting,
  appSettingPreprocessedSchema,
  createUploadThingSchemas,
} from '~/schemas/appSettings';
import { leaveCurrentStorage } from '~/utils/leaveCurrentStorage';
import { getStringValue } from '~/utils/serializeHelpers';

const messages = defineMessages({
  copyInvalidAppSetting: {
    id: 'fresco.actions.appSettings.copyInvalidAppSetting',
    defaultMessage: 'Invalid app setting: {value1}',
    description:
      "Error shown when a researcher's attempt to change an installation setting names a setting that does not exist. value1 is the internal name of that setting.",
  },
  copyStorageIsConfiguredViaEnvironmentVariablesAnd: {
    id: 'fresco.actions.appSettings.copyStorageIsConfiguredViaEnvironmentVariablesAnd',
    defaultMessage:
      'Storage is configured via environment variables and cannot be changed here.',
    description:
      'Error shown when a researcher tries to change a file storage setting (S3 or UploadThing) that the server administrator fixed through environment variables, so it cannot be edited in the dashboard.',
  },
  copyCannotSetAppSettingToNull: {
    id: 'fresco.actions.appSettings.copyCannotSetAppSettingToNull',
    defaultMessage: 'Cannot set app setting to null',
    description:
      'Internal error raised when saving an installation setting is attempted with an empty (null) value. Rarely seen; reported inside the generic failure to save a setting.',
  },
  copyCannotSetAppSettingToUndefined: {
    id: 'fresco.actions.appSettings.copyCannotSetAppSettingToUndefined',
    defaultMessage: 'Cannot set app setting to undefined',
    description:
      'Internal error raised when saving an installation setting is attempted with no value at all (undefined). Rarely seen; reported inside the generic failure to save a setting.',
  },
  copyInvalidValueForAppSetting: {
    id: 'fresco.actions.appSettings.copyInvalidValueForAppSetting',
    defaultMessage: 'Invalid value for app setting {value1}',
    description:
      'Internal error raised when the value a researcher entered for an installation setting is not acceptable for that setting. value1 is the internal name of the setting.',
  },
  copyFailedToUpdateAppSettings: {
    id: 'fresco.actions.appSettings.copyFailedToUpdateAppSettings',
    defaultMessage: 'Failed to update this setting.',
    description:
      'Error shown when saving a change to an installation setting in the dashboard or setup wizard fails for any reason.',
  },
  copyTheUploadThingTokenIsConfiguredViaThe: {
    id: 'fresco.actions.appSettings.copyTheUploadThingTokenIsConfiguredViaThe',
    defaultMessage:
      'The UploadThing token is configured via the UPLOADTHING_TOKEN environment variable and cannot be changed here.',
    description:
      'Validation error under the UploadThing token field when the server administrator already set the token through an environment variable, so it cannot be edited in the app. UPLOADTHING_TOKEN is the variable name; keep it.',
  },
  copyTokenIsMissingRequiredFieldsApiKeyAppId: {
    id: 'fresco.actions.appSettings.copyTokenIsMissingRequiredFieldsApiKeyAppId',
    defaultMessage: 'Token is missing required fields (apiKey, appId).',
    description:
      'Validation error under the UploadThing token field when the pasted token decodes but lacks the apiKey or appId values it must contain. apiKey and appId are technical names; keep them.',
  },
  copyTokenIsNotValidMakeSureYou: {
    id: 'fresco.actions.appSettings.copyTokenIsNotValidMakeSureYou',
    defaultMessage: 'Token is not valid. Make sure you copied the full token.',
    description:
      'Validation error under the UploadThing token field when the pasted text cannot be read as a token, usually because it was copied incompletely.',
  },
  copyTokenVerificationFailed: {
    id: 'fresco.actions.appSettings.copyTokenVerificationFailed',
    defaultMessage: 'Token verification failed. Check the token and try again.',
    description:
      'Validation error under the UploadThing token field when UploadThing rejected the token on a test request, so the token is wrong or revoked.',
  },
});

const S3_SETTING_KEYS: AppSetting[] = [
  's3Endpoint',
  's3PublicUrl',
  's3Bucket',
  's3Region',
  's3AccessKeyId',
  's3SecretAccessKey',
];

/**
 * Storage settings managed via environment variables must not be editable
 * through server actions — UI locking alone would be cosmetic.
 */
function isStorageSettingEnvManaged(key: AppSetting): boolean {
  const status = getStorageEnvStatus();
  if (key === 'storageProvider') return status.pinnedProvider !== null;
  if (S3_SETTING_KEYS.includes(key)) return status.s3EnvManaged;
  if (key === 'uploadThingToken') return status.uploadThingEnvManaged;
  return false;
}

/** Whether Fresco would store files in another place with this setting. */
async function changesStorage(key: AppSetting, value: string) {
  if (key === 'storageProvider') return value !== (await getStorageProvider());
  if (key === 's3Endpoint' || key === 's3Bucket') {
    return (
      (await getStorageProvider()) === 's3' &&
      value !== (await getAppSetting(key))
    );
  }
  if (key === 'uploadThingToken') {
    if ((await getStorageProvider()) !== 'uploadthing') return false;
    const current = await getAppSetting(key);
    return (
      !current || getUploadThingAppId(value) !== getUploadThingAppId(current)
    );
  }
  return false;
}

/**
 * Stores a setting. It is refused, and the reason returned, when it would
 * leave files behind in the current storage. Any other failure is thrown.
 */
export async function setAppSetting<Key extends AppSetting>(
  key: Key,
  value: z.infer<typeof appSettingPreprocessedSchema>[Key],
): Promise<{ success: true } | { success: false; error: string }> {
  const session = await requireApiAuth();

  if (!appSettingPreprocessedSchema.shape[key]) {
    throw new Error(
      createMessageError(messages.copyInvalidAppSetting, { value1: key }),
    );
  }

  if (isStorageSettingEnvManaged(key)) {
    throw new Error(
      createMessageError(
        messages.copyStorageIsConfiguredViaEnvironmentVariablesAnd,
      ),
    );
  }

  try {
    // Null values are not supported - caller should not pass null
    if (value === null) {
      throw new Error(
        createMessageError(messages.copyCannotSetAppSettingToNull),
      );
    }

    // Convert the typed value to a database string
    // Filter out undefined values as they're not supported by getStringValue
    if (value === undefined) {
      throw new Error(
        createMessageError(messages.copyCannotSetAppSettingToUndefined),
      );
    }
    const stringValue = getStringValue(value);

    // Validate the serialized value against the same schema the read path
    // uses (queries/appSettings.ts), so a stored value can never throw on
    // read-back (e.g. a malformed URL for s3PublicUrl).
    const validated =
      appSettingPreprocessedSchema.shape[key].safeParse(stringValue);
    if (!validated.success) {
      throw new Error(
        createMessageError(messages.copyInvalidValueForAppSetting, {
          value1: key,
        }),
      );
    }

    const refusal = (await changesStorage(key, stringValue))
      ? await leaveCurrentStorage()
      : null;
    if (refusal) return { success: false, error: refusal };

    await storeAppSetting(key, stringValue, session.user.username);
    return { success: true };
  } catch (error) {
    throw new Error(
      createMessageError(messages.copyFailedToUpdateAppSettings),
      {
        cause: error,
      },
    );
  }
}

export async function setUploadThingToken(rawData: unknown) {
  const { createUploadThingTokenFormSchema } =
    createUploadThingSchemas(createMessageError);

  await requireApiAuth();

  if (getStorageEnvStatus().uploadThingEnvManaged) {
    return {
      success: false as const,
      fieldErrors: {
        uploadThingToken: [
          createMessageError(
            messages.copyTheUploadThingTokenIsConfiguredViaThe,
          ),
        ],
      },
    };
  }

  const parsed = createUploadThingTokenFormSchema.safeParse(rawData);
  if (!parsed.success) {
    const flattened = zm.flattenError(parsed.error);
    return {
      success: false as const,
      fieldErrors: flattened.fieldErrors,
    };
  }

  const token = parsed.data.uploadThingToken;

  // Verify the token is structurally valid (base64 JSON with expected fields)
  try {
    const decoded = Buffer.from(token, 'base64').toString('utf-8');
    const data: unknown = JSON.parse(decoded);
    const hasRequiredFields =
      typeof data === 'object' &&
      data !== null &&
      'apiKey' in data &&
      'appId' in data &&
      !!data.apiKey &&
      !!data.appId;
    if (!hasRequiredFields) {
      return {
        success: false as const,
        fieldErrors: {
          uploadThingToken: [
            createMessageError(
              messages.copyTokenIsMissingRequiredFieldsApiKeyAppId,
            ),
          ],
        },
      };
    }
  } catch {
    return {
      success: false as const,
      fieldErrors: {
        uploadThingToken: [
          createMessageError(messages.copyTokenIsNotValidMakeSureYou),
        ],
      },
    };
  }

  const verifyError = await verifyUploadThingToken(token);
  if (verifyError) {
    return {
      success: false as const,
      fieldErrors: {
        uploadThingToken: [verifyError],
      },
    };
  }

  const stored = await setAppSetting('uploadThingToken', token);
  return stored.success
    ? { success: true as const }
    : {
        success: false as const,
        fieldErrors: { uploadThingToken: [stored.error] },
      };
}

async function verifyUploadThingToken(token: string): Promise<string | null> {
  try {
    const { UTApi } = await import('uploadthing/server');
    const utapi = new UTApi({ token });
    // getUsageInfo makes an authenticated request to UploadThing; it succeeds
    // only if the token is valid.
    await utapi.getUsageInfo();
    return null;
  } catch (error) {
    await captureException(error);
    return createMessageError(messages.copyTokenVerificationFailed);
  }
}

export async function regenerateInstallationId() {
  await requireApiAuth();
  const newId = createId();
  await setAppSetting('installationId', newId);
  return newId;
}

export async function completeSetup() {
  // Only an authenticated user (the admin account created in step 1 of setup)
  // may finalize configuration. Without this, an unauthenticated caller could
  // mark a fresh instance as configured and lock out the real operator.
  await requireApiAuth();

  const installationId = await ensureInstallationId();
  await setAppSetting('configured', true);
  after(async () => {
    await captureEvent('AppSetup', {
      installationId,
    });
    await flushPostHog();
  });

  redirect('/dashboard');
}
