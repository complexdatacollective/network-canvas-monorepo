// The data files that a protocol's stages read, downloaded from REDCap for
// the migration to schema 9, which maps their columns. Shared by the
// interview host (prepareProtocol.ts) and Architect in REDCap (openFile.ts).
import {
  dataFileAssetIds,
  type ExtractedAsset,
} from '@codaco/protocol-validation';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A data file of the protocol that REDCap has, but that could not be
 * downloaded: the request failed, or REDCap answered with an error. Unlike a
 * file that the protocol does not include, which the migration refuses, this
 * may succeed when the page is loaded again.
 */
class DataFileDownloadError extends Error {
  readonly assetId: string;

  constructor(file: string, assetId: string, reason: string, cause?: unknown) {
    super(
      `The data file "${file}" could not be downloaded from REDCap (${reason}), so the protocol cannot be migrated to the current version. Check the connection, then load the page again.`,
      cause === undefined ? undefined : { cause },
    );
    this.name = 'DataFileDownloadError';
    this.assetId = assetId;
  }
}

/** The name of the asset `id` in the protocol's manifest, or else its id. */
const fileNameOf = (document: unknown, id: string): string => {
  const manifest = isRecord(document) ? document.assetManifest : undefined;
  const entry =
    isRecord(manifest) && Object.hasOwn(manifest, id)
      ? manifest[id]
      : undefined;
  return isRecord(entry) && typeof entry.name === 'string' ? entry.name : id;
};

/**
 * The data files that the stages of `document` read, downloaded from their
 * addresses on REDCap's server (`links`, by resource id), for the migration
 * (`collectDataFileColumns`).
 *
 * A file that has no address is not among the protocol's resources, so it is
 * left out and the migration refuses the protocol. A file that has an address
 * but cannot be downloaded rejects with a `DataFileDownloadError`, rather than
 * being reported as a file that the protocol does not include.
 */
export async function fetchDataFiles(
  document: unknown,
  links: Readonly<Record<string, Readonly<{ url: string }>>>,
): Promise<ExtractedAsset[]> {
  const fetched = await Promise.all(
    dataFileAssetIds(document).map(async (id): Promise<ExtractedAsset[]> => {
      const link = Object.hasOwn(links, id) ? links[id] : undefined;
      if (link === undefined) return [];
      const file = fileNameOf(document, id);
      let data: Blob;
      try {
        const response = await fetch(link.url, { credentials: 'same-origin' });
        if (!response.ok) {
          throw new DataFileDownloadError(
            file,
            id,
            `HTTP ${String(response.status)}`,
          );
        }
        data = await response.blob();
      } catch (error) {
        if (error instanceof DataFileDownloadError) throw error;
        throw new DataFileDownloadError(file, id, 'the request failed', error);
      }
      return [{ id, name: file, data }];
    }),
  );
  return fetched.flat();
}
