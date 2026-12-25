import {
  type VersionedProtocol,
  VersionedProtocolSchema,
} from '@codaco/protocol-validation';
import { prisma, type TransactionClient } from '~/lib/db';
import type { Asset } from '~/lib/db/generated/client';
import { isSameAsVersion } from '~/lib/protocol-draft/isSameAsVersion';
import {
  displayNameOf,
  groupByLineage,
  lineageIdOf,
  versionNumberOf,
} from '~/lib/protocol/lineage';
import type { ProtocolWithAssets } from '~/lib/protocol/sameProtocol';

export type StoredVersion = Readonly<{
  lineageId: string;
  versionNumber: number;
  name: string;
}>;

export type Candidate = Readonly<{
  lineageId: string;
  name: string;
  /** `null` for a protocol that was never published. */
  liveVersion: number | null;
  reasons: ('hash' | 'name' | 'resources')[];
}>;

/** A protocol as Fresco reads it from the database, for a comparison. */
export const asStored = (document: unknown): VersionedProtocol =>
  VersionedProtocolSchema.parse(document);

export const findVersionsWithHash = async (
  hash: string,
  client: TransactionClient = prisma,
) =>
  (
    await client.protocol.findMany({
      where: { hash },
      select: { id: true },
      orderBy: { importedAt: 'asc' },
    })
  ).map(({ id }) => id);

/** The first of the versions that is the same as the protocol. */
export async function findSame(
  protocol: ProtocolWithAssets,
  versionIds: readonly string[],
): Promise<StoredVersion | null> {
  for (const id of versionIds) {
    if (!(await isSameAsVersion(protocol, id))) continue;
    const version = await prisma.protocol.findUnique({ where: { id } });
    if (!version) continue;
    return {
      lineageId: lineageIdOf(version),
      versionNumber: versionNumberOf(version),
      name: displayNameOf(version),
    };
  }
  return null;
}

const withoutExtension = (name: string) => name.replace(/\.netcanvas$/i, '');

/**
 * The protocols that a protocol could be the next version of, those with the
 * same content hash first.
 */
export async function findCandidates(
  name: string,
  hashes: readonly string[],
  assets: readonly Pick<Asset, 'assetId' | 'sha256'>[],
): Promise<Candidate[]> {
  // Many protocols can use one API key, so only its id is compared.
  const assetIds = new Set(assets.map(({ assetId }) => assetId));
  const contents = new Set(assets.flatMap(({ sha256 }) => sha256 ?? []));
  const resources = { select: { assetId: true, sha256: true } } as const;
  const [versions, drafts] = await Promise.all([
    prisma.protocol.findMany({
      select: {
        id: true,
        lineageId: true,
        versionNumber: true,
        liveSince: true,
        importedAt: true,
        name: true,
        ownName: true,
        hash: true,
        assets: resources,
      },
    }),
    prisma.protocolDraft.findMany({
      where: { name: { not: null } },
      select: { lineageId: true, name: true, assets: resources },
    }),
  ]);
  const draftOf = new Map(drafts.map((draft) => [draft.lineageId, draft]));
  const lineages = groupByLineage(versions);
  const published = new Set(lineages.map(({ lineageId }) => lineageId));

  const protocols = [
    ...lineages.map(({ lineageId, live, versions: all }) => ({
      lineageId,
      name: withoutExtension(displayNameOf(live)),
      liveVersion: versionNumberOf(live),
      hashes: all.map((version) => version.hash),
      assets: [...all, draftOf.get(lineageId)].flatMap(
        (source) => source?.assets ?? [],
      ),
    })),
    ...drafts
      .filter(({ lineageId }) => !published.has(lineageId))
      .map((draft) => ({
        lineageId: draft.lineageId,
        name: draft.name ?? '',
        liveVersion: null,
        hashes: [],
        assets: draft.assets,
      })),
  ];
  return protocols
    .map((protocol): Candidate => ({
      lineageId: protocol.lineageId,
      name: protocol.name,
      liveVersion: protocol.liveVersion,
      reasons: [
        ...(protocol.hashes.some((hash) => hashes.includes(hash))
          ? ['hash' as const]
          : []),
        ...(protocol.name === name ? ['name' as const] : []),
        ...(protocol.assets.some(
          (asset) =>
            assetIds.has(asset.assetId) ||
            (asset.sha256 !== null && contents.has(asset.sha256)),
        )
          ? ['resources' as const]
          : []),
      ],
    }))
    .filter(({ reasons }) => reasons.length > 0)
    .toSorted(
      (a, b) =>
        Number(b.reasons.includes('hash')) -
          Number(a.reasons.includes('hash')) ||
        b.reasons.length - a.reasons.length,
    );
}
