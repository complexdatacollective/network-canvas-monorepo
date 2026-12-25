import { cacheLife } from 'next/cache';
import { stringify } from 'superjson';

import { safeCacheTag } from '~/lib/cache';
import { prisma } from '~/lib/db';
import { displayNameOf, groupByLineage } from '~/lib/protocol/lineage';

/**
 * One entry for each protocol. Its id is the id of the lineage, which every
 * link and every query accepts, and its name is the live version's.
 */
async function prisma_getProtocols() {
  const rows = await prisma.protocol.findMany({
    select: {
      id: true,
      lineageId: true,
      versionNumber: true,
      name: true,
      ownName: true,
      importedAt: true,
      liveSince: true,
    },
    orderBy: { importedAt: 'asc' },
  });

  return groupByLineage(rows).map(({ lineageId, live }) => ({
    id: lineageId,
    name: displayNameOf(live),
  }));
}

export type GetProtocolsQuery = Awaited<ReturnType<typeof prisma_getProtocols>>;

export type ProtocolOption = GetProtocolsQuery[number];

export async function getProtocols() {
  'use cache';
  cacheLife('max');
  safeCacheTag('getProtocols');

  const protocols = await prisma_getProtocols();
  const safeProtocols = stringify(protocols);
  return safeProtocols;
}

export type GetProtocolsReturnType = ReturnType<typeof getProtocols>;
