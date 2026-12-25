import { cacheLife } from 'next/cache';
import { stringify } from 'superjson';

import { safeCacheTag } from '~/lib/cache';
import { prisma } from '~/lib/db';
import {
  displayNameOf,
  groupByLineage,
  versionNumberOf,
} from '~/lib/protocol/lineage';

/**
 * One entry for each protocol. Its id is the id of the lineage, which every
 * link and every query accepts, and its other fields are the live version's.
 */
async function prisma_getProtocols() {
  const rows = await prisma.protocol.findMany({
    select: {
      id: true,
      lineageId: true,
      versionNumber: true,
      hash: true,
      name: true,
      ownName: true,
      description: true,
      schemaVersion: true,
      importedAt: true,
      lastModified: true,
      liveSince: true,
      publishedAt: true,
      originalFileUrl: true,
      // Only the interview fields consumers actually read (DeleteProtocolsDialog
      // uses the count + export status). Including full interviews pulls every
      // network blob (~37MB at 3k interviews), exceeding the cache item size
      // limit — which makes this query uncacheable and re-run on every render.
      interviews: {
        select: { exportTime: true },
      },
    },
    orderBy: { importedAt: 'asc' },
  });

  return groupByLineage(rows).map(({ lineageId, live, versions }) => ({
    id: lineageId,
    liveVersionId: live.id,
    versionNumber: versionNumberOf(live),
    name: displayNameOf(live),
    description: live.description,
    schemaVersion: live.schemaVersion,
    importedAt: live.importedAt,
    lastModified: live.lastModified,
    originalFileUrl: live.originalFileUrl,
    interviews: versions.flatMap(({ interviews }) => interviews),
    versions: versions.map((version) => ({
      id: version.id,
      versionNumber: versionNumberOf(version),
      hash: version.hash,
      name: displayNameOf(version),
      schemaVersion: version.schemaVersion,
      importedAt: version.importedAt,
      publishedAt: version.publishedAt,
      interviews: version.interviews,
    })),
  }));
}

export type GetProtocolsQuery = Awaited<ReturnType<typeof prisma_getProtocols>>;

export type ProtocolWithInterviews = GetProtocolsQuery[number];

export async function getProtocols() {
  'use cache';
  cacheLife('max');
  safeCacheTag('getProtocols');

  const protocols = await prisma_getProtocols();
  const safeProtocols = stringify(protocols);
  return safeProtocols;
}

export type GetProtocolsReturnType = ReturnType<typeof getProtocols>;
