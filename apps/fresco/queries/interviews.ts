import 'server-only';
import { CodebookSchema as LegacyCodebookSchema } from 'fresco-schema-8/protocol-validation';
import { cacheLife } from 'next/cache';
import { stringify } from 'superjson';

import { CodebookSchema } from '@codaco/protocol-validation';
import {
  buildInterviewOrderBy,
  buildInterviewWhere,
  PROTOCOL_NAME_SQL,
  PROGRESS_STAGE_COUNT_SQL,
} from '~/app/dashboard/_components/InterviewsTable/buildInterviewWhere';
import type { InterviewsSearchParams } from '~/app/dashboard/_components/InterviewsTable/searchParams';
import { safeCacheTag } from '~/lib/cache';
import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import {
  displayNameOf,
  groupByLineage,
  versionNumberOf,
} from '~/lib/protocol/lineage';
import { isLegacySchemaVersion } from '~/lib/schema-8/version';

type NetworkSummaryEntry = {
  type: string;
  count: number;
  name: string;
  color?: string;
};

type InterviewNetworkSummary = {
  nodes: NetworkSummaryEntry[];
  edges: NetworkSummaryEntry[];
};

type InterviewListRow = {
  id: string;
  startTime: Date;
  finishTime: Date | null;
  exportTime: Date | null;
  lastUpdated: Date;
  currentStep: number;
  protocolId: string;
  isSynthetic: boolean;
  participant: { identifier: string };
  protocol: {
    name: string;
    lineageId: string;
    versionNumber: number;
    schemaVersion: number;
    stageCount: number;
  };
  network: InterviewNetworkSummary;
};

type RawInterviewRow = {
  id: string;
  startTime: Date;
  finishTime: Date | null;
  exportTime: Date | null;
  lastUpdated: Date;
  currentStep: number;
  protocolId: string;
  isSynthetic: boolean;
  participantIdentifier: string;
  protocolName: string;
  lineageId: string;
  versionNumber: number;
  schemaVersion: number;
  stageCount: number;
  nodeSummary: NetworkSummaryEntry[];
  edgeSummary: NetworkSummaryEntry[];
};

const NODE_SUMMARY_SQL = `COALESCE(
        (SELECT jsonb_agg(jsonb_build_object(
          'type', node_type,
          'count', cnt,
          'name', COALESCE(p."codebook"->'node'->node_type->>'name', 'Unknown'),
          'color', p."codebook"->'node'->node_type->>'color'
        ))
        FROM (
          SELECT n->>'type' AS node_type, COUNT(*)::int AS cnt
          FROM jsonb_array_elements(COALESCE(i."network"->'nodes', '[]'::jsonb)) AS n
          GROUP BY n->>'type'
        ) node_counts),
        '[]'::jsonb
      )`;

const EDGE_SUMMARY_SQL = `COALESCE(
        (SELECT jsonb_agg(jsonb_build_object(
          'type', edge_type,
          'count', cnt,
          'name', COALESCE(p."codebook"->'edge'->edge_type->>'name', 'Unknown'),
          'color', p."codebook"->'edge'->edge_type->>'color'
        ))
        FROM (
          SELECT e->>'type' AS edge_type, COUNT(*)::int AS cnt
          FROM jsonb_array_elements(COALESCE(i."network"->'edges', '[]'::jsonb)) AS e
          GROUP BY e->>'type'
        ) edge_counts),
        '[]'::jsonb
      )`;

function mapRawInterviewRow(row: RawInterviewRow): InterviewListRow {
  return {
    id: row.id,
    startTime: row.startTime,
    finishTime: row.finishTime,
    exportTime: row.exportTime,
    lastUpdated: row.lastUpdated,
    currentStep: row.currentStep,
    protocolId: row.protocolId,
    isSynthetic: row.isSynthetic,
    participant: { identifier: row.participantIdentifier },
    protocol: {
      name: row.protocolName,
      lineageId: row.lineageId,
      versionNumber: row.versionNumber,
      schemaVersion: row.schemaVersion,
      stageCount: row.stageCount,
    },
    network: {
      nodes: row.nodeSummary,
      edges: row.edgeSummary,
    },
  };
}

export type GetInterviewsQuery = InterviewListRow[];

export async function getInterviews(searchParams: InterviewsSearchParams) {
  'use cache';
  cacheLife('max');
  safeCacheTag('getInterviews');

  const where = buildInterviewWhere(searchParams);
  const orderBy = buildInterviewOrderBy(searchParams);
  const perPage = searchParams.perPage;
  const offset = searchParams.page > 0 ? (searchParams.page - 1) * perPage : 0;

  const rowsQuery = prisma.$queryRaw<RawInterviewRow[]>`
    SELECT
      i."id", i."startTime", i."finishTime", i."exportTime", i."lastUpdated",
      i."currentStep", i."protocolId", i."isSynthetic",
      par."identifier" AS "participantIdentifier",
      ${Prisma.raw(PROTOCOL_NAME_SQL)} AS "protocolName",
      COALESCE(p."lineageId", p."id") AS "lineageId",
      COALESCE(p."versionNumber", 1) AS "versionNumber",
      p."schemaVersion",
      ${Prisma.raw(PROGRESS_STAGE_COUNT_SQL)}::int AS "stageCount",
      ${Prisma.raw(NODE_SUMMARY_SQL)} AS "nodeSummary",
      ${Prisma.raw(EDGE_SUMMARY_SQL)} AS "edgeSummary"
    FROM "Interview" i
    JOIN "Protocol" p ON i."protocolId" = p."id"
    JOIN "Participant" par ON i."participantId" = par."id"
    ${where}
    ${orderBy}
    LIMIT ${perPage} OFFSET ${offset}
  `;

  const countQuery = prisma.$queryRaw<[{ count: bigint }]>`
    SELECT COUNT(*)::bigint AS count
    FROM "Interview" i
    JOIN "Protocol" p ON i."protocolId" = p."id"
    JOIN "Participant" par ON i."participantId" = par."id"
    ${where}
  `;

  const [rawRows, countResult] = await Promise.all([rowsQuery, countQuery]);
  const totalCount = Number(countResult[0]?.count ?? 0);
  const rows = rawRows.map(mapRawInterviewRow);

  return {
    rows: stringify(rows),
    pageCount: Math.ceil(totalCount / perPage),
    totalCount,
  };
}

export type GetInterviewsReturnType = ReturnType<typeof getInterviews>;

export async function getInterviewFilterOptions() {
  'use cache';
  cacheLife('max');
  // Options derive from protocols (codebook node/edge types), so they
  // must refresh when protocols change — not when interviews are exported.
  safeCacheTag('getProtocols');

  const protocols = await prisma.protocol.findMany({
    select: { codebook: true, schemaVersion: true },
  });

  const nodeTypes = new Map<string, string>();
  const edgeTypes = new Map<string, string>();
  for (const p of protocols) {
    // Options only narrow the list, so a codebook that does not parse offers
    // no types rather than failing the dashboard. Every path that would use
    // the protocol refuses it, and reports it there.
    const codebook = (
      isLegacySchemaVersion(p.schemaVersion)
        ? LegacyCodebookSchema
        : CodebookSchema
    ).safeParse(p.codebook);
    if (!codebook.success) continue;

    for (const [type, def] of Object.entries(codebook.data.node ?? {})) {
      nodeTypes.set(type, def.name ?? type);
    }
    for (const [type, def] of Object.entries(codebook.data.edge ?? {})) {
      edgeTypes.set(type, def.name ?? type);
    }
  }

  return {
    nodeTypes: [...nodeTypes].map(([value, label]) => ({ value, label })),
    edgeTypes: [...edgeTypes].map(([value, label]) => ({ value, label })),
  };
}

export type InterviewFilterOptions = Awaited<
  ReturnType<typeof getInterviewFilterOptions>
>;

/** Each protocol once, with the interviews of each of its versions. */
export async function getProtocolVersionOptions() {
  'use cache';
  cacheLife('max');
  safeCacheTag(['getProtocols', 'getInterviews']);

  const protocols = await prisma.protocol.findMany({
    select: {
      id: true,
      name: true,
      ownName: true,
      schemaVersion: true,
      lineageId: true,
      versionNumber: true,
      importedAt: true,
      liveSince: true,
      _count: { select: { interviews: true } },
    },
  });

  return groupByLineage(protocols)
    .map(({ lineageId, live, versions }) => ({
      lineageId,
      name: displayNameOf(live).replace(/\.netcanvas$/i, ''),
      liveVersion: versionNumberOf(live),
      versions: versions.map((version) => ({
        versionNumber: versionNumberOf(version),
        schemaVersion: version.schemaVersion,
        interviews: version._count.interviews,
      })),
    }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
}

export type ProtocolVersionOption = Awaited<
  ReturnType<typeof getProtocolVersionOptions>
>[number];

export type InterviewsToExport = {
  lineageId: string;
  count: number;
  /** The versions that these interviews used, the lowest first. */
  versions: number[];
};

/** Completed interviews that nobody has exported, without test interviews. */
export async function listInterviewsToExport() {
  'use cache';
  cacheLife('max');
  safeCacheTag(['getProtocols', 'getInterviews']);

  return prisma.$queryRaw<InterviewsToExport[]>`
    SELECT COALESCE(p."lineageId", p."id") AS "lineageId",
           count(*)::int AS "count",
           array_agg(DISTINCT COALESCE(p."versionNumber", 1)
                     ORDER BY COALESCE(p."versionNumber", 1)) AS "versions"
    FROM "Interview" i
    JOIN "Protocol" p ON i."protocolId" = p."id"
    WHERE i."finishTime" IS NOT NULL
      AND i."exportTime" IS NULL
      AND NOT i."isSynthetic"
    GROUP BY 1
    ORDER BY 2 DESC, 1
  `;
}

export async function getInterviewIdsMatching(
  searchParams: InterviewsSearchParams,
  extra?: { onlyUnexported?: boolean; onlyCompleted?: boolean },
): Promise<string[]> {
  const where = buildInterviewWhere(searchParams);
  const extraConditions: Prisma.Sql[] = [];
  if (extra?.onlyUnexported)
    extraConditions.push(Prisma.sql`i."exportTime" IS NULL`);
  if (extra?.onlyCompleted)
    extraConditions.push(Prisma.sql`i."finishTime" IS NOT NULL`);

  const extraSql =
    extraConditions.length > 0
      ? Prisma.sql`${where === Prisma.empty ? Prisma.sql`WHERE` : Prisma.sql`${where} AND`} ${Prisma.join(extraConditions, ' AND ')}`
      : where;

  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT i."id"
    FROM "Interview" i
    JOIN "Protocol" p ON i."protocolId" = p."id"
    JOIN "Participant" par ON i."participantId" = par."id"
    ${extraSql}
  `;
  return rows.map((r) => r.id);
}

async function prisma_getInterviewsForExport(interviewIds: string[]) {
  return prisma.interview.findMany({
    where: {
      id: {
        in: interviewIds,
      },
    },
    select: {
      id: true,
      startTime: true,
      finishTime: true,
      finishOutcome: true,
      network: true,
      protocol: { select: { id: true, hash: true, versionNumber: true } },
      participant: { select: { label: true, identifier: true } },
    },
  });
}

export const getInterviewsForExport = async (interviewIds: string[]) => {
  return prisma_getInterviewsForExport(interviewIds);
};

/**
 * Because we use a client extension to parse the JSON fields, we can't use the
 * automatically generated types from the Prisma client (Prisma.InterviewGetPayload).
 *
 * Instead, we have to infer the type from the return value. To do this, we
 * have to define the function outside of getInterviewById.
 */
async function prisma_getInterviewById(interviewId: string) {
  return prisma.interview.findUnique({
    where: { id: interviewId },
    include: {
      // Only what the interview needs. A version also has a note, a publisher
      // and its original file, which are not for participants.
      protocol: {
        select: {
          id: true,
          lineageId: true,
          hash: true,
          name: true,
          schemaVersion: true,
          description: true,
          importedAt: true,
          stages: true,
          codebook: true,
          localization: true,
          interfaceText: true,
          experiments: true,
          assets: {
            select: {
              assetId: true,
              name: true,
              type: true,
              url: true,
              value: true,
            },
          },
        },
      },
    },
  });
}
export type GetInterviewByIdQuery = Awaited<
  ReturnType<typeof prisma_getInterviewById>
>;

// Note that this function should not be cached, because invalidating the cache
// would cause the interview route to reload, thereby clearing the redux store.
export const getInterviewById = async (interviewId: string) => {
  const interview = await prisma_getInterviewById(interviewId);

  if (!interview) {
    return null;
  }
  // We need to superjsonify the result, because we pass it to the client
  // and it contains a Date object.
  return stringify({
    ...interview,
  });
};
