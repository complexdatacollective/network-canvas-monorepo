import { assembledCurrentProtocol } from '@codaco/protocol-builder-core/planning/assembledCurrentProtocol';
import type { VersionedProtocol } from '@codaco/protocol-validation';
import { sectionsOf } from '~/lib/protocol-draft/openDraft';
import { ensureAssetHashes } from '~/lib/protocol/assetHash';
import {
  type ProtocolWithAssets,
  sameProtocol,
} from '~/lib/protocol/sameProtocol';
import { readVersionDocument } from '~/lib/protocol/versionDocument';

/** Wording that Network Canvas supplies is the same whether it is stored or not. */
const asInDraft = (document: VersionedProtocol) =>
  document.schemaVersion === 9
    ? assembledCurrentProtocol(Object.fromEntries(sectionsOf(document)))
    : document;

/** Whether a protocol is the same as a stored version, resources included. */
export async function isSameAsVersion(
  { document, assets }: ProtocolWithAssets,
  versionId: string,
): Promise<boolean> {
  const version = await readVersionDocument(versionId);
  return (
    version.status === 'ok' &&
    version.document.schemaVersion === document.schemaVersion &&
    sameProtocol(
      {
        document: asInDraft(version.document),
        assets: await ensureAssetHashes(version.assets),
      },
      { document: asInDraft(document), assets },
    )
  );
}
