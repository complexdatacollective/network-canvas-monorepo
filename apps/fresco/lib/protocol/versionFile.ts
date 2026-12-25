import { z } from 'zod/mini';

import {
  UnresolvedAssetsError,
  zipProtocol,
} from '@codaco/protocol-builder-core/download/bundleProtocol';
import { prisma } from '~/lib/db';
import { readStoredFile } from '~/lib/storage/readStoredFile';
import { hasFile } from '~/lib/storage/storedFile';

import { readVersionDocument } from './versionDocument';

type VersionFile =
  | { status: 'ok'; file: Blob }
  | { status: 'missing' }
  | { status: 'missingFiles'; names: string[] }
  | { status: 'unreadable'; reason: string };

// The type of a schema 7 document says nothing about its manifest.
const ManifestSchema = z.optional(
  z.record(
    z.string(),
    z.looseObject({
      type: z.string(),
      name: z.string(),
      source: z.optional(z.string()),
    }),
  ),
);

/**
 * The `.netcanvas` file of a version: the file that was imported, or for a
 * version that was published in Fresco, one made from the stored protocol. It
 * contains the values of the protocol's API keys, as every protocol file does.
 *
 * A protocol that lacks the files of resources gives their names, unless
 * `withoutMissingFiles` is set. Architect opens such a file and names what is
 * missing, so a person can add it there.
 */
export async function readVersionFile(
  versionId: string,
  { withoutMissingFiles = false }: { withoutMissingFiles?: boolean } = {},
): Promise<VersionFile> {
  const version = await prisma.protocol.findUnique({
    where: { id: versionId },
    select: { originalFileKey: true },
  });
  if (!version) return { status: 'missing' };

  if (version.originalFileKey) {
    return {
      status: 'ok',
      file: new Blob([await readStoredFile(version.originalFileKey)]),
    };
  }

  const stored = await readVersionDocument(versionId);
  if (stored.status !== 'ok') return stored;

  const assets = new Map(stored.assets.map((asset) => [asset.assetId, asset]));
  try {
    const file = await zipProtocol(
      stored.document,
      ManifestSchema.parse(stored.document.assetManifest),
      async (assetId) => {
        const asset = assets.get(assetId);
        return asset && hasFile(asset)
          ? new Blob([await readStoredFile(asset.key)])
          : null;
      },
      { skipMissing: withoutMissingFiles },
    );
    return { status: 'ok', file };
  } catch (error) {
    if (error instanceof UnresolvedAssetsError) {
      return { status: 'missingFiles', names: error.assetNames };
    }
    throw error;
  }
}
