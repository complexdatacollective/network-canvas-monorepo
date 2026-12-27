import {
  bundleProtocol,
  DownloadRefusedError,
  UnresolvedAssetsError,
} from '@codaco/protocol-builder-core/download/bundleProtocol';
import type { DownloadRefusal } from '@codaco/protocol-builder-core/download/downloadRefusal';
import { assembledCurrentProtocol } from '@codaco/protocol-builder-core/planning/assembledCurrentProtocol';
import { prisma } from '~/lib/db';
import { StoredManifestSchema } from '~/lib/protocol/storedManifest';
import { withKeyValues } from '~/lib/protocol/versionDocument';
import { findStoredFile } from '~/lib/storage/readStoredFile';
import { hasFile } from '~/lib/storage/storedFile';

import { planContextOf, readDraft } from './draftStore';

type DraftFile =
  | { status: 'ok'; file: Blob }
  | { status: 'missing' }
  | { status: 'refused'; refusals: DownloadRefusal[] }
  | { status: 'missingFiles'; names: string[] };

/**
 * The `.netcanvas` file of a draft. It contains the values of the protocol's
 * API keys, as every protocol file does.
 */
export async function readDraftFile(lineageId: string): Promise<DraftFile> {
  const draft = await readDraft(lineageId);
  if (!draft) return { status: 'missing' };

  const protocol = assembledCurrentProtocol(planContextOf(draft).documents);
  const assets = await prisma.asset.findMany({
    where: { drafts: { some: { lineageId } } },
  });
  const assetManifest = withKeyValues(
    StoredManifestSchema.parse(protocol.assetManifest ?? {}),
    assets,
  );

  try {
    const file = await bundleProtocol(
      { ...protocol, assetManifest },
      async (assetId) => {
        const asset = assets.find((each) => each.assetId === assetId);
        if (!asset || !hasFile(asset)) return null;
        const contents = await findStoredFile(asset.key);
        return contents && new Blob([contents]);
      },
    );
    return { status: 'ok', file };
  } catch (error) {
    if (error instanceof DownloadRefusedError) {
      return { status: 'refused', refusals: [error.problem] };
    }
    if (error instanceof UnresolvedAssetsError) {
      return { status: 'missingFiles', names: error.assetNames };
    }
    throw error;
  }
}
