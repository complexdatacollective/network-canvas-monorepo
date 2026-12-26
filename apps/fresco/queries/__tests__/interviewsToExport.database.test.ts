import { beforeEach, expect, it, vi } from 'vitest';

import { prisma } from '~/lib/db';
import {
  createInterview,
  createVersion,
  day,
} from '~/lib/db/__tests__/database/versionFixture';

import { listInterviewsToExport } from '../interviews';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }));
vi.mock('~/lib/cache', () => ({ safeCacheTag: vi.fn() }));

const time = day(1);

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
  await createInterview('a', { finishTime: time });
  await createInterview('b', { finishTime: time });
  await createInterview('b', { finishTime: time });
  await createInterview('other', { finishTime: time });

  expect(await listInterviewsToExport()).toEqual([
    { lineageId: 'a', count: 3, versions: [1, 2] },
    { lineageId: 'other', count: 1, versions: [1] },
  ]);
});

it('leaves out interviews in progress, exported interviews and test interviews', async () => {
  await createVersion('a');
  await createInterview('a');
  await createInterview('a', { finishTime: time, exportTime: time });
  await createInterview('a', { finishTime: time, isSynthetic: true });

  expect(await listInterviewsToExport()).toEqual([]);
});
