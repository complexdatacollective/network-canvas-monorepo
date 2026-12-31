'use server';

import { dataFileAssetIds } from '@codaco/protocol-validation';
import { requireApiAuth } from '~/lib/auth/guards';
import { prisma } from '~/lib/db';
import {
  type MigrationRefusal,
  otherRefusal,
} from '~/lib/protocol-draft/migrateForEditing';
import { confirmMigration, openDraft } from '~/lib/protocol-draft/openDraft';
import { lineageWhere } from '~/lib/protocol/lineage';
import {
  readVersionDocument,
  requireStorage,
} from '~/lib/protocol/versionDocument';
import { readStoredFile } from '~/lib/storage/readStoredFile';
import { HAS_FILE, hasFile } from '~/lib/storage/storedFile';
import { isStorageReady } from '~/queries/storageProvider';

type VersionRequest = Readonly<{ lineageId: string; versionId: string }>;

export type DataFile = Readonly<{ assetId: string; name: string }>;

/**
 * The data files that an upgrade of a schema 8 version reads. A file that
 * Fresco does not have is left out: the upgrade itself is refused for it.
 */
export async function listDataFiles({
  versionId,
}: VersionRequest): Promise<
  { storageReady: boolean } & (
    | { status: 'ok'; files: DataFile[] }
    | { status: 'refused'; refusal: MigrationRefusal }
  )
> {
  await requireApiAuth();
  const [version, storageReady] = await Promise.all([
    readVersionDocument(versionId),
    isStorageReady(),
  ]);
  requireStorage(version);
  if (version.status !== 'ok') {
    return {
      status: 'refused',
      refusal: otherRefusal(new Error(version.reason)),
      storageReady,
    };
  }
  const { document, assets } = version;
  const needed = new Set(dataFileAssetIds(document));
  const names = new Map(
    Object.entries(document.assetManifest ?? {}).map(([assetId, entry]) => [
      assetId,
      entry.name,
    ]),
  );
  const files = assets
    .filter((asset) => hasFile(asset) && needed.has(asset.assetId))
    .map(({ assetId, name }) => ({
      assetId,
      name: names.get(assetId) ?? name,
    }));
  return { status: 'ok', files, storageReady };
}

/** Whether Fresco can read one of the files of `listDataFiles` now. */
export async function checkDataFile({
  lineageId,
  versionId,
  assetId,
}: VersionRequest & Readonly<{ assetId: string }>): Promise<{
  status: 'ok' | 'failed';
}> {
  await requireApiAuth();
  const asset = await prisma.asset.findFirst({
    where: {
      assetId,
      ...HAS_FILE,
      protocols: {
        some: { AND: [{ id: versionId }, lineageWhere(lineageId)] },
      },
    },
    select: { key: true },
  });
  if (!asset) return { status: 'failed' };
  try {
    await readStoredFile(asset.key);
    return { status: 'ok' };
  } catch (error) {
    // eslint-disable-next-line no-console -- the caller gets only a status, so the cause is logged
    console.error('Could not read a data file of a protocol:', error);
    return { status: 'failed' };
  }
}

/**
 * What the upgrade of a schema 8 version would change. Nothing is stored.
 * `open` means that the protocol has a draft already.
 */
export async function previewUpgrade({
  lineageId,
  versionId,
}: VersionRequest): ReturnType<typeof openDraft> {
  await requireApiAuth();
  return openDraft(lineageId, versionId);
}

/** Makes the draft from a schema 8 version, after a person confirmed it. */
export async function createUpgradedDraft({
  lineageId,
  versionId,
  authoringLocale,
}: VersionRequest & Readonly<{ authoringLocale: string }>): ReturnType<
  typeof confirmMigration
> {
  await requireApiAuth();
  return confirmMigration({ lineageId, versionId, authoringLocale });
}
