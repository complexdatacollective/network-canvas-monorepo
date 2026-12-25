import { beforeEach, expect, it, vi } from 'vitest';

import { prisma } from '~/lib/db';
import { type Prisma } from '~/lib/db/generated/client';

import { listInterviewsToExport } from '../interviews';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }));
vi.mock('~/lib/cache', () => ({ safeCacheTag: vi.fn() }));

const time = new Date(Date.UTC(2026, 0, 1));

const createVersion = (
  id: string,
  columns: Partial<Prisma.ProtocolUncheckedCreateInput> = {},
) =>
  prisma.protocol.create({
    data: {
      id,
      hash: `hash-${id}`,
      name: id,
      schemaVersion: 9,
      lastModified: time,
      stages: [],
      codebook: {},
      ...columns,
    },
  });

const createInterview = async (
  protocolId: string,
  columns: Partial<Prisma.InterviewUncheckedCreateInput> = {},
) => {
  const participant = await prisma.participant.create({
    data: { identifier: crypto.randomUUID() },
  });
  await prisma.interview.create({
    data: {
      protocolId,
      participantId: participant.id,
      network: {},
      finishTime: time,
      ...columns,
    },
  });
};

beforeEach(async () => {
  await prisma.interview.deleteMany();
  await prisma.participant.deleteMany();
  await prisma.protocol.deleteMany();
});

it('counts the completed interviews that were never exported, for each protocol', async () => {
  await createVersion('a');
  await createVersion('b', { lineageId: 'a', versionNumber: 2 });
  await createVersion('c', { lineageId: 'a', versionNumber: 3 });
  await createVersion('other');
  await createInterview('a');
  await createInterview('b');
  await createInterview('b');
  await createInterview('other');

  expect(await listInterviewsToExport()).toEqual([
    { lineageId: 'a', count: 3, versions: [1, 2] },
    { lineageId: 'other', count: 1, versions: [1] },
  ]);
});

it('leaves out interviews in progress, exported interviews and test interviews', async () => {
  await createVersion('a');
  await createInterview('a', { finishTime: null });
  await createInterview('a', { exportTime: time });
  await createInterview('a', { isSynthetic: true });

  expect(await listInterviewsToExport()).toEqual([]);
});
