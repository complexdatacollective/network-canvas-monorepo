import 'server-only';
import { cacheLife } from 'next/cache';

import { safeCacheTag } from '~/lib/cache';
import { prisma } from '~/lib/db';

export async function getSummaryStatistics() {
  'use cache';
  cacheLife('max');
  safeCacheTag([
    'summaryStatistics',
    'interviewCount',
    'protocolCount',
    'participantCount',
  ]);

  const [interviewCount, protocolCount, participantCount] = await Promise.all([
    prisma.interview.count(),
    // The first version of each protocol, so that a protocol counts once.
    prisma.protocol.count({
      where: { OR: [{ lineageId: null }, { versionNumber: 1 }] },
    }),
    prisma.participant.count(),
  ]);

  return {
    interviewCount,
    protocolCount,
    participantCount,
  };
}
