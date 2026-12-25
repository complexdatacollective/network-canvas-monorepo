import { beforeEach, expect, it, vi } from 'vitest';

import { readDraftSummary } from '~/actions/draftSummary';
import { prisma } from '~/lib/db';
import { createVersion } from '~/lib/db/__tests__/database/versionFixture';

const { requireApiAuth } = vi.hoisted(() => ({ requireApiAuth: vi.fn() }));

vi.mock('~/lib/auth/guards', () => ({ requireApiAuth }));

const lineageId = 'study';

beforeEach(async () => {
  requireApiAuth.mockReset().mockResolvedValue({ user: { userId: 'u' } });
  await prisma.protocolDraft.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.protocolDraft.create({
    data: { lineageId, sections: {}, sequence: 7, cleanSequence: 4 },
  });
});

it('counts the changes that are stored now', async () => {
  expect(await readDraftSummary(lineageId, 'draft')).toMatchObject({
    changedSincePublish: 3,
  });
  await prisma.protocolDraft.update({
    where: { lineageId },
    data: { sequence: 9 },
  });
  expect(await readDraftSummary(lineageId, 'draft')).toMatchObject({
    changedSincePublish: 5,
  });
});

it('is null for a protocol without a draft', async () => {
  expect(await readDraftSummary('other', 'draft')).toBeNull();
});

it('shows a draft without changes only where that draft is open', async () => {
  await createVersion(lineageId, { versionNumber: 1, schemaVersion: 9 });
  await prisma.protocolDraft.update({
    where: { lineageId },
    data: { sequence: 7, cleanSequence: 7, baseVersionId: lineageId },
  });
  expect(await readDraftSummary(lineageId, 'v1')).toBeNull();
  expect(await readDraftSummary(lineageId, 'draft')).toMatchObject({
    changedSincePublish: 0,
  });
});

it('reads nothing for somebody who is not signed in', async () => {
  requireApiAuth.mockRejectedValue(new Error('Unauthorized'));
  await expect(readDraftSummary(lineageId, 'draft')).rejects.toThrow(
    'Unauthorized',
  );
});
