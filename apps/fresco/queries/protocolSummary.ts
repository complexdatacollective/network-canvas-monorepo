import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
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

type InterviewCounts = {
  protocolId: string;
  total: number;
  completed: number;
  notExported: number;
  lastStartedAt: Date;
};

const NO_INTERVIEWS = { total: 0, completed: 0, notExported: 0 };

const addUp = (
  counts: readonly Pick<
    InterviewCounts,
    'total' | 'completed' | 'notExported'
  >[],
): VersionSummary['interviews'] => {
  const sum = counts.reduce(
    (a, b) => ({
      total: a.total + b.total,
      completed: a.completed + b.completed,
      notExported: a.notExported + b.notExported,
    }),
    NO_INTERVIEWS,
  );
  return { ...sum, inProgress: sum.total - sum.completed };
};

const latest = (dates: readonly Date[]) =>
  dates.toSorted((a, b) => b.getTime() - a.getTime()).at(0);

/** The drafts of all protocols, or of one, by the id of the protocol. */
const readDrafts = async (lineageId?: string) => {
  const drafts = await prisma.protocolDraft.findMany({
    // The row of a discarded draft stays, without its sections.
    where: { lineageId, NOT: { sections: { equals: Prisma.DbNull } } },
    select: {
      lineageId: true,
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
  return new Map(
    drafts.map((draft) => {
      const { lease } = draft;
      const editor =
        lease?.userId && lease.expiresAt > new Date()
          ? { userId: lease.userId, username: lease.username }
          : null;
      const summary: DraftSummary = {
        basedOnVersion:
          draft.baseVersion === null
            ? null
            : versionNumberOf(draft.baseVersion),
        sequence: Number(draft.sequence),
        changedSincePublish: Number(draft.sequence - draft.cleanSequence),
        lastEditedAt: draft.updatedAt.toISOString(),
        lastEditedBy: draft.events[0]?.authorName ?? null,
        editor,
      };
      return [draft.lineageId, { name: draft.name, summary }] as const;
    }),
  );
};

/** The stages of a version can be large, so only their number is read. */
const readCounts = async (rowIds: string[]) => {
  const [stages, interviews] = await Promise.all([
    prisma.$queryRaw<{ id: string; stageCount: number }[]>`
      SELECT id, CASE WHEN jsonb_typeof(stages) = 'array'
                      THEN jsonb_array_length(stages) ELSE 0 END AS "stageCount"
      FROM "Protocol" WHERE id = ANY(${rowIds}::text[])`,
    prisma.$queryRaw<InterviewCounts[]>`
      SELECT "protocolId",
             count(*)::int AS total,
             count("finishTime")::int AS completed,
             (count(*) FILTER (WHERE "exportTime" IS NULL))::int
               AS "notExported",
             max("startTime") AS "lastStartedAt"
      FROM "Interview" WHERE "protocolId" = ANY(${rowIds}::text[])
      GROUP BY "protocolId"`,
  ]);
  return {
    stagesOf: new Map(stages.map(({ id, stageCount }) => [id, stageCount])),
    interviewsOf: new Map(interviews.map((row) => [row.protocolId, row])),
  };
};

type Read = ProtocolSummary & Readonly<{ lastEditedAt: string }>;

/** All the protocols, or one, with their drafts and versions. */
async function readSummaries(lineageId?: string): Promise<Read[]> {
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
  const { stagesOf, interviewsOf } = await readCounts(rows.map(({ id }) => id));
  const lineages = new Map(
    groupByLineage(rows).map((lineage) => [lineage.lineageId, lineage]),
  );

  return [...new Set([...lineages.keys(), ...drafts.keys()])].map((id) => {
    const lineage = lineages.get(id);
    const draft = drafts.get(id);
    const rowsOfLineage = lineage?.versions ?? [];
    const versions = rowsOfLineage.map((version): VersionSummary => ({
      rowId: version.id,
      versionNumber: versionNumberOf(version),
      schemaVersion: version.schemaVersion,
      publishedAt: version.publishedAt?.toISOString() ?? null,
      publishedBy: version.publishedBy?.username ?? null,
      note: version.versionNote,
      isLive: version.id === lineage?.live.id,
      stageCount: stagesOf.get(version.id) ?? 0,
      interviews: addUp([interviewsOf.get(version.id) ?? NO_INTERVIEWS]),
    }));
    const interviews = rowsOfLineage.flatMap(
      (version) => interviewsOf.get(version.id) ?? [],
    );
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
      interviews: addUp(interviews),
      lastInterviewAt:
        latest(
          interviews.map(({ lastStartedAt }) => lastStartedAt),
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
 */
export async function getProtocolSummary(
  lineageId: string,
): Promise<ProtocolSummary | null> {
  const summaries = await readSummaries(lineageId);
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
