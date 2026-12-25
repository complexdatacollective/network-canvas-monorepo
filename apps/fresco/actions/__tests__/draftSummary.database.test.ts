import { beforeEach, expect, it, vi } from 'vitest';

import { readDraftSummary } from '~/actions/draftSummary';
import { prisma } from '~/lib/db';

const { requireApiAuth } = vi.hoisted(() => ({ requireApiAuth: vi.fn() }));

vi.mock('~/lib/auth/guards', () => ({ requireApiAuth }));

const lineageId = 'study';

beforeEach(async () => {
  requireApiAuth.mockReset().mockResolvedValue({ user: { userId: 'u' } });
  await prisma.protocolDraft.deleteMany();
  await prisma.protocolDraft.create({
    data: { lineageId, sections: {}, sequence: 7, cleanSequence: 4 },
  });
});

it('counts the changes that are stored now', async () => {
  expect(await readDraftSummary(lineageId)).toMatchObject({
    changedSincePublish: 3,
  });
  await prisma.protocolDraft.update({
    where: { lineageId },
    data: { sequence: 9 },
  });
  expect(await readDraftSummary(lineageId)).toMatchObject({
    changedSincePublish: 5,
  });
});

it('is null for a protocol without a draft', async () => {
  expect(await readDraftSummary('other')).toBeNull();
});

it('reads nothing for somebody who is not signed in', async () => {
  requireApiAuth.mockRejectedValue(new Error('Unauthorized'));
  await expect(readDraftSummary(lineageId)).rejects.toThrow('Unauthorized');
});
