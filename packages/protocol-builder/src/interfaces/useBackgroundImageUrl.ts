import { QueryClient, skipToken, useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

import type { ProtocolEditorHost } from '../host/editorHost.ts';
import { backgroundImageDataUrl } from './backgroundImageDataUrl.ts';

/**
 * Shared by every picture on every page, because the pages of an editor have
 * no query client of their own.
 */
const pictureCache = new QueryClient();

/**
 * The background image of a stage's illustration as a data URL, or undefined
 * while it is read and when it is missing or cannot be read.
 *
 * Each image is read once, however many stages show it. A file that is
 * supplied or replaced under the same id is read again.
 */
export function useBackgroundImageUrl(
  { protocol, resources, reportError }: ProtocolEditorHost,
  assetId: string,
): string | undefined {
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
  const source = useSyncExternalStore(
    protocol.subscribe,
    readSource,
    readSource,
  );
  const readMissing = () => resources.missing.getSnapshot().has(assetId);
  const isMissing = useSyncExternalStore(
    resources.missing.subscribe,
    readMissing,
    readMissing,
  );

  const { data } = useQuery(
    {
      queryKey: ['background image', protocolId, assetId, source, isMissing],
      queryFn:
        source === undefined || isMissing
          ? skipToken
          : async () => {
              try {
                const file = await resources.readBlob(assetId);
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
