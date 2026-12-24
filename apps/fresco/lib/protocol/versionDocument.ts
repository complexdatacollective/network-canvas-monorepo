import { Effect } from 'effect';
import { z } from 'zod/mini';

import {
  createNetcanvasReader,
  loadNetcanvasArchive,
  type VersionedProtocol,
  VersionedProtocolSchema,
} from '@codaco/protocol-validation';
import { prisma } from '~/lib/db';
import { type Asset, Prisma } from '~/lib/db/generated/client';
import { LEGACY_SCHEMA_VERSION } from '~/lib/schema-8/version';
import { getStorageLayer } from '~/lib/storage/layers/StorageLayer';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

type VersionDocument =
  | {
      status: 'ok';
      /** Contains the values of API keys: never store it or send it as it is. */
      document: VersionedProtocol;
      assets: Asset[];
      /** False when the names of the resources are those of the stored files. */
      namesRecovered: boolean;
    }
  | { status: 'unreadable'; reason: string };

// `z.object` drops every field that is not listed, which removes the value of
// an API key.
const StoredManifestSchema = z.record(
  z.string(),
  z.discriminatedUnion('type', [
    z.object({
      id: z.optional(z.string()),
      name: z.string(),
      type: z.literal('apikey'),
    }),
    z.object({
      id: z.optional(z.string()),
      name: z.string(),
      type: z.enum(['image', 'video', 'audio', 'network', 'geojson']),
      source: z.string(),
    }),
  ]),
);

type StoredManifest = z.infer<typeof StoredManifestSchema>;

const OriginalProtocolSchema = z.object({
  name: z.optional(z.string()),
  assetManifest: z._default(StoredManifestSchema, {}),
});

async function readOriginalProtocol(file: { key: string; url: string }) {
  try {
    const storageLayer = await getStorageLayer();
    const archive = await Effect.gen(function* () {
      const assetStorage = yield* AssetStorage;
      return yield* assetStorage.readAsset(file);
    }).pipe(Effect.provide(storageLayer), Effect.runPromise);
    const reader = createNetcanvasReader(await loadNetcanvasArchive(archive));
    return OriginalProtocolSchema.parse(await reader.readProtocol());
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Could not read the original file of a protocol:', error);
    return null;
  }
}

const manifestFromAssets = (assets: Asset[]) =>
  Object.fromEntries(
    assets.map(({ assetId, name, type }) => [
      assetId,
      type === 'apikey' ? { type, name } : { type, name, source: name },
    ]),
  );

const withKeyValues = (
  manifest: Record<string, { type: string }>,
  assets: Asset[],
) => {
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
  if (!row)
    return { status: 'unreadable', reason: 'The version does not exist' };

  // Imports store the name of the file as the name of the protocol.
  let name = row.ownName ?? row.name.replace(/\.netcanvas$/i, '');
  let manifest: StoredManifest | null = null;

  if (row.assetManifest !== null) {
    const stored = StoredManifestSchema.safeParse(row.assetManifest);
    if (!stored.success) {
      return { status: 'unreadable', reason: z.prettifyError(stored.error) };
    }
    manifest = stored.data;
  } else if (row.originalFileKey) {
    const original = await readOriginalProtocol({
      key: row.originalFileKey,
      url: row.originalFileUrl ?? '',
    });
    if (original) {
      manifest = original.assetManifest;
      name = original.name ?? name;
      await prisma.protocol.updateMany({
        where: { id: row.id, assetManifest: { equals: Prisma.DbNull } },
        data: { ownName: name, assetManifest: manifest },
      });
    }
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
    assetManifest: withKeyValues(
      manifest ?? manifestFromAssets(row.assets),
      row.assets,
    ),
  });
  if (!document.success) {
    return { status: 'unreadable', reason: z.prettifyError(document.error) };
  }

  return {
    status: 'ok',
    document: document.data,
    assets: row.assets,
    namesRecovered: manifest !== null,
  };
}
