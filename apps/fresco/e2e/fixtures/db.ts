import { randomUUID } from 'node:crypto';

import { createId } from '@paralleldrive/cuid2';

import { protocolSections } from '@codaco/protocol-builder-core/sections/protocol-sections';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import type { connectTo } from '~/lib/db/__tests__/database/testDatabase';

export type Database = ReturnType<typeof connectTo>;

const SESSION_MS = 24 * 60 * 60 * 1000;

/** Creates an account without a password, and a session for it. */
export async function createSession(db: Database, username: string) {
  const id = randomUUID();
  const expires = Date.now() + SESSION_MS;
  await db.session.create({
    data: {
      id,
      active_expires: expires,
      idle_expires: expires,
      user: {
        connectOrCreate: { where: { username }, create: { username } },
      },
    },
  });
  return id;
}

/** Stores a protocol that has a draft and no version. */
export async function createDraft(db: Database, protocol: CurrentProtocol) {
  const lineageId = createId();
  const sections = Object.fromEntries(
    Array.from(protocolSections(protocol), ([id, document]) => [
      id,
      { document, sequence: '0' },
    ]),
  );
  // Prisma's type of a JSON value refuses the document of a section.
  await db.$executeRaw`
    INSERT INTO "ProtocolDraft" ("lineageId", name, sections, "updatedAt")
    VALUES (${lineageId}, ${protocol.name}, ${JSON.stringify(sections)}::jsonb,
            timezone('utc', clock_timestamp()))`;
  return lineageId;
}

/** Ends the lease now, as when nothing was heard of its holder for a while. */
export const endLease = (db: Database, lineageId: string) =>
  db.$executeRaw`
    UPDATE "ProtocolEditLease"
    SET "expiresAt" = timezone('utc', clock_timestamp()) - interval '1 second'
    WHERE "lineageId" = ${lineageId}`;

/** The names of the stages in the draft. */
export async function stageNames(db: Database, lineageId: string) {
  const rows = await db.$queryRaw<{ label: string }[]>`
    SELECT value->'document'->>'label' AS label
    FROM "ProtocolDraft", jsonb_each(sections)
    WHERE "lineageId" = ${lineageId} AND key LIKE 'stage:%'
    ORDER BY label`;
  return rows.map(({ label }) => label);
}
