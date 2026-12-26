import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import { protocolSections } from '@codaco/protocol-builder-core/sections/protocol-sections';
import { prisma } from '~/lib/db';

import { acquireLease } from '../lease';
import type { Editor, Person } from '../types';

export const ada: Person = { userId: 'ada', username: 'ada', tabId: 'ada-1' };
export const ben: Person = { userId: 'ben', username: 'ben', tabId: 'ben-1' };

export async function clearDrafts() {
  await prisma.protocolDraft.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.user.deleteMany();
  await prisma.user.createMany({
    data: [ada, ben].map(({ userId, username }) => ({ id: userId, username })),
  });
}

export const createDraft = (lineageId: string) => {
  const sections = Object.fromEntries(
    [...protocolSections(createEmptyProtocol({ name: 'Study' }))].map(
      ([id, document]) => [id, { document, sequence: '0' }],
    ),
  );
  return prisma.$executeRaw`
    INSERT INTO "ProtocolDraft" ("lineageId", name, sections, "updatedAt")
    VALUES (${lineageId}, 'Study', ${JSON.stringify(sections)}::jsonb,
            '2026-01-01')`;
};

/** Gives `person` the lease of the draft. */
export const editAs = async (
  lineageId: string,
  person = ada,
  takeOver = false,
): Promise<Editor> => {
  const lease = await acquireLease(lineageId, person, { takeOver });
  if (lease.status !== 'acquired') throw new Error(lease.status);
  return lease.editor;
};

export const expireLease = (lineageId: string) => prisma.$executeRaw`
  UPDATE "ProtocolEditLease"
  SET "expiresAt" = timezone('utc', clock_timestamp()) - interval '1 second'
  WHERE "lineageId" = ${lineageId}`;

export const makeIdle = (lineageId: string, minutes: number) =>
  prisma.$executeRaw`
    UPDATE "ProtocolEditLease"
    SET "lastActivityAt" = timezone('utc', clock_timestamp())
                           - ${minutes} * interval '1 minute'
    WHERE "lineageId" = ${lineageId}`;

export const wait = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));
