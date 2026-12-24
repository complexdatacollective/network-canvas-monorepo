import { validateImportedProtocol } from '~/lib/protocol/validateImportedProtocol';
import { validateImportedLegacyProtocol } from '~/lib/schema-8/validateImportedProtocol';
import { isLegacySchemaVersion } from '~/lib/schema-8/version';
import { hasFile } from '~/lib/storage/storedFile';
import { type ProtocolInsert, protocolInsertSchema } from '~/schemas/protocol';

/**
 * The resources must be exactly those that the protocol names. An API key is
 * stored without claiming a file, so a file must not be passed off as one.
 */
function matchesManifest({
  protocol,
  newAssets,
  existingAssetIds,
}: ProtocolInsert) {
  const manifest = new Map(Object.entries(protocol.assetManifest ?? {}));
  const ids = [...newAssets.map(({ assetId }) => assetId), ...existingAssetIds];
  return (
    ids.length === manifest.size &&
    new Set(ids).size === ids.length &&
    ids.every((id) => manifest.has(id)) &&
    newAssets.every(
      ({ assetId, key, type }) =>
        manifest.get(assetId)?.type === type &&
        (hasFile({ type }) || key === assetId),
    )
  );
}

/**
 * Checks what a browser sent to `insertProtocol`, whose declared type nothing
 * enforces. Returns null when Fresco would not have sent it. A protocol older
 * than schema 8 is refused, because the browser brings it up to schema 8.
 */
export async function parseProtocolInsert(
  input: unknown,
): Promise<ProtocolInsert | null> {
  const parsed = protocolInsertSchema.safeParse(input);
  if (!parsed.success) return null;

  const validated = isLegacySchemaVersion(parsed.data.protocol.schemaVersion)
    ? await validateImportedLegacyProtocol(parsed.data.protocol)
    : await validateImportedProtocol(parsed.data.protocol);
  if (!validated.success) return null;

  const insert = { ...parsed.data, protocol: validated.protocol };
  return matchesManifest(insert) ? insert : null;
}
