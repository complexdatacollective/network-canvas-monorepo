import {
  bundleProtocol,
  type BundledManifestEntry,
  DownloadRefusedError,
  UnresolvedAssetsError,
  zipProtocol,
} from '@codaco/protocol-builder-core/download/bundleProtocol';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { getAssetById } from './assetUtils';
import {
  type LegacyProtocol,
  type LegacyStoredProtocolRow,
  readLegacyProtocolSnapshot,
} from './legacyProtocolLibrary';

// Only API keys are stored as strings, and they are never read as files, so a
// file stored as a string is as unusable as one that is missing.
const fileOf = (asset: { data: Blob | string } | undefined): Blob | null =>
  asset === undefined || typeof asset.data === 'string' ? null : asset.data;

/** Bundles a protocol with the files stored in this browser under its id. */
export const bundleStoredProtocol = (
  protocol: CurrentProtocol,
  protocolId?: string,
): Promise<Blob> =>
  bundleProtocol(protocol, async (assetId) =>
    fileOf(await getAssetById(assetId, protocolId)),
  );

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// A schema 8 (or older) document is not validated here, so its manifest is
// read defensively: an entry without a name or type cannot be bundled and is
// reported as unresolved rather than written out half-formed.
const readLegacyManifest = (
  protocol: LegacyProtocol,
): Record<string, BundledManifestEntry> | undefined => {
  const manifest: unknown = protocol.assetManifest;
  if (!isRecord(manifest)) return undefined;
  // Built with fromEntries so that an ID such as `__proto__` stays an entry
  // of its own rather than reaching the prototype setter.
  return Object.fromEntries(
    Object.entries(manifest).map(([assetId, entry]) => {
      const name =
        isRecord(entry) && typeof entry.name === 'string'
          ? entry.name
          : assetId;
      if (!isRecord(entry) || typeof entry.type !== 'string') {
        throw new UnresolvedAssetsError([name]);
      }
      const bundled: BundledManifestEntry = {
        ...entry,
        type: entry.type,
        name,
        source: typeof entry.source === 'string' ? entry.source : undefined,
      };
      return [assetId, bundled];
    }),
  );
};

/**
 * Bundle a protocol from Architect 8's library exactly as it is stored there,
 * with its resources read from that library, into a `.netcanvas` Architect 8
 * (or this app, which offers to upgrade it) can open.
 *
 * The row and its resources are read again, together: Architect 8 may have
 * saved this protocol since the library listed `row`, and a document from one
 * moment with resources from another is not a protocol anyone saved.
 *
 * No finish-stage text check: that requirement belongs to schema 9, and a
 * schema 8 document has no localization for it to read.
 */
export const bundleLegacyProtocol = async (
  row: LegacyStoredProtocolRow,
): Promise<Blob> => {
  const snapshot = await readLegacyProtocolSnapshot(row.id);
  if (!snapshot) {
    throw new Error('The protocol is no longer in Architect 8’s library.');
  }
  const { protocol } = snapshot.row;
  const byAssetId = new Map(
    snapshot.assets.map((asset) => [asset.assetId, asset]),
  );
  return zipProtocol(protocol, readLegacyManifest(protocol), (assetId) =>
    Promise.resolve(fileOf(byAssetId.get(assetId))),
  );
};

// Hand a bundled protocol to the browser as a file download.
const saveNetcanvas = (blob: Blob, protocolName?: string): void => {
  // build local timestamp YYYY-MM-DD_HH-MM
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const timestamp = `${year}-${month}-${day}_${hours}-${minutes}`;

  // Use provided name, or default to "protocol"
  const fileName = `${(protocolName ?? 'protocol').replace(/\s+/g, '_')}-${timestamp}.netcanvas`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

/**
 * Download a protocol from Architect 8's library. Fails with
 * `UnresolvedAssetsError` when a resource cannot be read, like any download.
 */
export const downloadLegacyProtocolAsNetcanvas = async (
  row: LegacyStoredProtocolRow,
): Promise<void> => {
  saveNetcanvas(await bundleLegacyProtocol(row), row.name);
};

export async function downloadProtocolAsNetcanvas(
  protocol: CurrentProtocol,
  protocolName?: string,
  protocolId?: string,
): Promise<void> {
  try {
    saveNetcanvas(
      await bundleStoredProtocol(protocol, protocolId),
      protocolName,
    );
  } catch (error) {
    // Passed through rather than wrapped: the caller describes these to the
    // researcher by naming what is missing, and wrapping would hide the type
    // behind a message no dialog should ever show.
    if (
      error instanceof UnresolvedAssetsError ||
      error instanceof DownloadRefusedError
    ) {
      throw error;
    }
    throw new Error(
      `Failed to download protocol: ${error instanceof Error ? error.message : 'Unknown error'}`,
      { cause: error },
    );
  }
}
