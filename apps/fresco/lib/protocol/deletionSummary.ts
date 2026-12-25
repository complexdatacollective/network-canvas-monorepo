import { isDeepStrictEqual } from 'node:util';

import { prisma, type TransactionClient } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { isSameAsPublished } from '~/lib/protocol-draft/isSameAsPublished';
import { readLease } from '~/lib/protocol-draft/lease';
import {
  displayNameOf,
  groupByLineage,
  lineagesWhere,
  versionNumberOf,
} from '~/lib/protocol/lineage';

/** What is deleted together with a protocol. */
export type DeletionSummary = Readonly<{
  lineageId: string;
  name: string;
  /** The newest first, and none for a protocol that was never published. */
  versions: readonly Readonly<{
    id: string;
    versionNumber: number;
    interviews: number;
    notExported: number;
    inProgress: number;
  }>[];
  editor: Readonly<{ username: string; isYou: boolean }> | null;
  hasUnpublishedChanges: boolean;
  /** `null` when there is no draft. */
  draftSequence: string | null;
}>;

type InterviewCounts = {
  protocolId: string;
  interviews: number;
  notExported: number;
  inProgress: number;
};

/** One entry for each of these protocols that exists, in the same order. */
export async function readDeletionSummary(
  lineageIds: string[],
  viewerId: string,
  client: TransactionClient = prisma,
): Promise<DeletionSummary[]> {
  const rows = await client.protocol.findMany({
    where: lineagesWhere(lineageIds),
    select: {
      id: true,
      lineageId: true,
      versionNumber: true,
      liveSince: true,
      importedAt: true,
      name: true,
      ownName: true,
    },
  });
  const counts = await client.$queryRaw<InterviewCounts[]>`
    SELECT "protocolId",
           count(*)::int AS interviews,
           (count(*) FILTER (WHERE "exportTime" IS NULL))::int AS "notExported",
           (count(*) FILTER (WHERE "finishTime" IS NULL))::int AS "inProgress"
    FROM "Interview"
    WHERE "protocolId" = ANY(${rows.map(({ id }) => id)}::text[])
    GROUP BY "protocolId"`;
  const drafts = await client.protocolDraft.findMany({
    where: { lineageId: { in: lineageIds }, sections: { not: Prisma.DbNull } },
    select: {
      lineageId: true,
      name: true,
      sequence: true,
      cleanSequence: true,
      baseVersion: { select: { schemaVersion: true } },
    },
  });

  const lineages = groupByLineage(rows);
  const summaries: DeletionSummary[] = [];
  for (const lineageId of new Set(lineageIds)) {
    const lineage = lineages.find((each) => each.lineageId === lineageId);
    const draft = drafts.find((each) => each.lineageId === lineageId);
    if (!lineage && !draft) continue;
    const { holder } = await readLease(
      lineageId,
      { userId: viewerId, tabId: '' },
      client,
    );
    summaries.push({
      lineageId,
      name: lineage ? displayNameOf(lineage.live) : (draft?.name ?? ''),
      versions: (lineage?.versions ?? []).map((version) => {
        const count = counts.find(
          ({ protocolId }) => protocolId === version.id,
        );
        return {
          id: version.id,
          versionNumber: versionNumberOf(version),
          interviews: count?.interviews ?? 0,
          notExported: count?.notExported ?? 0,
          inProgress: count?.inProgress ?? 0,
        };
      }),
      editor: holder && { username: holder.username, isYou: holder.isYou },
      hasUnpublishedChanges:
        draft !== undefined && (!lineage || !isSameAsPublished(draft)),
      draftSequence: draft ? String(draft.sequence) : null,
    });
  }
  return summaries;
}

/** What must be the same for a deletion to delete only what was shown. */
export type ExpectedDeletion = Pick<
  DeletionSummary,
  'lineageId' | 'draftSequence'
> &
  Readonly<{
    versions: readonly Pick<
      DeletionSummary['versions'][number],
      'id' | 'interviews'
    >[];
  }>;

const comparable = (deletion: ExpectedDeletion | undefined) =>
  deletion && {
    draftSequence: deletion.draftSequence,
    interviews: new Map(
      deletion.versions.map(({ id, interviews }) => [id, interviews]),
    ),
  };

/**
 * Whether these protocols are still as `expected` describes them. The versions
 * stay locked until the transaction ends, so no interview starts in between.
 */
export async function isAsExpected(
  tx: TransactionClient,
  lineageIds: string[],
  viewerId: string,
  expected: readonly ExpectedDeletion[],
): Promise<boolean> {
  await tx.$queryRaw`
    SELECT id FROM "Protocol"
    WHERE COALESCE("lineageId", id) = ANY(${lineageIds}::text[])
    ORDER BY id
    FOR UPDATE`;
  const current = await readDeletionSummary(lineageIds, viewerId, tx);
  const find = (list: readonly ExpectedDeletion[], lineageId: string) =>
    comparable(list.find((each) => each.lineageId === lineageId));
  return lineageIds.every((lineageId) => {
    const now = find(current, lineageId);
    return (
      now !== undefined && isDeepStrictEqual(now, find(expected, lineageId))
    );
  });
}
