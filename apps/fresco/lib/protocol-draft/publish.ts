import { createId } from '@paralleldrive/cuid2';
import { z } from 'zod/mini';

import { assembledCurrentProtocol } from '@codaco/protocol-builder-core/planning/assembledCurrentProtocol';
import {
  type CurrentProtocol,
  hashProtocol,
  type ProtocolValidationIssue,
  validateProtocol,
} from '@codaco/protocol-validation';
import { prisma } from '~/lib/db';
import {
  type Draft,
  type NotWritten,
  planContextOf,
  readDraft,
  store,
  type WriteRequest,
  writeOnce,
} from '~/lib/protocol-draft/draftStore';
import { sectionsOf } from '~/lib/protocol-draft/openDraft';
import { ensureAssetHashes } from '~/lib/protocol/assetHash';
import { insertVersion } from '~/lib/protocol/insertVersion';
import { lineageWhere, versionNumberOf } from '~/lib/protocol/lineage';
import { fillInRoot } from '~/lib/protocol/lineageLock';
import { resolveLiveVersion } from '~/lib/protocol/liveVersion';
import {
  type ProtocolWithAssets,
  sameProtocol,
} from '~/lib/protocol/sameProtocol';
import { type ShapeChange, shapeChanges } from '~/lib/protocol/shapeChanges';
import { StoredManifestSchema } from '~/lib/protocol/storedManifest';
import {
  readVersionDocument,
  withKeyValues,
} from '~/lib/protocol/versionDocument';
import { hasFile } from '~/lib/storage/storedFile';

/** A resource whose file, or whose API key, is not there. */
type MissingFile = Readonly<{ assetId: string; name: string; type: string }>;

export type PublishReview = Readonly<{
  /** What `publishDraft` is given, so that nothing else is published. */
  sequence: bigint;
  nextVersion: number;
  /** What the draft would replace, or `null` for the first version. */
  live: Readonly<{ versionId: string; versionNumber: number }> | null;
  /** The version that the draft started from. */
  based: Readonly<{ versionId: string; versionNumber: number }> | null;
  basedOnOlderThanLive: boolean;
  unchanged: boolean;
  /** Each of them blocks the publication. */
  issues: readonly ProtocolValidationIssue[];
  /** Each of them blocks the publication. */
  missingFiles: readonly MissingFile[];
  /** What the live version collects and the draft does not. */
  dataChanges: readonly ShapeChange[];
  /** The interviews of the published versions, which keep their version. */
  staying: readonly Readonly<{
    versionNumber: number;
    inProgress: number;
    completed: number;
  }>[];
}>;

/** The draft as a whole, and what keeps it from being published. */
type Prepared = Readonly<{
  sequence: bigint;
  document: CurrentProtocol;
  assets: readonly string[];
  unchanged: boolean;
  issues: readonly ProtocolValidationIssue[];
  missingFiles: readonly MissingFile[];
}>;

const asInDraft = ({ document, assets }: ProtocolWithAssets) =>
  document.schemaVersion === 9
    ? {
        document: assembledCurrentProtocol(
          Object.fromEntries(sectionsOf(document)),
        ),
        assets,
      }
    : null;

/** Whether the draft is the same as the version, in everything it contains. */
async function isSameAsVersion(
  draft: ProtocolWithAssets,
  versionId: string,
): Promise<boolean> {
  const version = await readVersionDocument(versionId);
  if (version.status !== 'ok') return false;
  const [before, after] = [asInDraft(version), asInDraft(draft)];
  if (!before || !after) return false;
  const assets = await ensureAssetHashes(version.assets);
  return sameProtocol({ ...before, assets }, after);
}

async function prepare(draft: Draft): Promise<Prepared> {
  const { lineageId, sequence, baseVersionId } = draft;
  const assembled = assembledCurrentProtocol(planContextOf(draft).documents);
  const manifest = StoredManifestSchema.parse(assembled.assetManifest ?? {});
  const assets = await ensureAssetHashes(
    await prisma.asset.findMany({
      where: {
        drafts: { some: { lineageId } },
        assetId: { in: Object.keys(manifest) },
      },
    }),
  );
  const missingFiles = Object.entries(manifest)
    .filter(([assetId]) => {
      const asset = assets.find((each) => each.assetId === assetId);
      return !asset || !(hasFile(asset) ? asset.sha256 : asset.value);
    })
    .map(([assetId, { name, type }]) => ({ assetId, name, type }));

  const validated = await validateProtocol({
    ...assembled,
    assetManifest: withKeyValues(manifest, assets),
  });
  const document =
    validated.success && validated.data.schemaVersion === 9
      ? validated.data
      : assembled;

  const live = await resolveLiveVersion(lineageId);
  let unchanged = false;
  for (const versionId of new Set([baseVersionId, live?.id ?? null])) {
    unchanged ||=
      versionId !== null &&
      (await isSameAsVersion({ document, assets }, versionId));
  }
  return {
    sequence,
    document,
    assets: assets.map(({ key }) => key),
    unchanged,
    issues: validated.success ? [] : validated.error.issues,
    missingFiles,
  };
}

type VersionRow = {
  id: string;
  versionNumber: number;
  inProgress: number;
  completed: number;
};

/** What a publication would do. `null` when the protocol has no draft. */
export async function reviewDraft(
  lineageId: string,
): Promise<PublishReview | null> {
  const draft = await readDraft(lineageId);
  if (!draft) return null;
  const { sequence, document, unchanged, issues, missingFiles } =
    await prepare(draft);

  const versions = await prisma.$queryRaw<VersionRow[]>`
    SELECT p.id,
           COALESCE(p."versionNumber", 1) AS "versionNumber",
           (count(i.id) FILTER (WHERE i."finishTime" IS NULL))::int
             AS "inProgress",
           (count(i.id) FILTER (WHERE i."finishTime" IS NOT NULL))::int
             AS completed
    FROM "Protocol" p LEFT JOIN "Interview" i ON i."protocolId" = p.id
    WHERE p.id = ${lineageId} OR p."lineageId" = ${lineageId}
    GROUP BY p.id
    ORDER BY COALESCE(p."versionNumber", 1) DESC`;
  const find = (id: string | null | undefined) => {
    const version = versions.find((each) => each.id === id);
    return version
      ? { versionId: version.id, versionNumber: version.versionNumber }
      : null;
  };
  const live = find((await resolveLiveVersion(lineageId))?.id);
  const based = find(draft.baseVersionId);
  const before = live && (await readVersionDocument(live.versionId));

  return {
    sequence,
    nextVersion: (versions[0]?.versionNumber ?? 0) + 1,
    live,
    based,
    basedOnOlderThanLive:
      live !== null &&
      based !== null &&
      based.versionNumber < live.versionNumber,
    unchanged,
    issues,
    missingFiles,
    dataChanges:
      before?.status === 'ok'
        ? shapeChanges(before.document.codebook, document.codebook)
        : [],
    staying: versions
      .filter(({ inProgress, completed }) => inProgress + completed > 0)
      .map(({ versionNumber, inProgress, completed }) => ({
        versionNumber,
        inProgress,
        completed,
      })),
  };
}

const PublicationSchema = z.object({
  versionId: z.string(),
  versionNumber: z.number(),
});

type Publication = z.infer<typeof PublicationSchema>;

/**
 * Publishes the draft as the next version, which becomes live. Only the draft
 * at `reviewedSequence` is published. A repeat of a request gets the version
 * that the first one made, so an answer that was lost can be asked for again.
 *
 * The caller records the activity, updates the cached queries and starts a
 * sweep, and only for `published`.
 */
export async function publishDraft({
  reviewedSequence,
  note,
  ...request
}: WriteRequest &
  Readonly<{ reviewedSequence: bigint; note?: string }>): Promise<
  | ({ status: 'published'; name: string } & Publication)
  | ({ status: 'repeated' } & Publication)
  | { status: 'unchanged' }
  | { status: 'invalid'; issues: readonly ProtocolValidationIssue[] }
  | { status: 'missingFiles'; assets: readonly MissingFile[] }
  | { status: 'changed'; sequence: bigint }
  | NotWritten
> {
  const { lineageId, editor } = request;
  const reviewed = await readDraft(lineageId);
  const prepared =
    reviewed?.sequence === reviewedSequence ? await prepare(reviewed) : null;

  // Every answer is decided under the lock, after a repeat is recognised. The
  // draft that a repeat finds is unchanged, but its version exists.
  const outcome = await writeOnce(request, 'publish', async (tx, draft) => {
    if (!prepared || draft.sequence !== prepared.sequence) {
      return { status: 'changed' as const, sequence: draft.sequence };
    }
    const { document, unchanged, issues, missingFiles, assets } = prepared;
    if (unchanged) return { status: 'unchanged' as const };
    if (missingFiles.length > 0) {
      return { status: 'missingFiles' as const, assets: missingFiles };
    }
    if (issues.length > 0) return { status: 'invalid' as const, issues };

    await fillInRoot(tx, lineageId);
    const newest = await tx.protocol.findFirst({
      where: lineageWhere(lineageId),
      orderBy: { versionNumber: 'desc' },
      select: { versionNumber: true },
    });
    const versionNumber = newest ? versionNumberOf(newest) + 1 : 1;
    const versionId = versionNumber === 1 ? lineageId : createId();
    await insertVersion(tx, {
      id: versionId,
      lineageId,
      versionNumber,
      protocol: document,
      hash: hashProtocol(document),
      name: document.name,
      lastModified: draft.updatedAt,
      publishedById: editor.userId,
      note,
      assets,
    });
    const publication = { versionId, versionNumber };
    await store(tx, draft, request, {
      operation: 'publish',
      writes: [],
      resultWith: publication,
    });
    await tx.$executeRaw`
      UPDATE "ProtocolDraft"
      SET "cleanSequence" = sequence, "baseVersionId" = ${versionId}
      WHERE "lineageId" = ${lineageId}`;
    return {
      status: 'published' as const,
      name: document.name,
      ...publication,
    };
  });
  return outcome.status === 'repeated'
    ? { status: 'repeated', ...PublicationSchema.parse(outcome.result) }
    : outcome;
}
