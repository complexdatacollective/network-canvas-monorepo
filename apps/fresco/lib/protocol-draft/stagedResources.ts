import { createHash } from 'node:crypto';

import { Effect } from 'effect';

import type { ResourceContentKindSchema } from '@codaco/protocol-builder-core/contract/schemas';
import { createProtocolObjectId } from '@codaco/protocol-validation';
import { prisma, type TransactionClient } from '~/lib/db';
import type { StagedResource as StagedRow } from '~/lib/db/generated/client';
import type { Person } from '~/lib/protocol-draft/types';
import { withLineageLock } from '~/lib/protocol/lineageLock';
import { createFileUrlBuilder } from '~/lib/storage/fileUrl';
import { getStorageLayer } from '~/lib/storage/layers/StorageLayer';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';
import {
  claimUploads,
  expireUploads,
  secureUploads,
} from '~/lib/storage/unreferencedFiles';

/**
 * One dialog in which resources are chosen, in one tab. A resource can be seen,
 * discarded and used only by the dialog in which it was chosen.
 */
export type Edit = Pick<Person, 'userId' | 'tabId'> &
  Readonly<{ lineageId: string; editId: string }>;

/** A chosen resource. The value of an API key is left out on purpose. */
export type StagedResource = Omit<StagedRow, 'value'>;

const ofEdit = ({ lineageId, userId, tabId, editId }: Edit) => ({
  lineageId,
  userId,
  tabId,
  editId,
});

export const listStaged = (
  edit: Edit,
  client: TransactionClient = prisma,
): Promise<StagedResource[]> =>
  client.stagedResource.findMany({
    where: ofEdit(edit),
    omit: { value: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

/** The resource that this request staged, or stages now. */
async function stageOnce(
  data: Omit<StagedRow, 'id' | 'createdAt'>,
): Promise<StagedResource | null> {
  await prisma.stagedResource.createMany({
    data: { ...data, id: createProtocolObjectId() },
    skipDuplicates: true,
  });
  return prisma.stagedResource.findUnique({
    where: {
      lineageId_userId_tabId_editId_type_requestId: {
        ...ofEdit(data),
        type: data.type,
        requestId: data.requestId,
      },
    },
    omit: { value: true },
  });
}

/** The contents of a file in the current storage, or `null` without them. */
export async function readStoredFile(key: string): Promise<Uint8Array | null> {
  const storageLayer = await getStorageLayer();
  return Effect.gen(function* () {
    const assetStorage = yield* AssetStorage;
    return yield* assetStorage.readAsset(key);
  }).pipe(
    Effect.catchTag('AssetStorageError', () => Effect.succeed(null)),
    Effect.provide(storageLayer),
    Effect.runPromise,
  );
}

const extensionOf = (fileName: string) => {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(dot).toLowerCase() : '';
};

/**
 * Stages a file that the browser has already sent to storage. Its `source` is
 * made from its contents, because two files can have the same name.
 */
export async function stageUpload({
  key: uploadedKey,
  source,
  ...request
}: Edit &
  Readonly<{
    requestId: string;
    key: string;
    type: typeof ResourceContentKindSchema.Type;
    name: string;
    source: string;
    contentType: string;
  }>): Promise<
  | { status: 'staged'; resource: StagedResource }
  | { status: 'notUploaded' | 'empty' | 'unavailable' }
> {
  const upload = await prisma.unreferencedFile.findUnique({
    where: { key: uploadedKey, claimedAt: null },
    select: { key: true },
  });
  if (!upload) return { status: 'notUploaded' };
  const key = (await secureUploads([uploadedKey])).get(uploadedKey);
  const contents = key === undefined ? null : await readStoredFile(key);
  if (key === undefined || !contents) return { status: 'unavailable' };
  if (contents.byteLength === 0) return { status: 'empty' };

  const sha256 = createHash('sha256').update(contents).digest('hex');
  const fileUrl = await createFileUrlBuilder();
  const resource = await stageOnce({
    ...request,
    key,
    url: fileUrl(key),
    source: `${sha256}${extensionOf(source)}`,
    size: contents.byteLength,
    sha256,
    value: null,
  });
  // Another request has staged the same upload.
  return resource ? { status: 'staged', resource } : { status: 'notUploaded' };
}

export async function stageKey(
  request: Edit & Readonly<{ requestId: string; name: string; value: string }>,
): Promise<StagedResource> {
  const resource = await stageOnce({
    ...request,
    type: 'apikey',
    key: null,
    url: null,
    source: null,
    contentType: null,
    size: null,
    sha256: null,
  });
  if (!resource) throw new Error('The API key was discarded meanwhile');
  return resource;
}

/** Discards one resource, or all of the edit, and says how many there were. */
export async function discardStaged(
  edit: Edit,
  resourceId?: string,
): Promise<number> {
  // A write that uses the resources has the lineage lock too.
  const discarded = await withLineageLock(edit.lineageId, async (tx) => {
    const rows = await tx.stagedResource.findMany({
      where: { ...ofEdit(edit), id: resourceId },
      select: { id: true, key: true },
    });
    await tx.stagedResource.deleteMany({
      where: { id: { in: rows.map(({ id }) => id) } },
    });
    return rows;
  });
  if (discarded.length === 0) return 0;
  await expireUploads(discarded.flatMap(({ key }) => key ?? []));
  return discarded.length;
}

type Chosen =
  | { status: 'ok'; resources: StagedResource[] }
  | { status: 'missing'; resourceId: string };

/**
 * The resources that a write names, in that order. Nothing can delete them
 * until the transaction of the write ends.
 */
export async function readChosen(
  tx: TransactionClient,
  edit: Edit,
  resourceIds: readonly string[],
): Promise<Chosen> {
  await tx.$queryRaw`
    SELECT id FROM "StagedResource"
    WHERE id = ANY(${[...resourceIds]}::text[])
    FOR UPDATE`;
  const staged = new Map(
    (await listStaged(edit, tx)).map((resource) => [resource.id, resource]),
  );
  const resources: StagedResource[] = [];
  for (const resourceId of new Set(resourceIds)) {
    const resource = staged.get(resourceId);
    if (!resource) return { status: 'missing', resourceId };
    resources.push(resource);
  }
  return { status: 'ok', resources };
}

/** What the asset manifest says about each resource, without any API key. */
export const manifestEntriesOf = (resources: readonly StagedResource[]) =>
  Object.fromEntries(
    resources.map(({ id, type, name, source }) => [
      id,
      { type, name, ...(source === null ? {} : { source }) },
    ]),
  );

/**
 * Turns staged resources into assets, and gives the keys of these. Call it in
 * the transaction of the write that uses them. It writes nothing when a file
 * has been deleted, or is about to be.
 */
export async function makeAssets(
  tx: TransactionClient,
  resources: readonly StagedResource[],
): Promise<
  { status: 'ok'; keys: string[] } | { status: 'missing'; resourceId: string }
> {
  const claimed = await claimUploads(
    tx,
    resources.flatMap(({ key }) => key ?? []),
  );
  if (claimed.status === 'expired') {
    const gone = resources.find(
      ({ key }) => key !== null && claimed.keys.includes(key),
    );
    return { status: 'missing', resourceId: gone?.id ?? '' };
  }

  const ids = resources.map(({ id }) => id);
  const rows = await tx.stagedResource.findMany({ where: { id: { in: ids } } });
  await tx.asset.createMany({
    data: rows.map(({ id, type, name, key, url, source, size, ...row }) => ({
      key: key ?? id,
      assetId: id,
      type,
      name: source ?? name,
      url: url ?? '',
      size: size ?? 0,
      sha256: row.sha256,
      value: row.value,
    })),
  });
  await tx.stagedResource.deleteMany({ where: { id: { in: ids } } });
  return { status: 'ok', keys: rows.map(({ id, key }) => key ?? id) };
}
