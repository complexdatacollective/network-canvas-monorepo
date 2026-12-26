import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { env } from 'node:process';

import {
  type BrowserContext,
  test as base,
  type Browser,
  expect,
  type Page,
} from 'playwright/test';

import {
  connectTo,
  createDatabase,
  dropDatabase,
} from '~/lib/db/__tests__/database/testDatabase';
import {
  S3_ACCESS_KEY_ID,
  S3_BUCKET,
  S3_REGION,
  S3_SECRET_ACCESS_KEY,
} from '~/scripts/garage';

import { createSession, type Database } from './db';
import { SERVER_DIRECTORY, services } from './services';

const FIRST_PORT = 3101;

type Options = {
  /** Whether the installation was set up and has the account "ada". */
  configured: boolean;
  /** Whether an account with a password must have two-factor authentication. */
  requiresTwoFactor: boolean;
};

type Fixtures = {
  /** The database of this test, which starts empty. */
  db: Database;
  /** The address of this test's own Fresco: the server of the Docker image. */
  fresco: string;
  /** A second person, "ben", who is signed in with a browser of their own. */
  secondPage: Page;
  /** A person who takes part in an interview, and has no account. */
  participantPage: Page;
};

export const signIn = async (
  context: BrowserContext,
  db: Database,
  url: string,
  username: string,
) =>
  context.addCookies([
    { name: 'auth_session', value: await createSession(db, username), url },
  ]);

/** Playwright cannot answer the window in which a person chooses a folder. */
const downloadFiles = (context: BrowserContext) =>
  context.addInitScript(() => {
    Reflect.deleteProperty(window, 'showSaveFilePicker');
  });

async function newContext(browser: Browser, page: Page, url: string) {
  const viewport = page.viewportSize();
  return browser.newContext({
    baseURL: url,
    viewport,
    reducedMotion: 'reduce',
    locale: 'en-US',
  });
}

async function startServer(
  databaseUrl: string,
  port: number,
  requiresTwoFactor: boolean,
) {
  const url = `http://localhost:${port}`;
  const output: string[] = [];
  const server = spawn('node', ['server.js'], {
    cwd: SERVER_DIRECTORY,
    env: {
      PATH: env.PATH,
      NODE_ENV: 'production',
      HOSTNAME: 'localhost',
      PORT: String(port),
      PUBLIC_URL: url,
      DATABASE_URL: databaseUrl,
      DATABASE_URL_UNPOOLED: databaseUrl,
      COOKIE_SECURE: 'false',
      REQUIRE_TWO_FACTOR: String(requiresTwoFactor),
      DISABLE_ANALYTICS: 'true',
      NEXT_TELEMETRY_DISABLED: '1',
      STORAGE_PROVIDER: 's3',
      S3_ENDPOINT: services().s3Endpoint,
      S3_PUBLIC_URL: services().s3Endpoint,
      S3_BUCKET,
      S3_REGION,
      S3_ACCESS_KEY_ID,
      S3_SECRET_ACCESS_KEY,
    },
  });
  const exited = once(server, 'exit');
  const ready = new Promise<void>((resolve, reject) => {
    const read = (chunk: Buffer) => {
      output.push(chunk.toString());
      if (output.join('').includes('Ready in')) resolve();
    };
    server.stdout.on('data', read);
    server.stderr.on('data', read);
    void exited.then(() =>
      reject(new Error(`Fresco stopped:\n${output.join('')}`)),
    );
  });
  await ready;
  return {
    url,
    output: () => output.join(''),
    stop: async () => {
      server.kill('SIGKILL');
      await exited;
    },
  };
}

export const test = base.extend<Options & Fixtures>({
  configured: [true, { option: true }],
  requiresTwoFactor: [false, { option: true }],

  db: async ({ configured }, provide) => {
    const { databaseServer, databaseTemplate } = services();
    const { name, url } = await createDatabase(
      databaseServer,
      databaseTemplate,
    );
    const db = connectTo(url);
    if (configured) {
      await db.appSettings.create({
        data: { key: 'configured', value: 'true' },
      });
    }
    await provide(db);
    await db.$disconnect();
    await dropDatabase(databaseServer, name);
  },

  fresco: async ({ db, requiresTwoFactor }, provide, testInfo) => {
    const [row] = await db.$queryRaw<{ name: string }[]>`
      SELECT current_database() AS name`;
    if (!row) throw new Error('The database has no name');
    const databaseUrl = new URL(services().databaseServer);
    databaseUrl.pathname = `/${row.name}`;
    const server = await startServer(
      databaseUrl.href,
      FIRST_PORT + testInfo.parallelIndex,
      requiresTwoFactor,
    );
    await provide(server.url);
    await server.stop();
    if (testInfo.status !== testInfo.expectedStatus) {
      await testInfo.attach('server', {
        body: server.output(),
        contentType: 'text/plain',
      });
    }
  },

  baseURL: ({ fresco }, provide) => provide(fresco),

  context: async ({ context, configured, db, fresco }, provide) => {
    if (configured) await signIn(context, db, fresco, 'ada');
    await downloadFiles(context);
    await provide(context);
  },

  secondPage: async ({ browser, page, db, fresco }, provide) => {
    const context = await newContext(browser, page, fresco);
    await signIn(context, db, fresco, 'ben');
    await downloadFiles(context);
    await provide(await context.newPage());
    await context.close();
  },

  participantPage: async ({ browser, page, fresco }, provide) => {
    const context = await newContext(browser, page, fresco);
    await provide(await context.newPage());
    await context.close();
  },
});

export { expect };

/** Where a participant starts or resumes an interview on a protocol. */
export const interviewAddress = (lineageId: string, participant: string) =>
  `/onboard/${lineageId}?participantIdentifier=${participant}`;
