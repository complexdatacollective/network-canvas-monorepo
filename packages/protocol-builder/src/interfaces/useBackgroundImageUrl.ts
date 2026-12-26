import { QueryClient, skipToken, useQuery } from '@tanstack/react-query';
import { Redacted } from 'effect';
import { useSyncExternalStore } from 'react';

import type { ProtocolEditorHost } from '../host/editorHost.ts';
import { useOpenEditId, useStagedResourceList } from '../resources/client.tsx';
import { backgroundImageDataUrl } from './backgroundImageDataUrl.ts';

/**
 * Shared by every picture on every page, because the pages of an editor have
 * no query client of their own.
 */
const pictureCache = new QueryClient();

/** Reads a file that the open edit has imported and not yet saved. */
async function readImportedBlob(
  { adapter }: ProtocolEditorHost,
  protocolId: string,
  editId: string,
  resourceId: string,
): Promise<Blob> {
  const preview = await adapter.rpcCall('ResourcesPreview', {
    protocolId,
    editId,
    resourceId,
  });
  if (preview.status !== 'ok') {
    throw new Error('the imported image has no preview');
  }
  const response = await fetch(Redacted.value(preview.data.url));
  if (!response.ok) throw new Error('the imported image could not be read');
  return response.blob();
}

/**
 * The background image of a stage's illustration as a data URL, or undefined
 * while it is read and when it is missing or cannot be read.
 *
 * Each image is read once, however many stages show it. A file that is
 * supplied or replaced under the same id is read again. Inside an open edit, an
 * image that it has imported and not yet saved is read too.
 */
export function useBackgroundImageUrl(
  host: ProtocolEditorHost,
  assetId: string,
): string | undefined {
  const { protocol, resources, reportError } = host;
  const readProtocolId = () => protocol.getSnapshot().protocolId;
  const protocolId = useSyncExternalStore(
    protocol.subscribe,
    readProtocolId,
    readProtocolId,
  );
  const readSource = () => {
    const { assetManifest = {} } = protocol.getSnapshot().protocol;
    const asset = Object.hasOwn(assetManifest, assetId)
      ? assetManifest[assetId]
      : undefined;
    return asset?.type === 'image' ? asset.source : undefined;
  };
  const storedSource = useSyncExternalStore(
    protocol.subscribe,
    readSource,
    readSource,
  );
  const editId = useOpenEditId();
  const imported = useStagedResourceList().find(
    ({ id, kind }) => id === assetId && kind === 'image',
  );
  // Architect stores a file as soon as it is imported. Fresco stores it when
  // the stage is saved, and until then only the edit can read it.
  const isImported = storedSource === undefined && imported !== undefined;
  const importedBy = isImported ? editId : undefined;
  const source = isImported
    ? Redacted.value(imported.source ?? imported.name)
    : storedSource;
  const readMissing = () => resources.missing.getSnapshot().has(assetId);
  const isMissing = useSyncExternalStore(
    resources.missing.subscribe,
    readMissing,
    readMissing,
  );

  const { data } = useQuery(
    {
      queryKey: [
        'background image',
        protocolId,
        assetId,
        source,
        isMissing,
        importedBy,
      ],
      queryFn:
        source === undefined || isMissing
          ? skipToken
          : async () => {
              try {
                const file =
                  importedBy === undefined
                    ? await resources.readBlob(assetId)
                    : await readImportedBlob(
                        host,
                        protocolId,
                        importedBy,
                        assetId,
                      );
                return file && (await backgroundImageDataUrl(file, source));
              } catch (error) {
                reportError(error, 'readResource');
                throw error;
              }
            },
      // No file can mean that it is not yet known to be missing, so it is read
      // again once the file is supplied.
      staleTime: ({ state }) =>
        state.data === null ? 0 : Number.POSITIVE_INFINITY,
      retry: false,
      // Architect reads the file from the browser, so it runs offline too.
      networkMode: 'always',
    },
    pictureCache,
  );

  return data ?? undefined;
}
