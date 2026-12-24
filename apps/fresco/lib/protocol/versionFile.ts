import { Effect } from 'effect';
import JSZip from 'jszip';

import { prisma } from '~/lib/db';
import { getStorageLayer } from '~/lib/storage/layers/StorageLayer';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

import { readVersionDocument } from './versionDocument';

type VersionFile =
  | { status: 'ok'; bytes: Uint8Array<ArrayBuffer> }
  | { status: 'missing' }
  | { status: 'unreadable'; reason: string };

const readStoredFile = async (file: { key: string; url: string }) => {
  const storageLayer = await getStorageLayer();
  const bytes = await Effect.gen(function* () {
    const assetStorage = yield* AssetStorage;
    return yield* assetStorage.readAsset(file);
  }).pipe(Effect.provide(storageLayer), Effect.runPromise);
  return new Uint8Array(bytes);
};

/**
 * The `.netcanvas` file of a version: the file that was imported, or for a
 * version that was published in Fresco, one made from the stored protocol. It
 * contains the values of the protocol's API keys, as every protocol file does.
 */
export async function readVersionFile(versionId: string): Promise<VersionFile> {
  const version = await prisma.protocol.findUnique({
    where: { id: versionId },
    select: { originalFileKey: true, originalFileUrl: true },
  });
  if (!version) return { status: 'missing' };

  if (version.originalFileKey) {
    return {
      status: 'ok',
      bytes: await readStoredFile({
        key: version.originalFileKey,
        url: version.originalFileUrl ?? '',
      }),
    };
  }

  const stored = await readVersionDocument(versionId);
  if (stored.status !== 'ok') return stored;

  const zip = new JSZip();
  const assets = new Map(stored.assets.map((asset) => [asset.assetId, asset]));
  const manifest: [string, unknown][] = [];
  let fileCount = 0;

  for (const [assetId, entry] of Object.entries(
    stored.document.assetManifest ?? {},
  )) {
    if (entry.type === 'apikey') {
      manifest.push([assetId, entry]);
      continue;
    }
    const asset = assets.get(assetId);
    if (!asset) {
      return {
        status: 'unreadable',
        reason: `The file of the resource "${entry.name}" is missing`,
      };
    }
    // Numbered, because two resources can have files with the same name.
    fileCount += 1;
    const extension = /\.[A-Za-z0-9]+$/.exec(entry.source)?.[0] ?? '';
    const source = `${String(fileCount)}${extension}`;
    zip.file(`assets/${source}`, await readStoredFile(asset));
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
