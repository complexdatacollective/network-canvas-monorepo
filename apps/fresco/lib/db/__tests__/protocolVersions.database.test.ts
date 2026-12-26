import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';

import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';

import {
  connectTo,
  createDatabase,
  deployMigrations,
  deployMigrationsBefore,
  dropDatabase,
  prismaCli,
} from './database/testDatabase';

const MIGRATION = '20261224120000_add_protocol_versions_and_drafts';

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

// The columns that a server from before protocol versions writes.
const insertAsOldServer = (
  client: Pick<typeof prisma, '$executeRaw'>,
  row: { id: string; hash: string; schemaVersion: number },
) => client.$executeRaw`
  INSERT INTO "Protocol"
    (id, hash, name, "schemaVersion", description, "importedAt", "lastModified",
     stages, codebook, experiments, "originalFileKey", "originalFileUrl")
  VALUES
    (${row.id}, ${row.hash}, 'Study.netcanvas', ${row.schemaVersion}, 'About it',
     '2026-01-02T03:04:05.678', '2025-12-31T23:59:59.999',
     '[{"id":"s1","type":"Information"}]', '{"node":{}}',
     '{"encryptedVariables":true}', ${`${row.id}.netcanvas`}, '/api/assets/x')`;

describe('the migration on a database that has rows', () => {
  const serverUrl = inject('databaseServerUrl');
  let database: { name: string; url: string };
  let client: ReturnType<typeof connectTo>;

  const TABLES = [
    'User',
    'Protocol',
    'Asset',
    '_AssetToProtocol',
    'Participant',
    'Interview',
    'Events',
  ];

  // Every table as JSON text, so that any changed value shows.
  async function readTables(columns?: Map<string, string[]>) {
    const contents = new Map<string, unknown[]>();
    for (const table of TABLES) {
      const rows = await client.$queryRawUnsafe<{ row: object }[]>(
        `SELECT to_jsonb(t) AS row FROM "${table}" t ORDER BY to_jsonb(t)->>'id', to_jsonb(t)->>'key', to_jsonb(t)::text`,
      );
      const kept = columns?.get(table);
      contents.set(
        table,
        rows.map(({ row }) =>
          kept
            ? Object.fromEntries(
                Object.entries(row).filter(([name]) => kept.includes(name)),
              )
            : row,
        ),
      );
    }
    return contents;
  }

  beforeAll(async () => {
    database = await createDatabase(serverUrl);
    client = connectTo(database.url);
    await deployMigrationsBefore(database.url, MIGRATION);
  });

  afterAll(async () => {
    await client.$disconnect();
    await dropDatabase(serverUrl, database.name);
  });

  it('leaves every existing column of every row as it was', async () => {
    await client.$executeRaw`INSERT INTO "User" (id, username) VALUES ('u1', 'ada')`;
    await insertAsOldServer(client, { id: 'p8', hash: 'h8', schemaVersion: 8 });
    await insertAsOldServer(client, { id: 'p9', hash: 'h9', schemaVersion: 9 });
    await client.$executeRaw`
      INSERT INTO "Asset" (key, "assetId", name, type, url, size, value)
      VALUES ('k1', 'a1', 'map.png', 'image', '/x', 12, NULL),
             ('k2', 'a2', 'token', 'apikey', '', 0, 'value')`;
    await client.$executeRaw`
      INSERT INTO "_AssetToProtocol" ("A", "B")
      VALUES ('k1', 'p8'), ('k1', 'p9'), ('k2', 'p9')`;
    await client.$executeRaw`
      INSERT INTO "Participant" (id, identifier) VALUES ('c1', 'P-1')`;
    await client.$executeRaw`
      INSERT INTO "Interview"
        (id, "lastUpdated", network, "participantId", "protocolId", "currentStep")
      VALUES
        ('i1', '2026-02-02T00:00:00', '{"nodes":[],"edges":[],"ego":{}}', 'c1', 'p8', 3),
        ('i2', '2026-02-03T00:00:00', '{"nodes":[],"edges":[],"ego":{}}', 'c1', 'p9', 0)`;
    await client.$executeRaw`
      INSERT INTO "Events" (id, type, message)
      VALUES ('e1', 'Protocol Installed', 'User ada installed a protocol')`;

    const before = await readTables();
    const columns = new Map(
      [...before].map(([table, rows]) => {
        expect(rows, `${table} has rows to compare`).not.toHaveLength(0);
        return [table, Object.keys(Object(rows[0]))];
      }),
    );

    await deployMigrations(database.url);

    expect(await readTables(columns)).toEqual(before);
  });

  it('leaves a database that agrees with the Prisma schema', async () => {
    // Exits with 2 when they differ, which rejects.
    const { stdout } = await prismaCli(database.url, [
      'migrate',
      'diff',
      '--from-schema',
      './lib/db/schema.prisma',
      '--to-config-datasource',
      '--exit-code',
    ]);
    expect(stdout).toContain('No difference detected');
  });
});

describe('rows stored by an older server', () => {
  it('are accepted, and read as having no version columns', async () => {
    await insertAsOldServer(prisma, {
      id: 'old',
      hash: 'old-hash',
      schemaVersion: 9,
    });

    expect(
      await prisma.protocol.findUniqueOrThrow({ where: { id: 'old' } }),
    ).toMatchObject({
      lineageId: null,
      versionNumber: null,
      publishedAt: null,
      liveSince: null,
      ownName: null,
      assetManifest: null,
    });
  });

  it('may not share a hash at schema 8, and may at schema 9', async () => {
    await insertAsOldServer(prisma, {
      id: 'eight',
      hash: 'shared-8',
      schemaVersion: 8,
    });
    await expect(
      prisma.protocol.create({
        data: {
          hash: 'shared-8',
          name: 'Again',
          schemaVersion: 8,
          lastModified: new Date(),
          stages: [],
          codebook: {},
        },
      }),
    ).rejects.toSatisfy(isUniqueViolation);

    await insertAsOldServer(prisma, {
      id: 'nine',
      hash: 'shared-9',
      schemaVersion: 9,
    });
    await insertAsOldServer(prisma, {
      id: 'nine-again',
      hash: 'shared-9',
      schemaVersion: 9,
    });
    expect(await prisma.protocol.count({ where: { hash: 'shared-9' } })).toBe(
      2,
    );
  });
});

describe('a lineage with two versions', () => {
  const version = (id: string, versionNumber: number) => ({
    id,
    lineageId: 'first',
    versionNumber,
    hash: `hash-${id}`,
    name: 'Study',
    schemaVersion: 9,
    lastModified: new Date(),
    stages: [],
    codebook: {},
  });

  it('cannot lose version 1 alone, or have one version number twice', async () => {
    await prisma.protocol.create({ data: version('first', 1) });
    await prisma.protocol.create({ data: version('second', 2) });

    await expect(
      prisma.protocol.create({ data: version('third', 2) }),
    ).rejects.toSatisfy(isUniqueViolation);

    await expect(
      prisma.protocol.deleteMany({ where: { id: 'first' } }),
    ).rejects.toThrow(/Protocol_lineageId_fkey/);
    expect(await prisma.protocol.count({ where: { lineageId: 'first' } })).toBe(
      2,
    );

    const removed = await prisma.protocol.deleteMany({
      where: { lineageId: 'first' },
    });
    expect(removed.count).toBe(2);
  });
});
