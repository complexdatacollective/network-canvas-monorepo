import { maxBy, sumBy } from 'es-toolkit';

import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';
import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { isSameAsPublished } from '~/lib/protocol-draft/isSameAsPublished';
import type {
  DraftSummary,
  ProtocolListItem,
  ProtocolSummary,
  VersionSummary,
} from '~/lib/protocol-editing/viewModels';
import {
  displayNameOf,
  groupByLineage,
  lineageWhere,
  versionNumberOf,
} from '~/lib/protocol/lineage';

type VersionCounts = {
  id: string;
  stageCount: number;
  total: number;
  completed: number;
  exported: number;
  lastStartTime: Date | null;
};

/** Counted by the database, because the stages and the interviews are large. */
const countContents = (versionIds: string[]) =>
  prisma.$queryRaw<VersionCounts[]>`
    SELECT p.id,
           CASE WHEN jsonb_typeof(p.stages) = 'array'
             THEN jsonb_array_length(p.stages) ELSE 0 END AS "stageCount",
           count(i.id)::int AS total,
           count(i."finishTime")::int AS completed,
           count(i."exportTime")::int AS exported,
           max(i."startTime") AS "lastStartTime"
    FROM "Protocol" p
    LEFT JOIN "Interview" i ON i."protocolId" = p.id
    WHERE p.id = ANY(${versionIds}::text[])
    GROUP BY p.id`;

const interviewsOf = (
  counts: readonly VersionCounts[],
): VersionSummary['interviews'] => {
  const total = sumBy(counts, (version) => version.total);
  const completed = sumBy(counts, (version) => version.completed);
  return {
    total,
    completed,
    inProgress: total - completed,
    notExported: total - sumBy(counts, (version) => version.exported),
  };
};

const latest = (dates: readonly Date[]) =>
  maxBy(dates, (date) => date.getTime());

/** The drafts of all protocols, or of one, by the id of the protocol. */
const readDrafts = async (lineageId?: string) => {
  const drafts = await prisma.protocolDraft.findMany({
    // The row of a discarded draft stays, without its sections.
    where: { lineageId, sections: { not: Prisma.DbNull } },
    select: {
      lineageId: true,
      name: true,
      sequence: true,
      cleanSequence: true,
      updatedAt: true,
      baseVersion: { select: { versionNumber: true, schemaVersion: true } },
      events: {
        select: { authorName: true },
        orderBy: { sequence: 'desc' },
        take: 1,
      },
      lease: { select: { userId: true, username: true, expiresAt: true } },
    },
  });
  return new Map(
    drafts.map((draft) => {
      const { lease } = draft;
      const editor =
        lease?.userId && lease.expiresAt > new Date()
          ? { userId: lease.userId, username: lease.username }
          : null;
      const isUpgraded =
        draft.baseVersion !== null &&
        draft.baseVersion.schemaVersion < CURRENT_SCHEMA_VERSION;
      const summary: DraftSummary = {
        basedOnVersion:
          draft.baseVersion === null
            ? null
            : versionNumberOf(draft.baseVersion),
        sequence: Number(draft.sequence),
        changedSincePublish:
          Number(draft.sequence - draft.cleanSequence) + (isUpgraded ? 1 : 0),
        lastEditedAt: draft.updatedAt.toISOString(),
        lastEditedBy: draft.events[0]?.authorName ?? null,
        editor,
      };
      return [draft.lineageId, { ...draft, summary }] as const;
    }),
  );
};

type Read = ProtocolSummary & Readonly<{ lastEditedAt: string }>;

type ReadOptions = Readonly<{
  lineageId?: string;
  /** Whether to give also a draft that is the same as a published version. */
  withUnchangedDraft?: boolean;
}>;

/** All the protocols, or one, with their drafts and versions. */
async function readSummaries({
  lineageId,
  withUnchangedDraft = false,
}: ReadOptions = {}): Promise<Read[]> {
  const [rows, drafts] = await Promise.all([
    prisma.protocol.findMany({
      where: lineageId === undefined ? {} : lineageWhere(lineageId),
      select: {
        id: true,
        lineageId: true,
        versionNumber: true,
        name: true,
        ownName: true,
        description: true,
        schemaVersion: true,
        importedAt: true,
        liveSince: true,
        publishedAt: true,
        publishedBy: { select: { username: true } },
        versionNote: true,
      },
    }),
    readDrafts(lineageId),
  ]);
  const countsOf = new Map(
    (await countContents(rows.map(({ id }) => id))).map((counts) => [
      counts.id,
      counts,
    ]),
  );
  const lineages = new Map(
    groupByLineage(rows).map((lineage) => [lineage.lineageId, lineage]),
  );

  return [...new Set([...lineages.keys(), ...drafts.keys()])].map((id) => {
    const lineage = lineages.get(id);
    const stored = drafts.get(id);
    const draft =
      stored && (withUnchangedDraft || !isSameAsPublished(stored))
        ? stored
        : null;
    const rowsOfLineage = lineage?.versions ?? [];
    const counts = rowsOfLineage.flatMap(
      (version) => countsOf.get(version.id) ?? [],
    );
    const versions = rowsOfLineage.map((version): VersionSummary => ({
      rowId: version.id,
      versionNumber: versionNumberOf(version),
      schemaVersion: version.schemaVersion,
      publishedAt: version.publishedAt?.toISOString() ?? null,
      publishedBy: version.publishedBy?.username ?? null,
      note: version.versionNote,
      isLive: version.id === lineage?.live.id,
      stageCount: countsOf.get(version.id)?.stageCount ?? 0,
      interviews: interviewsOf(counts.filter((row) => row.id === version.id)),
    }));
    const lastPublished = latest(
      rowsOfLineage.map(
        ({ publishedAt, importedAt }) => publishedAt ?? importedAt,
      ),
    );
    return {
      lineageId: id,
      name: lineage ? displayNameOf(lineage.live) : (draft?.name ?? ''),
      description: lineage?.live.description ?? null,
      live: versions.find(({ isLive }) => isLive) ?? null,
      versionCount: versions.length,
      versions,
      draft: draft?.summary ?? null,
      interviews: interviewsOf(counts),
      lastInterviewAt:
        latest(
          counts.flatMap(({ lastStartTime }) => lastStartTime ?? []),
        )?.toISOString() ?? null,
      lastEditedAt:
        draft?.summary.lastEditedAt ?? lastPublished?.toISOString() ?? '',
    };
  });
}

/**
 * One protocol, with its draft and its versions, the newest first. Null when
 * `lineageId` is not the id of a protocol. It is not cached, because it says
 * who is editing now.
 *
 * A draft without changes is left out, unless `withUnchangedDraft` asks for it.
 */
export async function getProtocolSummary(
  lineageId: string,
  options?: Pick<ReadOptions, 'withUnchangedDraft'>,
): Promise<ProtocolSummary | null> {
  const summaries = await readSummaries({ ...options, lineageId });
  return summaries.find((summary) => summary.lineageId === lineageId) ?? null;
}

export type ListedProtocol = ProtocolListItem &
  Readonly<{
    /** When the draft was changed, or else when a version was published. */
    lastEditedAt: string;
  }>;

/**
 * Every protocol, including those without a version, the last edited first. It
 * is not cached, because it says who is editing now.
 */
export async function listProtocols(): Promise<ListedProtocol[]> {
  return (await readSummaries())
    .map(({ versions: _versions, ...protocol }) => protocol)
    .toSorted((a, b) => b.lastEditedAt.localeCompare(a.lastEditedAt));
}
