'use server';

import { env } from 'process';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requireApiAuth } from '~/lib/auth/guards';
import { CacheTags, safeUpdateTag } from '~/lib/cache';
import { prisma } from '~/lib/db';
import { resetDatabase } from '~/lib/db/resetDatabase';
import { HAS_FILE } from '~/lib/storage/storedFile';
import { deleteFromCurrentStorage } from '~/lib/storage/unreferencedFiles';

export const resetAppSettings = async (): Promise<void> => {
  if (env.NODE_ENV !== 'development') {
    await requireApiAuth();
  }

  try {
    const [allAssets, allProtocols, unreferencedFiles] = await Promise.all([
      prisma.asset.findMany({
        where: HAS_FILE,
        select: { key: true },
      }),
      // Protocol imports also upload the original .netcanvas file, whose key is
      // stored on the protocol rather than in Asset. Without these the archives
      // would be orphaned in storage after a reset.
      prisma.protocol.findMany({
        select: { originalFileKey: true },
      }),
      prisma.unreferencedFile.findMany({ select: { key: true } }),
    ]);

    const assetKeys = [
      ...allAssets.map((a) => a.key),
      ...allProtocols
        .map((p) => p.originalFileKey)
        .filter((key): key is string => key !== null),
      ...unreferencedFiles.map((file) => file.key),
    ];

    if (assetKeys.length > 0) {
      try {
        await deleteFromCurrentStorage(assetKeys);
      } catch {
        // eslint-disable-next-line no-console -- the reset continues, so only the log says that files remain
        console.log('Could not delete storage files during reset');
      }
    }

    await resetDatabase();

    revalidatePath('/');
    safeUpdateTag(CacheTags);
  } finally {
    redirect('/setup');
  }
};
