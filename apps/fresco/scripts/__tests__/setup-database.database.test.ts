import { execFile } from 'node:child_process';
import { cp, mkdtemp, rm, symlink } from 'node:fs/promises';
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { env } from 'node:process';
import { text } from 'node:stream/consumers';
import { promisify } from 'node:util';

import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { prisma } from '~/lib/db';
import { connectTo } from '~/lib/db/__tests__/database/testDatabase';
import { sweepAtSetup } from '~/scripts/sweep-at-setup';

const run = promisify(execFile);
const APP = path.resolve(import.meta.dirname, '../..');

// The source files that the Dockerfile copies into the image for the startup
// scripts, so that one which is missing there is missing here too.
const IN_IMAGE = [
  'scripts',
  'lib/db',
  'lib/storage',
  'prisma.config.ts',
  'package.json',
  'env.js',
  'tsconfig.json',
];

let image: string;
let answer: { status: number; body: string } | null;
const requests: string[] = [];

async function answerRequest(
  request: IncomingMessage,
  response: ServerResponse,
) {
  requests.push(`${request.method} ${request.url} ${await text(request)}`);
  if (!answer) return;
  response.writeHead(answer.status, { 'content-type': 'application/xml' });
  response.end(answer.body);
}

const storage = createServer(
  (request, response) => void answerRequest(request, response),
);

beforeAll(async () => {
  image = await mkdtemp(path.join(tmpdir(), 'fresco-setup-'));
  for (const file of IN_IMAGE) {
    await cp(path.join(APP, file), path.join(image, file), { recursive: true });
  }
  await symlink(
    path.join(APP, 'node_modules'),
    path.join(image, 'node_modules'),
  );
  await new Promise<void>((resolve) =>
    storage.listen(0, '127.0.0.1', () => resolve()),
  );
});

afterAll(async () => {
  storage.close();
  await rm(image, { recursive: true, force: true });
});

beforeEach(async () => {
  requests.length = 0;
  answer = { status: 200, body: '<DeleteResult></DeleteResult>' };
  const address = storage.address();
  const port = typeof address === 'object' ? address?.port : undefined;

  await prisma.unreferencedFile.deleteMany();
  await prisma.appSettings.deleteMany();
  await prisma.appSettings.createMany({
    data: [
      { key: 'storageProvider', value: 's3' },
      { key: 's3Endpoint', value: `http://127.0.0.1:${port}` },
      { key: 's3PublicUrl', value: 'https://fresco.example.org' },
      { key: 's3Bucket', value: 'assets' },
      { key: 's3Region', value: 'us-east-1' },
      { key: 's3AccessKeyId', value: 'example' },
      { key: 's3SecretAccessKey', value: 'example' },
    ],
  });
  await prisma.unreferencedFile.createMany({
    data: [
      { key: 'due.png', deleteAfter: new Date(Date.now() - 60_000) },
      { key: 'waiting.png', deleteAfter: new Date(Date.now() + 60_000) },
    ],
  });
});

const setUp = (variables: Record<string, string> = {}) =>
  run(
    path.join(APP, 'node_modules/.bin/tsx'),
    [path.join(image, 'scripts/setup-database.ts')],
    { cwd: image, env: { ...env, ...variables } },
  );

const storedKeys = async () =>
  (await prisma.unreferencedFile.findMany({ orderBy: { key: 'asc' } })).map(
    ({ key }) => key,
  );

it('deletes the files that are due, with what the image contains', async () => {
  await setUp();

  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatch(/^POST \/assets\/?\?delete/);
  expect(requests[0]).toContain('<Key>due.png</Key>');
  expect(requests[0]).not.toContain('waiting.png');
  expect(await storedKeys()).toEqual(['waiting.png']);
});

it('succeeds when storage refuses, and keeps the file for a later sweep', async () => {
  answer = { status: 403, body: '<Error><Code>AccessDenied</Code></Error>' };
  await setUp();

  expect(requests).toHaveLength(1);
  expect(await storedKeys()).toEqual(['due.png', 'waiting.png']);
});

it('deletes nothing for a preview, whose storage is that of another database', async () => {
  await setUp({ PREVIEW_DATABASE_BRANCH: 'preview/a-branch' });

  expect(requests).toEqual([]);
  expect(await storedKeys()).toEqual(['due.png', 'waiting.png']);
});

// The last test, because the SDK sends its abandoned request again.
it('gives up when storage does not answer', async () => {
  answer = null;
  const client = connectTo(env.DATABASE_URL ?? '');
  try {
    await sweepAtSetup(client, {
      previewDatabaseBranch: undefined,
      timeoutMs: 1000,
    });
  } finally {
    await client.$disconnect();
    storage.closeAllConnections();
  }
  expect(await storedKeys()).toEqual(['due.png', 'waiting.png']);
});
