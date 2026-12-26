import { useCallback, useRef } from 'react';

import type { PreviewPayload } from '@codaco/protocol-builder/preview/messages';
import { PreviewSession } from '@codaco/protocol-builder/preview/PreviewSession';
import { assetKey } from '~/utils/assetDB';
import { getAssetById } from '~/utils/assetUtils';
import { hydrateMemoryAsset } from '~/utils/inMemoryAssetStore';
import { reportError } from '~/utils/reportError';

import { isArchitectPreviewPayload } from './architectPreviewPayload';

const reportPreviewError = (error: unknown, context: string) => {
  reportError(error, { operation: context });
};

export function PreviewHost() {
  const protocolId = useRef<string | null>(null);

  const receivePayload = useCallback((payload: PreviewPayload) => {
    if (!isArchitectPreviewPayload(payload)) return;
    protocolId.current = payload.protocolId;
    // Hydrate this realm's in-memory fallback before anything asks for an asset,
    // so getAssetById resolves Safari-private assets the editor ferried here
    // (IndexedDB assets resolve directly). The key must match getAssetById's
    // compound lookup key.
    for (const asset of payload.memoryAssets) {
      hydrateMemoryAsset({
        id: assetKey(payload.protocolId, asset.assetId),
        assetId: asset.assetId,
        protocolId: payload.protocolId,
        name: asset.name,
        data: asset.data,
      });
    }
  }, []);

  const readBlob = useCallback(async (assetId: string) => {
    if (protocolId.current === null) return null;
    const asset = await getAssetById(assetId, protocolId.current);
    return asset?.data instanceof Blob ? asset.data : null;
  }, []);

  return (
    <PreviewSession
      readBlob={readBlob}
      appName="Architect"
      reportError={reportPreviewError}
      onReady={receivePayload}
    />
  );
}
