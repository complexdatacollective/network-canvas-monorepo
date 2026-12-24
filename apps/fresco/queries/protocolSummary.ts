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

type InterviewTimes = {
  startTime: Date;
  finishTime: Date | null;
  exportTime: Date | null;
};

const countInterviews = (
  interviews: readonly InterviewTimes[],
): VersionSummary['interviews'] => {
  const completed = interviews.filter(({ finishTime }) => finishTime !== null);
  return {
    total: interviews.length,
    completed: completed.length,
    inProgress: interviews.length - completed.length,
    notExported: interviews.filter(({ exportTime }) => exportTime === null)
      .length,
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
        stages: true,
        interviews: {
          select: { startTime: true, finishTime: true, exportTime: true },
        },
      },
    }),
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
    stageCount: Array.isArray(version.stages) ? version.stages.length : 0,
    interviews: countInterviews(version.interviews),
  }));
  const interviews = (lineage?.versions ?? []).flatMap(
    (version) => version.interviews,
  );
  const lastInterview = interviews
    .toSorted((a, b) => b.startTime.getTime() - a.startTime.getTime())
    .at(0);

  return {
    lineageId,
    name: lineage ? displayNameOf(lineage.live) : (draft?.name ?? ''),
    description: lineage?.live.description ?? null,
    live: versions.find(({ isLive }) => isLive) ?? null,
    versionCount: versions.length,
    versions,
    draft: draft?.summary ?? null,
    interviews: countInterviews(interviews),
    lastInterviewAt: lastInterview?.startTime.toISOString() ?? null,
  };
}
