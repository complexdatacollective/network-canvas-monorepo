import { maxBy, sumBy } from 'es-toolkit';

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
  const [rows, draft] = await Promise.all([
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
    readDraft(lineageId),
  ]);

  const lineage = groupByLineage(rows).find(
    (group) => group.lineageId === lineageId,
  );
  if (lineage === undefined && draft === null) return null;

  const counts = await countContents(rows.map(({ id }) => id));
  const versions = (lineage?.versions ?? []).map((version): VersionSummary => ({
    rowId: version.id,
    versionNumber: versionNumberOf(version),
    schemaVersion: version.schemaVersion,
    publishedAt: version.publishedAt?.toISOString() ?? null,
    publishedBy: version.publishedBy?.username ?? null,
    note: version.versionNote,
    isLive: version.id === lineage?.live.id,
    stageCount: counts.find(({ id }) => id === version.id)?.stageCount ?? 0,
    interviews: interviewsOf(counts.filter(({ id }) => id === version.id)),
  }));
  const lastInterview = maxBy(
    counts.flatMap(({ lastStartTime }) => lastStartTime ?? []),
    (startTime) => startTime.getTime(),
  );

  return {
    lineageId,
    name: lineage ? displayNameOf(lineage.live) : (draft?.name ?? ''),
    description: lineage?.live.description ?? null,
    live: versions.find(({ isLive }) => isLive) ?? null,
    versionCount: versions.length,
    versions,
    draft: draft?.summary ?? null,
    interviews: interviewsOf(counts),
    lastInterviewAt: lastInterview?.toISOString() ?? null,
  };
}
