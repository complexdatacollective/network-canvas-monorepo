import { Effect } from 'effect';
import JSZip from 'jszip';

import { prisma } from '~/lib/db';
import { getStorageLayer } from '~/lib/storage/layers/StorageLayer';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';
import { hasFile } from '~/lib/storage/storedFile';

import { readVersionDocument } from './versionDocument';

type VersionFile =
  | { status: 'ok'; bytes: Uint8Array<ArrayBuffer> }
  | { status: 'missing' }
  | { status: 'missingFiles'; names: string[] }
  | { status: 'unreadable'; reason: string };

export const readStoredFile = async (key: string) => {
  const storageLayer = await getStorageLayer();
  const bytes = await Effect.gen(function* () {
    const assetStorage = yield* AssetStorage;
    return yield* assetStorage.readAsset(key);
  }).pipe(Effect.provide(storageLayer), Effect.runPromise);
  return new Uint8Array(bytes);
};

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
      bytes: await readStoredFile(version.originalFileKey),
    };
  }

  const stored = await readVersionDocument(versionId);
  if (stored.status !== 'ok') return stored;

  const zip = new JSZip();
  const assets = new Map(stored.assets.map((asset) => [asset.assetId, asset]));
  const fileOf = (assetId: string) => {
    const asset = assets.get(assetId);
    return asset && hasFile(asset) ? asset : undefined;
  };
  const entries = Object.entries(stored.document.assetManifest ?? {});
  const names = entries
    .filter(([assetId, { type }]) => type !== 'apikey' && !fileOf(assetId))
    .map(([, { name }]) => name);
  if (names.length > 0 && !withoutMissingFiles) {
    return { status: 'missingFiles', names };
  }

  const manifest: [string, unknown][] = [];
  let fileCount = 0;

  for (const [assetId, entry] of entries) {
    if (entry.type === 'apikey') {
      manifest.push([assetId, entry]);
      continue;
    }
    const file = fileOf(assetId);
    // Numbered, because two resources can have files with the same name.
    fileCount += 1;
    const extension = /\.[A-Za-z0-9]+$/.exec(entry.source)?.[0] ?? '';
    const source = `${String(fileCount)}${extension}`;
    if (file) zip.file(`assets/${source}`, await readStoredFile(file.key));
    manifest.push([assetId, { ...entry, source }]);
  }

  zip.file(
    'protocol.json',
    JSON.stringify(
      { ...stored.document, assetManifest: Object.fromEntries(manifest) },
      null,
      2,
    ),
  );
  return {
    status: 'ok',
    bytes: new Uint8Array(
      await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' }),
    ),
  };
}
