import { useCallback, useEffect, useRef } from 'react';

import {
  type AssetRequestHandler,
  type AssetUrlOwner,
  createAssetUrlOwner,
} from '@codaco/interview/contract';

import type { EditorResources } from '../host/editorHost.ts';

// The preview shows one generation of one protocol: assets cannot be replaced
// underneath it, because re-opening the preview mounts a new host with a new
// owner. So every request is the same generation, and a cached URL always
// satisfies it.
const PREVIEW_GENERATION = 'preview';

export function useAssetResolver(
  readBlob: EditorResources['readBlob'],
): AssetRequestHandler {
  // One owner per mount, so unmounting revokes exactly what this preview
  // minted and nothing else — see the cleanup below.
  const ownerRef = useRef<AssetUrlOwner | null>(null);

  useEffect(() => {
    // A remount (a genuine one, which StrictMode also simulates) needs a live
    // owner, because the previous run's cleanup latched the old one closed.
    // Minting the replacement here and not in the cleanup is deliberate: after
    // a real unmount the handler can still be held by detached code, and it
    // must refuse those calls rather than mint a URL with no owner. The
    // preview entry mounts this once, without StrictMode, so in shipped code
    // the cleanup is terminal.
    const existing = ownerRef.current;
    const owner =
      existing !== null && !existing.closed ? existing : createAssetUrlOwner();
    ownerRef.current = owner;

    return () => {
      // Revokes every URL this mount minted, cancels the reads still running,
      // and refuses everything afterwards.
      owner.release();
    };
  }, []);

  return useCallback(
    async (assetId: string) => {
      // Non-null from the first effect onwards. A request that beats the
      // effect (a child's own effect runs first) creates the owner the effect
      // then adopts; a request that arrives after teardown finds the closed
      // owner still in place and is refused by it, never re-armed.
      ownerRef.current ??= createAssetUrlOwner();

      return ownerRef.current.resolve({
        key: assetId,
        scope: PREVIEW_GENERATION,
        read: async () => {
          const blob = await readBlob(assetId);
          if (blob === null) throw new Error(`No file for asset ${assetId}`);
          return blob;
        },
        // Callers already treat a rejection as "asset unavailable".
        unavailable: () =>
          new Error(`Preview closed before asset ${assetId} finished loading`),
      });
    },
    [readBlob],
  );
}
