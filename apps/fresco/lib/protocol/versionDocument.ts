import { z } from 'zod/mini';

import {
  createNetcanvasReader,
  loadNetcanvasArchive,
  type VersionedProtocol,
  VersionedProtocolSchema,
} from '@codaco/protocol-validation';
import { prisma } from '~/lib/db';
import { type Asset, Prisma } from '~/lib/db/generated/client';
import { displayNameOf } from '~/lib/protocol/lineage';
import {
  type StoredManifest,
  StoredManifestSchema,
} from '~/lib/protocol/storedManifest';
import { LEGACY_SCHEMA_VERSION } from '~/lib/schema-8/version';
import { AssetStorageError } from '~/lib/storage/errors';
import { readStoredFile } from '~/lib/storage/readStoredFile';
import { hasFile } from '~/lib/storage/storedFile';

type VersionDocument =
  | {
      status: 'ok';
      /** Contains the values of API keys: never store it or send it as it is. */
      document: VersionedProtocol;
      assets: Asset[];
      /** The resources have the names of their stored files. */
      namesLost: boolean;
    }
  | {
      status: 'unreadable';
      reason: string;
      /** Storage could not be read, so another attempt can succeed. */
      canRetry: boolean;
    };

const OriginalProtocolSchema = z.object({
  name: z.optional(z.string()),
  assetManifest: z._default(StoredManifestSchema, {}),
});

const report = (error: unknown) =>
  // eslint-disable-next-line no-console -- the caller learns only that the file could not be read, so the cause is logged
  console.error('Could not read the original file of a protocol:', error);

/**
 * A file that does not exist or is not a protocol file gives no protocol. When
 * storage fails, the names can still be in the file, so that is told apart.
 */
async function readOriginalProtocol(
  key: string,
): Promise<
  | { status: 'read'; protocol: z.infer<typeof OriginalProtocolSchema> | null }
  | { status: 'storageFailed' }
> {
  let archive: Uint8Array<ArrayBuffer>;
  try {
    archive = await readStoredFile(key);
  } catch (error) {
    report(error);
    return error instanceof AssetStorageError && error.isMissing
      ? { status: 'read', protocol: null }
      : { status: 'storageFailed' };
  }
  try {
    const reader = createNetcanvasReader(await loadNetcanvasArchive(archive));
    const protocol = OriginalProtocolSchema.parse(await reader.readProtocol());
    return { status: 'read', protocol };
  } catch (error) {
    report(error);
    return { status: 'read', protocol: null };
  }
}

const unreadable = (reason: string, canRetry = false): VersionDocument => ({
  status: 'unreadable',
  reason,
  canRetry,
});

const manifestFromAssets = (assets: Asset[]) =>
  Object.fromEntries(
    assets.map(({ assetId, name, type }) => [
      assetId,
      type === 'apikey' ? { type, name } : { type, name, source: name },
    ]),
  );

/** A stored manifest with the values of its API keys, as a file has them. */
export const withKeyValues = (manifest: StoredManifest, assets: Asset[]) => {
  const values = new Map(assets.map(({ assetId, value }) => [assetId, value]));
  return Object.fromEntries(
    Object.entries(manifest).map(([assetId, entry]) => [
      assetId,
      entry.type === 'apikey'
        ? { ...entry, value: values.get(assetId) ?? '' }
        : entry,
    ]),
  );
};

/**
 * Refuses to use a version that storage could not give completely, so that the
 * person tries again and nothing is made with the wrong names.
 */
export function requireStorage(version: VersionDocument): void {
  if (version.status === 'unreadable' && version.canRetry) {
    throw new Error(version.reason);
  }
}

/**
 * The whole protocol document of a published version. A version that was
 * imported before Fresco stored the names of a protocol and its resources gets
 * them from its original file, and they are then stored with it.
 */
export async function readVersionDocument(
  versionId: string,
): Promise<VersionDocument> {
  const row = await prisma.protocol.findUnique({
    where: { id: versionId },
    include: { assets: { orderBy: { assetId: 'asc' } } },
  });
  if (!row) return unreadable('The version does not exist');

  // `name` is the name of the imported file in a row without its own name.
  let name = displayNameOf(row);
  let manifest: StoredManifest | null = null;

  if (row.assetManifest !== null) {
    const stored = StoredManifestSchema.safeParse(row.assetManifest);
    if (!stored.success) return unreadable(z.prettifyError(stored.error));
    manifest = stored.data;
  } else if (row.originalFileKey) {
    const original = await readOriginalProtocol(row.originalFileKey);
    if (original.status === 'storageFailed') {
      return unreadable('The original file could not be read now', true);
    }
    const { protocol } = original;
    if (protocol) {
      manifest = protocol.assetManifest;
      name = protocol.name ?? name;
      await prisma.protocol.updateMany({
        where: { id: row.id, assetManifest: { equals: Prisma.DbNull } },
        data: { ownName: name, assetManifest: manifest },
      });
    }
  }

  const usedManifest = StoredManifestSchema.safeParse(
    manifest ?? manifestFromAssets(row.assets),
  );
  if (!usedManifest.success) {
    return unreadable(z.prettifyError(usedManifest.error));
  }

  const document = VersionedProtocolSchema.safeParse({
    name,
    description: row.description ?? undefined,
    schemaVersion: row.schemaVersion,
    lastModified: row.lastModified.toISOString(),
    ...(row.schemaVersion > LEGACY_SCHEMA_VERSION && {
      localization: row.localization,
      interfaceText: row.interfaceText ?? undefined,
    }),
    experiments: row.experiments ?? undefined,
    codebook: row.codebook,
    stages: row.stages,
    assetManifest: withKeyValues(usedManifest.data, row.assets),
  });
  if (!document.success) return unreadable(z.prettifyError(document.error));

  return {
    status: 'ok',
    document: document.data,
    assets: row.assets,
    namesLost: manifest === null && row.assets.some(hasFile),
  };
}
