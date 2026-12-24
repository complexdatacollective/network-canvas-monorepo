/* eslint-disable no-console */
import dotenv from 'dotenv';

dotenv.config();

import { execSync, spawnSync } from 'child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '~/lib/db/generated/client';

import {
  applyMigrations,
  BASELINE_MIGRATION,
  FailedMigrationError,
} from './database-migrations';
import { migrateInterviewCategoricals } from './migrate-interview-categoricals';
import { sweepAtSetup } from './sweep-at-setup';

// CLI scripts must use the PG adapter directly because the Neon serverless
// adapter doesn't work in CLI/Node.js context (only in serverless runtimes)
const adapter = new PrismaPg({
  // eslint-disable-next-line no-process-env
  connectionString: process.env.DATABASE_URL,
});
const prisma = new PrismaClient({ adapter });

type TableRow = {
  table_name: string;
};

type MigrationRow = {
  migration_name: string;
};

function checkForNeededMigrations(): boolean {
  const command = 'npx';
  const args = [
    'prisma',
    'migrate',
    'diff',
    '--from-schema',
    './lib/db/schema.prisma',
    '--to-config-datasource',
    '--exit-code',
  ];

  console.log(`Running: ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, { encoding: 'utf-8' });

  if (result.error) {
    console.error('Failed to spawn command:', result.error);
    throw result.error;
  }

  if (result.stdout) console.log('stdout:', result.stdout);
  if (result.stderr) console.log('stderr:', result.stderr);
  console.log('Exit code:', result.status);

  if (result.status === 0) {
    console.log('No differences between DB and schema detected.');
    return false;
  } else if (result.status === 2) {
    console.log('There are differences between the schemas.');
    return true;
  }

  throw new Error(`prisma migrate diff failed with exit code ${result.status}`);
}

const MIGRATIONS_DIRECTORY = path.join(
  import.meta.dirname,
  '..',
  'lib',
  'db',
  'migrations',
);

function listLocalMigrations(): string[] {
  return readdirSync(MIGRATIONS_DIRECTORY, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(
          path.join(MIGRATIONS_DIRECTORY, entry.name, 'migration.sql'),
        ),
    )
    .map((entry) => entry.name);
}

async function listTables(): Promise<string[]> {
  const tables = await prisma.$queryRaw<TableRow[]>`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`;
  return tables.map((table) => table.table_name);
}

async function listAppliedMigrations(): Promise<string[]> {
  const rows = await prisma.$queryRaw<MigrationRow[]>`
    SELECT migration_name
    FROM "_prisma_migrations"
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
  return rows.map((row) => row.migration_name);
}

async function listFailedMigrations(): Promise<string[]> {
  const rows = await prisma.$queryRaw<MigrationRow[]>`
    SELECT migration_name
    FROM "_prisma_migrations"
    WHERE finished_at IS NULL AND rolled_back_at IS NULL`;
  return rows.map((row) => row.migration_name);
}

async function handleMigrations(): Promise<void> {
  try {
    console.log('Starting migration process...');

    await applyMigrations({
      listTables,
      resolveBaseline: () =>
        execSync(`npx prisma migrate resolve --applied ${BASELINE_MIGRATION}`, {
          stdio: 'inherit',
        }),
      schemaDiffers: checkForNeededMigrations,
      appliedMigrations: listAppliedMigrations,
      failedMigrations: listFailedMigrations,
      localMigrations: listLocalMigrations,
      deploy: () => execSync('npx prisma migrate deploy', { stdio: 'inherit' }),
      log: (message) => console.log(message),
    });
  } catch (error) {
    if (error instanceof FailedMigrationError) {
      console.error(error.message);
    } else {
      console.error('Error during migration process:', error);
    }
    process.exit(1);
  }
}

// Generous ceiling for the one-time data migration, which runs at deploy time
// with no concurrent app traffic. If a deployment exceeds it, raise this rather
// than splitting the migration across transactions.
const DATA_MIGRATION_TIMEOUT_MS = 1000 * 60 * 30;

// Stored protocols and their interviews are never upgraded here. Each one stays
// at the schema version it was imported at and runs in the interview bundled
// for that version (`lib/schema-8/version.ts`); a researcher upgrades a
// protocol by choosing to when they import it.
let setupFailed = false;

try {
  await handleMigrations();

  // One transaction, so a failure rolls the whole data migration back rather
  // than leaving the previous Fresco version, which keeps serving when the
  // deploy aborts, reading half-converted networks.
  await prisma.$transaction(
    async (tx) => {
      await migrateInterviewCategoricals(tx);
    },
    { timeout: DATA_MIGRATION_TIMEOUT_MS },
  );

  await sweepAtSetup(prisma, {
    // eslint-disable-next-line no-process-env
    previewDatabaseBranch: process.env.PREVIEW_DATABASE_BRANCH,
  });
} catch (error) {
  console.error('Error during database setup:', error);
  setupFailed = true;
} finally {
  await prisma.$disconnect();
}

// Explicit, because a request to storage that was given up on would otherwise
// keep the process running.
process.exit(setupFailed ? 1 : 0);
