import { expect, it } from 'vitest';

import { prisma } from '~/lib/db';
import { resetDatabase } from '~/lib/db/resetDatabase';

const rowsOf = async () => {
  const tables = await prisma.$queryRaw<{ name: string }[]>`
    SELECT table_name::text AS name FROM information_schema.tables
    WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'
      AND table_name <> '_prisma_migrations'`;
  const counts = await Promise.all(
    tables.map(async ({ name }): Promise<[string, number]> => {
      const [row] = await prisma.$queryRawUnsafe<{ count: number }[]>(
        `SELECT count(*)::int AS count FROM "${name}"`,
      );
      return [name, row?.count ?? 0];
    }),
  );
  return Object.fromEntries(counts);
};

it('leaves no row in any table but the settings', async () => {
  const lineageId = 'lineage';
  await prisma.user.create({ data: { id: 'ada', username: 'ada' } });
  const protocol = {
    name: 'Study',
    schemaVersion: 9,
    lastModified: new Date(),
    stages: [],
    codebook: {},
    lineageId,
  };
  await prisma.asset.createMany({
    data: ['published', 'drafted'].map((key) => ({
      key,
      assetId: key,
      name: key,
      type: 'image',
      url: '',
      size: 1,
    })),
  });
  for (const versionNumber of [1, 2]) {
    await prisma.protocol.create({
      data: {
        ...protocol,
        id: versionNumber === 1 ? lineageId : 'second',
        hash: String(versionNumber),
        versionNumber,
        publishedById: 'ada',
        assets: { connect: { key: 'published' } },
      },
    });
  }
  await prisma.participant.create({
    data: {
      identifier: 'participant',
      interviews: { create: { network: {}, protocolId: 'second' } },
    },
  });
  // One draft of a published protocol, and one of a protocol without a version.
  for (const [id, baseVersionId] of [
    [lineageId, 'second'],
    ['unpublished', null],
  ] as const) {
    await prisma.protocolDraft.create({
      data: {
        lineageId: id,
        sections: {},
        baseVersionId,
        assets: { connect: { key: 'drafted' } },
        events: {
          create: {
            sequence: 1,
            operation: 'submit',
            requestId: 'request',
            changes: [],
            result: {},
            authorId: 'ada',
            authorName: 'ada',
          },
        },
        lease: {
          create: {
            userId: 'ada',
            username: 'ada',
            tabId: 'tab',
            expiresAt: new Date(),
            lastActivityAt: new Date(),
          },
        },
      },
    });
  }
  await prisma.unreferencedFile.create({
    data: { key: 'upload', deleteAfter: new Date() },
  });
  const before = await rowsOf();
  expect(before).toMatchObject({
    Protocol: 2,
    Interview: 1,
    ProtocolDraft: 2,
    ProtocolDraftEvent: 2,
    ProtocolEditLease: 2,
    UnreferencedFile: 1,
    _AssetToProtocol: 2,
    _AssetToProtocolDraft: 2,
  });

  await resetDatabase();

  const empty = Object.fromEntries(
    Object.keys(before).map((name) => [name, 0]),
  );
  expect(await rowsOf()).toEqual({ ...empty, AppSettings: 1 });
});
