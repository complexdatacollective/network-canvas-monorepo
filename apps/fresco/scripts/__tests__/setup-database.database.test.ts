import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, symlink } from 'node:fs/promises';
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

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { prisma } from '~/lib/db';
import { connectTo } from '~/lib/db/__tests__/database/testDatabase';
import { sweepAtSetup } from '~/scripts/sweep-at-setup';

const run = promisify(execFile);
const APP = path.resolve(import.meta.dirname, '../..');

const ManifestSchema = z.object({
  dependencies: z.record(z.string(), z.string()).default({}),
});

/**
 * The source files that the Dockerfile copies into the image for the startup
 * scripts, so that one which is missing there is missing here too. `tsconfig`
 * is left out, because only the mirrored repository has that folder.
 */
function filesInImage(dockerfile: string) {
  const files = [
    ...dockerfile.matchAll(
      /^COPY --from=builder --chown=nextjs:nodejs \/app\/(\S+) /gm,
    ),
  ]
    .flatMap(([, file]) => file ?? [])
    .filter((file) => !file.startsWith('.next/') && file !== 'tsconfig');
  if (files.length === 0) throw new Error('The Dockerfile copies no files');
  return files;
}

/**
 * The packages that the Dockerfile installs for the startup scripts, and their
 * dependencies, which npm installs beside them.
 */
async function packagesInImage(dockerfile: string) {
  const named = [...dockerfile.matchAll(/^\s+"(.+)@\$\(L?V \1\)"/gm)].flatMap(
    ([, name]) => name ?? [],
  );
  const dependencies = await Promise.all(
    named.map(async (name) => {
      const manifest = await readFile(
        path.join(APP, 'node_modules', name, 'package.json'),
        'utf8',
      );
      return Object.keys(
        ManifestSchema.parse(JSON.parse(manifest)).dependencies,
      );
    }),
  );
  return new Set([...named, ...dependencies.flat()]);
}

let image: string;
let answer: { status: number; body: string } | null;
const requests: string[] = [];

async function answerRequest(
  request: IncomingMessage,
  response: ServerResponse,
) {
  requests.push(`${request.method} ${request.url} ${await text(request)}`);
  if (!answer) return;
  response.writeHead(answer.status, {
    'content-type': answer.body.startsWith('{')
      ? 'application/json'
      : 'application/xml',
  });
  response.end(answer.body);
}

const storage = createServer(
  (request, response) => void answerRequest(request, response),
);

beforeAll(async () => {
  image = await mkdtemp(path.join(tmpdir(), 'fresco-setup-'));
  const dockerfile = await readFile(path.join(APP, 'Dockerfile'), 'utf8');
  for (const file of filesInImage(dockerfile)) {
    await cp(path.join(APP, file), path.join(image, file), { recursive: true });
  }
  for (const name of [...(await packagesInImage(dockerfile)), '.bin']) {
    const source = path.join(APP, 'node_modules', name);
    if (!existsSync(source)) continue;
    const installed = path.join(image, 'node_modules', name);
    await mkdir(path.dirname(installed), { recursive: true });
    await symlink(source, installed);
  }
  await new Promise<void>((resolve) =>
    storage.listen(0, '127.0.0.1', () => resolve()),
  );
});

afterAll(async () => {
  storage.close();
  await rm(image, { recursive: true, force: true });
});

const storageUrl = () => {
  const address = storage.address();
  const port = typeof address === 'object' ? address?.port : undefined;
  return `http://127.0.0.1:${port}`;
};

beforeEach(async () => {
  requests.length = 0;
  answer = { status: 200, body: '<DeleteResult></DeleteResult>' };

  await prisma.unreferencedFile.deleteMany();
  await prisma.appSettings.deleteMany();
  await prisma.appSettings.createMany({
    data: [
      { key: 'storageProvider', value: 's3' },
      { key: 's3Endpoint', value: storageUrl() },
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

describe('with UploadThing', () => {
  const setUpWithUploadThing = () =>
    setUp({ UPLOADTHING_API_URL: storageUrl() });

  beforeEach(async () => {
    const token = { apiKey: 'sk_test_example', appId: 'app', regions: ['a'] };
    await prisma.appSettings.deleteMany();
    await prisma.appSettings.createMany({
      data: [
        { key: 'storageProvider', value: 'uploadthing' },
        {
          key: 'uploadThingToken',
          value: Buffer.from(JSON.stringify(token)).toString('base64'),
        },
      ],
    });
  });

  it('deletes the files that are due', async () => {
    answer = { status: 200, body: '{"success":true,"deletedCount":1}' };
    await setUpWithUploadThing();

    expect(requests).toEqual(['POST /v6/deleteFiles {"fileKeys":["due.png"]}']);
    expect(await storedKeys()).toEqual(['waiting.png']);
  });

  it.each([
    ['answers with an error', { status: 403, body: '{"error":"Forbidden"}' }],
    [
      'reports that it deleted nothing',
      { status: 200, body: '{"success":false,"deletedCount":0}' },
    ],
  ])('keeps the file when UploadThing %s', async (_case, refusal) => {
    answer = refusal;
    await setUpWithUploadThing();

    expect(requests).toHaveLength(1);
    expect(await storedKeys()).toEqual(['due.png', 'waiting.png']);
  });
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
    await sweepAtSetup(client, { timeoutMs: 1000 });
  } finally {
    await client.$disconnect();
    storage.closeAllConnections();
  }
  expect(await storedKeys()).toEqual(['due.png', 'waiting.png']);
});
