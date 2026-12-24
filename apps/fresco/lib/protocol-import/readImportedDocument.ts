import {
  type CurrentProtocol,
  type ProtocolValidationIssue,
  validateProtocol,
} from '@codaco/protocol-validation';
import {
  type LegacyProtocol,
  validateImportedLegacyProtocol,
} from '~/lib/schema-8/validateImportedProtocol';
import { isLegacySchemaVersion } from '~/lib/schema-8/version';
import { hasFile } from '~/lib/storage/storedFile';

type ImportedDocument = {
  document: CurrentProtocol | LegacyProtocol;
  /** What must be corrected before the protocol can be published. */
  issues: ProtocolValidationIssue[];
};

async function readDocument(protocol: {
  schemaVersion: number;
}): Promise<ImportedDocument | null> {
  if (isLegacySchemaVersion(protocol.schemaVersion)) {
    const legacy = await validateImportedLegacyProtocol(protocol);
    return legacy.success ? { document: legacy.protocol, issues: [] } : null;
  }
  const complete = await validateProtocol(protocol);
  const validated = complete.success
    ? complete
    : await validateProtocol(protocol, { draft: true });
  if (!validated.success || validated.data.schemaVersion !== 9) return null;
  return {
    document: validated.data,
    issues: complete.success ? [] : complete.error.issues,
  };
}

/**
 * Validates a protocol that a browser sent, and that `files` says something
 * about each of its files and nothing about anything else. Gives `null` when
 * the protocol cannot even be a draft. A protocol older than schema 8 cannot
 * be one, because the browser brings it up to schema 8.
 */
export async function readImportedDocument(
  protocol: { schemaVersion: number },
  files: readonly { assetId: string }[],
): Promise<ImportedDocument | null> {
  const read = await readDocument(protocol);
  if (!read) return null;
  const expected = Object.entries(read.document.assetManifest ?? {})
    .filter(([, resource]) => hasFile(resource))
    .map(([assetId]) => assetId);
  const described = new Set(files.map(({ assetId }) => assetId));
  return files.length === expected.length &&
    expected.every((assetId) => described.has(assetId))
    ? read
    : null;
}
