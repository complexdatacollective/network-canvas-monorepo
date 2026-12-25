import { env } from 'node:process';

import { DeleteObjectsCommand, S3Client } from '@aws-sdk/client-s3';
import { UTApi } from 'uploadthing/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { withInterfaceText } from '@codaco/interview/supplied-wording';
import {
  createDefaultFinishSessionStage,
  createProtocolObjectId,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import { importProtocol } from '~/actions/importProtocol';
import {
  cleanupUploadedFiles,
  deleteProtocols,
  getDeletionSummary,
} from '~/actions/protocols';
import { resetAppSettings } from '~/actions/reset';
import { prisma } from '~/lib/db';
import { connectTo } from '~/lib/db/__tests__/database/testDatabase';
import { deleteFromUploadThing } from '~/lib/storage/deleteStoredFiles';
import { recordUpload } from '~/lib/storage/unreferencedFiles';
import { sweepAtSetup } from '~/scripts/sweep-at-setup';

const { preview, afterResponse } = vi.hoisted<{
  preview: { branch: string | undefined };
  afterResponse: (() => Promise<void>)[];
}>(() => ({ preview: { branch: undefined }, afterResponse: [] }));

vi.mock('server-only', () => ({}));
vi.mock('~/env', async (importOriginal) => ({
  env: {
    ...(await importOriginal<typeof import('~/env')>()).env,
    STORAGE_PROVIDER: 's3',
    S3_ENDPOINT: 'http://storage.test',
    S3_PUBLIC_URL: 'http://storage.test',
    S3_BUCKET: 'assets',
    S3_REGION: 'us-east-1',
    S3_ACCESS_KEY_ID: 'example',
    S3_SECRET_ACCESS_KEY: 'example',
    get PREVIEW_DATABASE_BRANCH() {
      return preview.branch;
    },
  },
}));
vi.mock('next/server', () => ({
  after: (task: () => Promise<void>) => afterResponse.push(task),
  connection: vi.fn(),
}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn(), revalidatePath: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('~/i18n/server', async () => {
  const { createAppIntl } = await import('@codaco/app-i18n/messages');
  return { getServerIntl: async () => createAppIntl({ locale: 'en' }) };
});
vi.mock('~/lib/cache', () => ({
  CacheTags: [],
  safeCacheTag: vi.fn(),
  safeUpdateTag: vi.fn(),
}));
vi.mock('~/lib/auth/guards', () => ({
  requireApiAuth: () =>
    Promise.resolve({ user: { userId: 'u', username: 'ada' } }),
}));
vi.mock('~/lib/activityFeed', () => ({
  addEvent: vi.fn(),
  addEvents: vi.fn(),
}));

const localization = { defaultLocale: 'en', locales: ['en'] };
const protocol = CurrentProtocolSchema.parse(
  withInterfaceText({
    schemaVersion: 9,
    name: 'Fixture',
    stages: [
      createDefaultFinishSessionStage({
        id: createProtocolObjectId(),
        localization,
      }),
    ],
    codebook: { node: {}, edge: {}, ego: {} },
    localization,
    assetManifest: {},
  }),
);

const deletedKeys: string[] = [];

const storeDueFile = () =>
  prisma.unreferencedFile.create({
    data: { key: 'due', deleteAfter: new Date(Date.now() - 60_000) },
  });

beforeEach(async () => {
  afterResponse.length = 0;
  deletedKeys.length = 0;
  vi.spyOn(S3Client.prototype, 'send').mockImplementation((command) => {
    if (command instanceof DeleteObjectsCommand) {
      for (const { Key } of command.input.Delete?.Objects ?? []) {
        if (Key) deletedKeys.push(Key);
      }
    }
    return Promise.resolve({});
  });
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.unreferencedFile.deleteMany();
  await prisma.user.upsert({
    where: { id: 'u' },
    create: { id: 'u', username: 'ada' },
    update: {},
  });
});

const paths: Record<string, { run: () => Promise<void>; deletes: string[] }> = {
  'the setup': {
    run: async () => {
      await storeDueFile();
      const client = connectTo(env.DATABASE_URL ?? '');
      try {
        await sweepAtSetup(client);
      } finally {
        await client.$disconnect();
      }
    },
    deletes: ['due'],
  },
  'a deletion': {
    run: async () => {
      const { id } = await prisma.protocol.create({
        data: {
          hash: 'hash',
          name: 'Study',
          schemaVersion: 9,
          lastModified: new Date(),
          stages: [],
          codebook: {},
          originalFileKey: 'original',
        },
      });
      expect(
        await deleteProtocols({
          lineageIds: [id],
          expected: await getDeletionSummary([id]),
        }),
      ).toEqual({ status: 'deleted' });
      for (const task of afterResponse) await task();
    },
    deletes: ['original'],
  },
  'an import': {
    run: async () => {
      await storeDueFile();
      await recordUpload(['original']);
      expect(
        await importProtocol({
          protocol,
          files: [],
          target: {
            kind: 'separate',
            requestId: 'request',
            originalFileKey: 'original',
          },
        }),
      ).toMatchObject({ status: 'imported' });
      for (const task of afterResponse) await task();
    },
    deletes: ['due'],
  },
  'a failed import': {
    run: async () => {
      await recordUpload(['left-over']);
      expect(await cleanupUploadedFiles(['left-over'])).toEqual({
        error: null,
      });
    },
    deletes: ['left-over'],
  },
};

describe.each(Object.entries(paths))('%s', (_, { run, deletes }) => {
  it('deletes the files that nothing uses', async () => {
    preview.branch = undefined;
    await run();
    expect(deletedKeys).toEqual(deletes);
    expect(
      await prisma.unreferencedFile.count({ where: { key: { in: deletes } } }),
    ).toBe(0);
  });

  it('deletes and marks none in a preview', async () => {
    preview.branch = 'preview/a-branch';
    await run();
    expect(deletedKeys).toEqual([]);
    const files = await prisma.unreferencedFile.findMany();
    expect(files.map(({ key }) => key)).toEqual(
      expect.arrayContaining(deletes),
    );
    expect(files.filter(({ claimedAt }) => claimedAt !== null)).toEqual([]);
  });
});

describe('a reset', () => {
  it('deletes the files of resources, but no object that an API key names', async () => {
    preview.branch = undefined;
    await prisma.asset.createMany({
      data: [
        { key: 'image.png', assetId: 'image', type: 'image' },
        { key: 'backup.sql', assetId: 'backup.sql', type: 'apikey' },
      ].map((asset) => ({ ...asset, name: 'Resource', url: '', size: 0 })),
    });
    await resetAppSettings();
    expect(deletedKeys).toEqual(['image.png']);
    expect(await prisma.asset.count()).toBe(0);
  });

  it.each([
    [undefined, ['due']],
    ['preview/a-branch', []],
  ])('with the preview branch %s deletes %j', async (branch, deleted) => {
    preview.branch = branch;
    await storeDueFile();
    await resetAppSettings();
    expect(deletedKeys).toEqual(deleted);
    expect(await prisma.unreferencedFile.count()).toBe(0);
  });
});

it('does not ask UploadThing to delete a file in a preview', async () => {
  const utapi = new UTApi({ token: '' });
  const deleteFiles = vi
    .spyOn(utapi, 'deleteFiles')
    .mockResolvedValue({ success: true, deletedCount: 1 });

  preview.branch = undefined;
  await deleteFromUploadThing(utapi, ['a']);
  expect(deleteFiles).toHaveBeenCalledOnce();

  preview.branch = 'preview/a-branch';
  await expect(deleteFromUploadThing(utapi, ['a'])).rejects.toThrow('preview');
  expect(deleteFiles).toHaveBeenCalledOnce();
});
