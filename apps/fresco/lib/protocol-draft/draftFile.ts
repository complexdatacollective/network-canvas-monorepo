import {
  bundleProtocol,
  DownloadRefusedError,
  UnresolvedAssetsError,
} from '@codaco/protocol-builder-core/download/bundleProtocol';
import type { DownloadRefusal } from '@codaco/protocol-builder-core/download/downloadRefusal';
import { assembledCurrentProtocol } from '@codaco/protocol-builder-core/planning/assembledCurrentProtocol';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { prisma } from '~/lib/db';
import { StoredManifestSchema } from '~/lib/protocol/storedManifest';
import { hasFile } from '~/lib/storage/storedFile';

import { planContextOf, readDraft } from './draftStore';
import { readStoredFile } from './stagedResources';

type DraftFile =
  | { status: 'ok'; file: Blob }
  | { status: 'missing' }
  | { status: 'refused'; refusals: DownloadRefusal[] }
  | { status: 'missingFiles'; names: string[] };

type Manifest = NonNullable<CurrentProtocol['assetManifest']>;

/**
 * The `.netcanvas` file of a draft. It contains the values of the protocol's
 * API keys, as every protocol file does.
 */
export async function readDraftFile(lineageId: string): Promise<DraftFile> {
  const draft = await readDraft(lineageId);
  if (!draft) return { status: 'missing' };

  const protocol = assembledCurrentProtocol(planContextOf(draft).documents);
  const stored = new Map(
    (
      await prisma.asset.findMany({
        where: { drafts: { some: { lineageId } } },
      })
    ).map((asset) => [asset.assetId, asset]),
  );
  const assetManifest: Manifest = Object.fromEntries(
    Object.entries(
      StoredManifestSchema.parse(protocol.assetManifest ?? {}),
    ).map(([assetId, entry]) => [
      assetId,
      entry.type === 'apikey'
        ? { ...entry, value: stored.get(assetId)?.value ?? '' }
        : entry,
    ]),
  );

  try {
    const file = await bundleProtocol(
      { ...protocol, assetManifest },
      async (assetId) => {
        const asset = stored.get(assetId);
        if (!asset || !hasFile(asset)) return null;
        const contents = await readStoredFile(asset.key);
        return contents && new Blob([new Uint8Array(contents)]);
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
