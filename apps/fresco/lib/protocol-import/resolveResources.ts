import { createHash } from 'node:crypto';

import { createId } from '@paralleldrive/cuid2';

import type {
  CurrentProtocol,
  ProtocolValidationIssue,
} from '@codaco/protocol-validation';
import { prisma } from '~/lib/db';
import type { Asset } from '~/lib/db/generated/client';
import { renameResource } from '~/lib/protocol-import/renameResource';
import { ensureAssetHashes } from '~/lib/protocol/assetHash';
import type { ProtocolWithAssets } from '~/lib/protocol/sameProtocol';
import type { LegacyProtocol } from '~/lib/schema-8/validateImportedProtocol';
import { hasFile } from '~/lib/storage/storedFile';

/** A file that comes with a protocol. A missing file has none of these. */
export type FileContents = Readonly<{
  /** `null` when it is not known. */
  sha256: string | null;
  upload?: Readonly<{ key: string; url: string; size: number }>;
}>;

/** A resource of a protocol whose file, or whose API key, is not there. */
export type MissingFile = Readonly<{
  assetId: string;
  name: string;
  type: string;
}>;

/** Why a protocol can be a draft, but cannot be published. */
export type Missing = Readonly<{
  files: readonly MissingFile[];
  issues: readonly ProtocolValidationIssue[];
}>;

export type ResolvedResources = Readonly<{
  document: CurrentProtocol | LegacyProtocol;
  /** What the resources contain, for `sameProtocol`. */
  contents: ProtocolWithAssets['assets'];
  /** Stored already, with the same contents. */
  connect: readonly Asset[];
  create: readonly Asset[];
  /**
   * The ids, as in the file, of what is neither stored nor uploaded, or whose
   * contents are not what is stored under its id.
   */
  notUploaded: readonly string[];
  missing: readonly MissingFile[];
}>;

/**
 * The id of a resource whose own id is stored with other contents. It is always
 * the same for the same contents, so a file is recognised when it is imported
 * again.
 */
const newIdFor = (assetId: string, contents: string) =>
  createHash('sha256')
    .update(`${assetId}:${contents}`)
    .digest('hex')
    .slice(0, 32);

const findStored = async (assetIds: string[]) =>
  new Map(
    (
      await ensureAssetHashes(
        await prisma.asset.findMany({ where: { assetId: { in: assetIds } } }),
      )
    ).map((asset) => [asset.assetId, asset]),
  );

/**
 * Finds out which resources of a protocol are stored already. A resource whose
 * id is stored with other contents gets another id in the document, because a
 * stored resource never changes.
 */
export async function resolveResources(
  imported: CurrentProtocol | LegacyProtocol,
  files: ReadonlyMap<string, FileContents>,
): Promise<ResolvedResources> {
  const manifest = Object.entries(imported.assetManifest ?? {});
  const stored = await findStored(manifest.map(([assetId]) => assetId));

  const resources = manifest.map(([assetId, resource]) => {
    const { type } = resource;
    const value = resource.type === 'apikey' ? resource.value : null;
    const file = files.get(assetId);
    const sha256 = file?.sha256 ?? null;
    const isMissing = hasFile(resource) && !file;
    const hasSameContents = (asset: Asset) =>
      asset.type === type &&
      (value === null
        ? sha256 !== null && asset.sha256 === sha256
        : asset.value === value);
    const newId = () => {
      if (isMissing) return createId();
      const known = value ?? sha256;
      // A file whose contents are not known keeps its id, and is not used.
      return known === null ? assetId : newIdFor(assetId, known);
    };
    const existing = stored.get(assetId);
    return {
      fileId: assetId,
      assetId: !existing || hasSameContents(existing) ? assetId : newId(),
      resource,
      value,
      sha256,
      file,
      isMissing,
      hasSameContents,
    };
  });
  const renamed = resources.filter(({ fileId, assetId }) => fileId !== assetId);
  const storedAgain = await findStored(renamed.map(({ assetId }) => assetId));

  let document = imported;
  for (const { fileId, assetId } of renamed) {
    document = renameResource(document, fileId, assetId);
  }

  const connect: Asset[] = [];
  const create: Asset[] = [];
  const notUploaded: string[] = [];
  const missing: MissingFile[] = [];
  for (const each of resources) {
    const { fileId, assetId, resource, value, sha256, file } = each;
    const { type, name } = resource;
    if (each.isMissing) {
      missing.push({ assetId, name, type });
      continue;
    }
    const existing = (fileId === assetId ? stored : storedAgain).get(assetId);
    if (existing) {
      if (each.hasSameContents(existing)) connect.push(existing);
      else notUploaded.push(fileId);
    } else if (value !== null) {
      create.push({
        // Cannot be equal to the key of a file.
        key: `apikey:${assetId}`,
        assetId,
        name,
        type,
        url: '',
        size: 0,
        value,
        sha256: null,
      });
    } else if (file?.upload && sha256 !== null) {
      create.push({
        ...file.upload,
        assetId,
        name: 'source' in resource ? resource.source : name,
        type,
        value: null,
        sha256,
      });
    } else {
      notUploaded.push(fileId);
    }
  }
  return {
    document,
    contents: resources.map(({ assetId, value, sha256 }) => ({
      assetId,
      key: assetId,
      value,
      sha256,
    })),
    connect,
    create,
    notUploaded,
    missing,
  };
}
