import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { env } from 'node:process';
import { promisify } from 'node:util';

import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '~/lib/db/generated/client';

const run = promisify(execFile);

const APP_DIRECTORY = path.resolve(import.meta.dirname, '../../../..');
const DATABASE_DIRECTORY = path.join(APP_DIRECTORY, 'lib/db');
const PRISMA = path.join(APP_DIRECTORY, 'node_modules/.bin/prisma');

export const connectTo = (connectionString: string) =>
  new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function onServer(serverUrl: string, statements: string[]) {
  const server = connectTo(serverUrl);
  try {
    for (const statement of statements) {
      await server.$executeRawUnsafe(statement);
    }
  } finally {
    await server.$disconnect();
  }
}

/**
 * Creates a database, as a copy of `template` when one is given, whose name
 * the copy's name then starts with. Its time zone is never UTC, so SQL that
 * takes the server's local time for UTC fails here.
 */
export async function createDatabase(serverUrl: string, template?: string) {
  const suffix = randomBytes(6).toString('hex');
  const name = `${template ?? 'fresco_data_test'}_${suffix}`;
  await onServer(serverUrl, [
    `CREATE DATABASE "${name}"${template ? ` TEMPLATE "${template}"` : ''}`,
    `ALTER DATABASE "${name}" SET timezone TO 'Africa/Johannesburg'`,
  ]);
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  return { name, url: url.href };
}

export const dropDatabase = (serverUrl: string, name: string) =>
  onServer(serverUrl, [`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`]);

/** Drops a template and every copy of it that is left. */
export async function dropTemplate(serverUrl: string, template: string) {
  const server = connectTo(serverUrl);
  try {
    const databases = await server.$queryRaw<{ name: string }[]>`
      SELECT datname AS name FROM pg_database
      WHERE starts_with(datname, ${template})`;
    for (const { name } of databases) await dropDatabase(serverUrl, name);
  } finally {
    await server.$disconnect();
  }
}

export async function prismaCli(databaseUrl: string, args: string[]) {
  return run(PRISMA, args, {
    cwd: APP_DIRECTORY,
    env: {
      ...env,
      DATABASE_URL: databaseUrl,
      DATABASE_URL_UNPOOLED: databaseUrl,
      SKIP_ENV_VALIDATION: 'true',
    },
  });
}

export const deployMigrations = (databaseUrl: string) =>
  prismaCli(databaseUrl, ['migrate', 'deploy']);

/** Applies the migrations that sort before `migration`, and no others. */
export async function deployMigrationsBefore(
  databaseUrl: string,
  migration: string,
) {
  const directory = await mkdtemp(path.join(tmpdir(), 'fresco-migrations-'));
  try {
    const source = path.join(DATABASE_DIRECTORY, 'migrations');
    const target = path.join(directory, 'migrations');
    await mkdir(target);
    const earlier = (await readdir(source)).filter(
      (name) => name === 'migration_lock.toml' || name < migration,
    );
    for (const name of earlier) {
      await cp(path.join(source, name), path.join(target, name), {
        recursive: true,
      });
    }
    const config = path.join(directory, 'prisma.config.mjs');
    await writeFile(
      config,
      `export default ${JSON.stringify({
        schema: path.join(DATABASE_DIRECTORY, 'schema.prisma'),
        migrations: { path: target },
        datasource: { url: databaseUrl },
      })};`,
    );
    await prismaCli(databaseUrl, ['migrate', 'deploy', '--config', config]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
