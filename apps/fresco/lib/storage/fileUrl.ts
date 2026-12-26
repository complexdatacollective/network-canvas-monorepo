import { getStorageConfig } from '~/lib/storage/config';
import { getUploadThingAppId } from '~/lib/uploadthing/appId';

/**
 * Gives the address of each file in the current storage from its key. The
 * browser that uploaded a file is not asked for it, because other people's
 * browsers request it.
 */
export async function createFileUrlBuilder(): Promise<(key: string) => string> {
  const config = await getStorageConfig();
  if (config.provider === 's3') return (key) => `/api/assets/${key}`;

  const appId = getUploadThingAppId(config.token);
  if (!appId) throw new Error('The UploadThing token does not name an app');
  return (key) => `https://${appId}.ufs.sh/f/${key}`;
}
