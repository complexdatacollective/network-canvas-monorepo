import { env } from '~/env';
import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { getAppSetting } from '~/queries/appSettings';

export type StorageProvider = 'uploadthing' | 's3';

export async function getStorageProvider(): Promise<StorageProvider> {
  if (env.STORAGE_PROVIDER) return env.STORAGE_PROVIDER;
  const provider = await getAppSetting('storageProvider');
  if (provider === 's3') return 's3';
  return 'uploadthing';
}

/** Whether a protocol with files can be stored. */
export async function isStorageReady(): Promise<boolean> {
  return (
    (await getStorageProvider()) === 's3' ||
    Boolean(env.UPLOADTHING_TOKEN ?? (await getAppSetting('uploadThingToken')))
  );
}

export async function hasProtocols(): Promise<boolean> {
  // Counts protocols, not assets: a protocol with no manifest assets still
  // stores its original .netcanvas file (Protocol.originalFileKey) in the
  // configured provider, so changing provider after any import would leave
  // /api/assets/{key} pointing at the wrong storage backend.
  // The resources of a protocol that was never published are stored there too.
  const [versions, drafts] = await Promise.all([
    prisma.protocol.count({ take: 1 }),
    prisma.protocolDraft.count({
      where: { sections: { not: Prisma.DbNull } },
      take: 1,
    }),
  ]);
  return versions + drafts > 0;
}
