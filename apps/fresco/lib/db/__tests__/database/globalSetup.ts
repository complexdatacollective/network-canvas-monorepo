import { env } from 'node:process';

import type { TestProject } from 'vitest/node';

import { createDatabase, deployMigrations, dropTemplate } from './testDatabase';

async function createMigratedDatabase(serverUrl: string | undefined) {
  if (!serverUrl) {
    throw new Error(
      'The database tests need TEST_DATABASE_URL, the address of a PostgreSQL server on which they may create databases.',
    );
  }

  const { name, url } = await createDatabase(serverUrl);
  const drop = () => dropTemplate(serverUrl, name);
  try {
    await deployMigrations(url);
  } catch (error) {
    await drop();
    throw error;
  }
  return { serverUrl, name, drop };
}

/** Migrates one database, which each test file then gets a copy of. */
export default async function setup(project: TestProject) {
  try {
    const template = await createMigratedDatabase(env.TEST_DATABASE_URL);
    project.provide('databaseServerUrl', template.serverUrl);
    project.provide('databaseTemplate', template.name);
    return template.drop;
  } catch (error) {
    // Vitest cannot print an error thrown here: Next.js replaces how errors are
    // printed, and that fails on a global setup file.
    project.vitest.logger.error(
      error instanceof Error ? error.message : String(error),
    );
    throw error;
  }
}
