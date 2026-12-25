import { cp, rm } from 'node:fs/promises';
import path from 'node:path';
import { env } from 'node:process';

import { PutBucketCorsCommand, S3Client } from '@aws-sdk/client-s3';

import {
  connectTo,
  createDatabase,
  deployMigrations,
} from '~/lib/db/__tests__/database/testDatabase';

import {
  APP_DIRECTORY,
  compose,
  S3_ACCESS_KEY_ID,
  S3_BUCKET,
  S3_REGION,
  S3_SECRET_ACCESS_KEY,
  SERVER_DIRECTORY,
} from './fixtures/services';

const addressOf = async (service: string, port: number) =>
  (await compose('port', service, String(port))).replace(
    '127.0.0.1',
    'localhost',
  );

/** Lets a page of any test server upload to the store and read from it. */
async function allowBrowsers(endpoint: string) {
  const client = new S3Client({
    endpoint,
    region: S3_REGION,
    credentials: {
      accessKeyId: S3_ACCESS_KEY_ID,
      secretAccessKey: S3_SECRET_ACCESS_KEY,
    },
    forcePathStyle: true,
  });
  await client.send(
    new PutBucketCorsCommand({
      Bucket: S3_BUCKET,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedOrigins: ['*'],
            AllowedMethods: ['GET', 'PUT', 'HEAD'],
            AllowedHeaders: ['*'],
            ExposeHeaders: ['ETag'],
          },
        ],
      },
    }),
  );
  client.destroy();
}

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
    await allowBrowsers(s3Endpoint);
    env.E2E_S3_ENDPOINT = s3Endpoint;
    env.E2E_DATABASE_SERVER = databaseServer;
    env.E2E_DATABASE_TEMPLATE = await createTemplate(databaseServer);
  } catch (error) {
    await removeServices();
    throw error;
  }
  return removeServices;
}
