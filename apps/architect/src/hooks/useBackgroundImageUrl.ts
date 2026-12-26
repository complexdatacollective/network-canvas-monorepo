import { skipToken, useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

import { getActiveProtocolScope } from '~/utils/activeProtocolScope';
import {
  getAssetById,
  getAssetStoreVersion,
  subscribeToAssetStore,
} from '~/utils/assetUtils';
import { backgroundImageDataUrl } from '~/utils/backgroundImageDataUrl';

const QUERY_ROOT = 'architect-background-image';

const readBackgroundImage = async (scope: string, assetId: string) => {
  const stored = await getAssetById(assetId, scope);
  if (stored === undefined) {
    throw new Error(`the background image ${assetId} is not stored`);
  }
  return backgroundImageDataUrl(stored);
};

/**
 * The background image of a stage's illustration as a data URL, or undefined
 * while it is read and when it is missing or cannot be read.
 *
 * Each image is read once per version of the open protocol's asset store.
 * While a newer version is read the earlier picture is kept, so that it does
 * not flicker.
 */
export function useBackgroundImageUrl(assetId: string): string | undefined {
  const version = useSyncExternalStore(
    subscribeToAssetStore,
    getAssetStoreVersion,
  );
  const scope = getActiveProtocolScope();

  const { data } = useQuery({
    queryKey: [QUERY_ROOT, scope, assetId, version],
    queryFn:
      scope === null ? skipToken : () => readBackgroundImage(scope, assetId),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
    // Read from IndexedDB, so it runs offline too.
    networkMode: 'always',
    placeholderData: (previous: string | undefined, previousQuery) =>
      previousQuery?.queryKey[1] === scope &&
      previousQuery.queryKey[2] === assetId
        ? previous
        : undefined,
  });

  return data;
}
