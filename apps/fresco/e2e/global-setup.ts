import { cp, rm } from 'node:fs/promises';
import path from 'node:path';
import { env } from 'node:process';

import {
  connectTo,
  createDatabase,
  deployMigrations,
} from '~/lib/db/__tests__/database/testDatabase';
import { allowBrowsers, createGarageClient } from '~/scripts/garage';

import { APP_DIRECTORY, compose, SERVER_DIRECTORY } from './fixtures/services';

const addressOf = async (service: string, port: number) =>
  (await compose('port', service, String(port))).replace(
    '127.0.0.1',
    'localhost',
  );

async function createTemplate(serverUrl: string) {
  const { name, url } = await createDatabase(serverUrl);
  await deployMigrations(url);
  const db = connectTo(url);
  await db.appSettings.create({
    data: { key: 'initializedAt', value: new Date().toISOString() },
  });
  await db.$disconnect();
  return name;
}

/** Puts the files of the build where the Dockerfile puts them. */
async function assembleServer() {
  for (const [from, to] of [
    ['.next/static', '.next/static'],
    ['public', 'public'],
  ] as const) {
    const target = path.join(SERVER_DIRECTORY, to);
    await rm(target, { recursive: true, force: true });
    await cp(path.join(APP_DIRECTORY, from), target, { recursive: true });
  }
}

const removeServices = () =>
  compose('down', '--volumes', '--remove-orphans', '--timeout', '1');

export default async function globalSetup() {
  await assembleServer();
  await removeServices();
  try {
    const inContainer = env.E2E_BROWSERS === 'container';
    await compose(
      'up',
      '--detach',
      '--wait',
      'garage',
      'postgres',
      ...(inContainer ? ['browsers'] : []),
    );
    if (inContainer) {
      env.E2E_BROWSER_SERVER = `ws://${await addressOf('browsers', 3000)}/`;
    }
    const s3Endpoint = `http://${await addressOf('garage', 3900)}`;
    const databaseServer = `postgresql://postgres@${await addressOf('postgres', 5432)}/postgres`;
    const client = createGarageClient(s3Endpoint);
    await allowBrowsers(client);
    client.destroy();
    env.E2E_S3_ENDPOINT = s3Endpoint;
    env.E2E_DATABASE_SERVER = databaseServer;
    env.E2E_DATABASE_TEMPLATE = await createTemplate(databaseServer);
  } catch (error) {
    await removeServices();
    throw error;
  }
  return removeServices;
}
