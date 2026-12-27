import {
  asStored,
  type Candidate,
  findCandidates,
  findSame,
  findVersionsWithHash,
  type StoredVersion,
} from '~/lib/protocol-import/findSimilar';
import { hashDocument } from '~/lib/protocol-import/hashDocument';
import { readImportedDocument } from '~/lib/protocol-import/readImportedDocument';
import {
  type Missing,
  type MissingFile,
  resolveResources,
} from '~/lib/protocol-import/resolveResources';
import { LEGACY_SCHEMA_VERSION } from '~/lib/schema-8/version';
import {
  type InspectImportRequest,
  inspectImportSchema,
} from '~/schemas/protocol';

/** `filesToUpload` are the ids of the files that Fresco does not have yet. */
export type Inspection =
  /** The protocol cannot even be a draft. */
  | { status: 'invalid' }
  /** A schema 8 protocol cannot be a draft, so it needs all its files. */
  | { status: 'filesMissing'; files: readonly MissingFile[] }
  | ({ status: 'alreadyHere' } & StoredVersion)
  | {
      status: 'resembles';
      candidates: Candidate[];
      /** Fresco stores a schema 8 protocol only once for each content hash. */
      canBeSeparate: boolean;
      filesToUpload: readonly string[];
    }
  | { status: 'new'; filesToUpload: readonly string[] }
  | {
      status: 'draftOnly';
      missing: Missing;
      candidates: Candidate[];
      filesToUpload: readonly string[];
    };

/**
 * Compares a protocol that somebody wants to import with the stored ones. It
 * believes the browser about the contents of the files, and changes nothing:
 * `importProtocol` decides again, from the files themselves.
 */
export async function inspectImport(
  request: InspectImportRequest,
): Promise<Inspection> {
  const parsed = inspectImportSchema.safeParse(request);
  if (!parsed.success) return { status: 'invalid' };
  const { protocol, files } = parsed.data;
  const read = await readImportedDocument(protocol, files);
  if (!read) return { status: 'invalid' };

  const { document, contents, missing, notUploaded } = await resolveResources(
    read.document,
    new Map(
      files.flatMap((file) =>
        'missing' in file ? [] : [[file.assetId, { sha256: file.sha256 }]],
      ),
    ),
  );
  const isLegacy = document.schemaVersion === LEGACY_SCHEMA_VERSION;
  if (isLegacy && missing.length > 0) {
    return { status: 'filesMissing', files: missing };
  }

  const hash = hashDocument(document);
  const sameHash = await findVersionsWithHash(hash);
  const isComplete = missing.length === 0 && read.issues.length === 0;
  const same =
    isComplete &&
    (await findSame(
      { document: asStored(document), assets: contents },
      sameHash,
    ));
  if (same) return { status: 'alreadyHere', ...same };

  // Another file under the same id also makes two protocols resemble another.
  const candidates = await findCandidates(
    document.name,
    [hash, hashDocument(read.document)],
    [
      ...contents,
      ...Object.keys(read.document.assetManifest ?? {}).map((assetId) => ({
        assetId,
        sha256: null,
      })),
    ],
  );
  const filesToUpload = notUploaded;
  if (!isComplete) {
    const { issues } = read;
    return {
      status: 'draftOnly',
      missing: { files: missing, issues },
      candidates,
      filesToUpload,
    };
  }
  return candidates.length > 0
    ? {
        status: 'resembles',
        candidates,
        canBeSeparate: !isLegacy || sameHash.length === 0,
        filesToUpload,
      }
    : { status: 'new', filesToUpload };
}
