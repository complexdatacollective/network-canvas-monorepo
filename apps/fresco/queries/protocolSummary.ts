import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import type {
  DraftSummary,
  ProtocolSummary,
  VersionSummary,
} from '~/lib/protocol-editing/viewModels';
import {
  displayNameOf,
  groupByLineage,
  lineageWhere,
  versionNumberOf,
} from '~/lib/protocol/lineage';

type Counts = VersionSummary['interviews'];

const noInterviews: Counts = {
  total: 0,
  completed: 0,
  inProgress: 0,
  notExported: 0,
};

/** Counted by the database, because a study can have thousands of interviews. */
const readInterviews = async (lineageId: string) => {
  const groups = await prisma.interview.groupBy({
    by: ['protocolId'],
    where: { protocol: lineageWhere(lineageId) },
    _count: { _all: true, finishTime: true, exportTime: true },
    _max: { startTime: true },
  });
  return groups.map(({ protocolId, _count, _max }) => ({
    protocolId,
    lastStart: _max.startTime,
    counts: {
      total: _count._all,
      completed: _count.finishTime,
      inProgress: _count._all - _count.finishTime,
      notExported: _count._all - _count.exportTime,
    },
  }));
};

const readStageCounts = async (lineageId: string) => {
  const rows = await prisma.$queryRaw<{ id: string; count: number }[]>`
    SELECT "id",
      CASE WHEN jsonb_typeof("stages") = 'array'
        THEN jsonb_array_length("stages") ELSE 0 END AS "count"
    FROM "Protocol"
    WHERE "id" = ${lineageId} OR "lineageId" = ${lineageId}
  `;
  return new Map(rows.map(({ id, count }) => [id, count]));
};

const readDraft = async (lineageId: string) => {
  const draft = await prisma.protocolDraft.findFirst({
    // The row of a discarded draft stays, without its sections.
    where: { lineageId, NOT: { sections: { equals: Prisma.DbNull } } },
    select: {
      name: true,
      sequence: true,
      cleanSequence: true,
      updatedAt: true,
      baseVersion: { select: { versionNumber: true } },
      events: {
        select: { authorName: true },
        orderBy: { sequence: 'desc' },
        take: 1,
      },
      lease: { select: { userId: true, username: true, expiresAt: true } },
    },
  });
  if (draft === null) return null;

  const { lease } = draft;
  const editor =
    lease?.userId && lease.expiresAt > new Date()
      ? { userId: lease.userId, username: lease.username }
      : null;
  const summary: DraftSummary = {
    basedOnVersion:
      draft.baseVersion === null ? null : versionNumberOf(draft.baseVersion),
    sequence: Number(draft.sequence),
    changedSincePublish: Number(draft.sequence - draft.cleanSequence),
    lastEditedAt: draft.updatedAt.toISOString(),
    lastEditedBy: draft.events[0]?.authorName ?? null,
    editor,
  };
  return { name: draft.name, summary };
};

/** The stored draft of a protocol, or null when it has none. */
export const getDraftSummary = async (
  lineageId: string,
): Promise<DraftSummary | null> =>
  (await readDraft(lineageId))?.summary ?? null;

/**
 * One protocol, with its draft and its versions, the newest first. Null when
 * `lineageId` is not the id of a protocol. It is not cached, because it says
 * who is editing now.
 */
export async function getProtocolSummary(
  lineageId: string,
): Promise<ProtocolSummary | null> {
  const [rows, stageCounts, interviews, draft] = await Promise.all([
    prisma.protocol.findMany({
      where: lineageWhere(lineageId),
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
    readStageCounts(lineageId),
    readInterviews(lineageId),
    readDraft(lineageId),
  ]);

  const lineage = groupByLineage(rows).find(
    (group) => group.lineageId === lineageId,
  );
  if (lineage === undefined && draft === null) return null;

  const versions = (lineage?.versions ?? []).map((version): VersionSummary => ({
    rowId: version.id,
    versionNumber: versionNumberOf(version),
    schemaVersion: version.schemaVersion,
    publishedAt: version.publishedAt?.toISOString() ?? null,
    publishedBy: version.publishedBy?.username ?? null,
    note: version.versionNote,
    isLive: version.id === lineage?.live.id,
    stageCount: stageCounts.get(version.id) ?? 0,
    interviews:
      interviews.find(({ protocolId }) => protocolId === version.id)?.counts ??
      noInterviews,
  }));
  const lastInterviewAt = interviews
    .flatMap(({ lastStart }) => lastStart?.toISOString() ?? [])
    .toSorted()
    .at(-1);

  return {
    lineageId,
    name: lineage ? displayNameOf(lineage.live) : (draft?.name ?? ''),
    description: lineage?.live.description ?? null,
    live: versions.find(({ isLive }) => isLive) ?? null,
    versionCount: versions.length,
    versions,
    draft: draft?.summary ?? null,
    interviews: interviews.reduce(
      (sum, { counts }) => ({
        total: sum.total + counts.total,
        completed: sum.completed + counts.completed,
        inProgress: sum.inProgress + counts.inProgress,
        notExported: sum.notExported + counts.notExported,
      }),
      noInterviews,
    ),
    lastInterviewAt: lastInterviewAt ?? null,
  };
}
