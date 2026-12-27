import 'server-only';
import { cacheLife } from 'next/cache';

import { safeCacheTag } from '~/lib/cache';
import { prisma } from '~/lib/db';

export async function getSummaryStatistics() {
  'use cache';
  cacheLife('max');
  safeCacheTag(['summaryStatistics', 'interviewCount', 'participantCount']);

  const [interviewCount, completedCount, participantCount, notStartedCount] =
    await Promise.all([
      prisma.interview.count(),
      prisma.interview.count({ where: { finishTime: { not: null } } }),
      prisma.participant.count(),
      prisma.participant.count({ where: { interviews: { none: {} } } }),
    ]);

  return { interviewCount, completedCount, participantCount, notStartedCount };
}

export type SummaryStatisticsData = Awaited<
  ReturnType<typeof getSummaryStatistics>
>;
