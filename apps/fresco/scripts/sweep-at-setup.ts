/* eslint-disable no-console */
import { type PrismaClient } from '~/lib/db/generated/client';
import { sweepFiles } from '~/lib/storage/sweepFiles';

const SWEEP_TIMEOUT_MS = 60_000;

async function deleteFiles(prisma: PrismaClient, keys: string[]) {
  // Loaded only when a file is due: these read the environment, which
  // setup-database.ts first completes from .env, and the storage SDKs are large.
  const { resolveStorageConfig } =
    await import('~/lib/storage/resolveStorageConfig');
  const { deleteStoredFiles } = await import('~/lib/storage/deleteStoredFiles');

  const config = await resolveStorageConfig(async (key) => {
    const setting = await prisma.appSettings.findUnique({ where: { key } });
    return setting?.value;
  });
  await deleteStoredFiles(config, keys);
}

/**
 * Deletes the files that nothing uses, whenever Fresco is deployed or started.
 * It never throws, because Fresco must start when its storage is unavailable:
 * a later sweep deletes the files that remain.
 *
 * A preview's database is a copy of another one and names the same storage. A
 * file that nothing in the copy uses may be in use in the original by now.
 */
export async function sweepAtSetup(
  prisma: PrismaClient,
  {
    previewDatabaseBranch,
    timeoutMs = SWEEP_TIMEOUT_MS,
  }: { previewDatabaseBranch: string | undefined; timeoutMs?: number },
): Promise<void> {
  if (previewDatabaseBranch) {
    console.log('This is a preview: files that nothing uses are not deleted.');
    return;
  }

  let timer: NodeJS.Timeout | undefined;
  try {
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error('Storage did not answer in time')),
        timeoutMs,
      );
    });
    const count = await Promise.race([
      sweepFiles(prisma, (keys) => deleteFiles(prisma, keys)),
      timeout,
    ]);
    console.log(`Deleted ${count} files that nothing uses.`);
  } catch (error) {
    console.error('Could not delete files that nothing uses:', error);
  } finally {
    clearTimeout(timer);
  }
}
