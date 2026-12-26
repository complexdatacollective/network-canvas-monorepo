import { DeleteObjectsCommand, S3Client } from '@aws-sdk/client-s3';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setAppSetting, setUploadThingToken } from '~/actions/appSettings';
import { saveS3Config, setStorageProvider } from '~/actions/storageProvider';
import { prisma } from '~/lib/db';
import { recordUpload } from '~/lib/storage/unreferencedFiles';

const { preview } = vi.hoisted<{ preview: { branch: string | undefined } }>(
  () => ({ preview: { branch: undefined } }),
);

const { deleteFiles } = vi.hoisted(() => ({
  deleteFiles: vi.fn<() => Promise<{ success: boolean }>>(),
}));

vi.mock('server-only', () => ({}));
vi.mock('uploadthing/server', () => ({
  UTApi: class {
    deleteFiles = deleteFiles;
    getUsageInfo = () => Promise.resolve({});
  },
}));
vi.mock('~/env', async (importOriginal) => ({
  env: {
    ...(await importOriginal<typeof import('~/env')>()).env,
    get PREVIEW_DATABASE_BRANCH() {
      return preview.branch;
    },
  },
}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('next/server', () => ({ after: vi.fn(), connection: vi.fn() }));
vi.mock('~/lib/cache', () => ({
  safeCacheTag: vi.fn(),
  safeUpdateTag: vi.fn(),
}));
vi.mock('~/lib/auth/guards', () => ({
  requireApiAuth: () =>
    Promise.resolve({ user: { userId: 'u', username: 'ada' } }),
}));
vi.mock('~/lib/activityFeed', () => ({ addEvent: vi.fn() }));
vi.mock('~/lib/posthog-server', () => ({
  captureEvent: vi.fn(),
  captureException: vi.fn(),
  flushPostHog: vi.fn(),
}));

const OLD_S3 = {
  s3Endpoint: 'https://old.example.org',
  s3PublicUrl: 'https://old.example.org',
  s3Bucket: 'old-bucket',
  s3Region: 'us-east-1',
  s3AccessKeyId: 'example',
  s3SecretAccessKey: 'example',
};

const deletions: { bucket?: string; keys: unknown[] }[] = [];
let storageIsUp: boolean;

const provider = async () =>
  (await prisma.appSettings.findUnique({ where: { key: 'storageProvider' } }))
    ?.value;
const bucket = async () =>
  (await prisma.appSettings.findUnique({ where: { key: 's3Bucket' } }))?.value;

beforeEach(async () => {
  preview.branch = undefined;
  storageIsUp = true;
  deletions.length = 0;
  vi.spyOn(S3Client.prototype, 'send').mockImplementation((command) => {
    if (command instanceof DeleteObjectsCommand) {
      if (!storageIsUp) return Promise.reject(new Error('down'));
      deletions.push({
        bucket: command.input.Bucket,
        keys: command.input.Delete?.Objects?.map(({ Key }) => Key) ?? [],
      });
    }
    return Promise.resolve({});
  });
  await prisma.unreferencedFile.deleteMany();
  await prisma.appSettings.deleteMany();
  await prisma.appSettings.createMany({
    data: [
      { key: 'storageProvider' as const, value: 's3' },
      { key: 's3Endpoint' as const, value: OLD_S3.s3Endpoint },
      { key: 's3PublicUrl' as const, value: OLD_S3.s3PublicUrl },
      { key: 's3Bucket' as const, value: OLD_S3.s3Bucket },
      { key: 's3Region' as const, value: OLD_S3.s3Region },
      { key: 's3AccessKeyId' as const, value: OLD_S3.s3AccessKeyId },
      { key: 's3SecretAccessKey' as const, value: OLD_S3.s3SecretAccessKey },
    ],
  });
  // An import that was abandoned a moment ago.
  await recordUpload(['abandoned']);
});

describe('changing the storage after an abandoned import', () => {
  it('first deletes the files from the storage that has them', async () => {
    expect(await setStorageProvider('uploadthing')).toEqual({ success: true });

    expect(deletions).toEqual([{ bucket: 'old-bucket', keys: ['abandoned'] }]);
    expect(await prisma.unreferencedFile.count()).toBe(0);
    expect(await provider()).toBe('uploadthing');
  });

  it('is refused while they cannot be deleted, and can be tried again at once', async () => {
    storageIsUp = false;
    expect(await setStorageProvider('uploadthing')).toMatchObject({
      success: false,
      error: expect.stringContaining('filesRemainInCurrentStorage'),
    });
    expect(await provider()).toBe('s3');
    expect(await prisma.unreferencedFile.count()).toBe(1);

    storageIsUp = true;
    expect(await setStorageProvider('uploadthing')).toEqual({ success: true });
    expect(await prisma.unreferencedFile.count()).toBe(0);
  });

  it('deletes nothing when the provider stays the same', async () => {
    expect(await setStorageProvider('s3')).toEqual({ success: true });
    expect(deletions).toEqual([]);
    expect(await prisma.unreferencedFile.count()).toBe(1);
  });

  it('is allowed in a preview, which deletes nothing', async () => {
    preview.branch = 'preview/a-branch';
    expect(await setStorageProvider('uploadthing')).toEqual({ success: true });
    expect(deletions).toEqual([]);
    expect(await prisma.unreferencedFile.count()).toBe(1);
  });

  it('empties the old bucket before another bucket is saved', async () => {
    const next = { ...OLD_S3, s3Bucket: 'new-bucket' };
    storageIsUp = false;
    expect(await saveS3Config(next)).toMatchObject({ success: false });
    expect(await bucket()).toBe('old-bucket');

    storageIsUp = true;
    expect(await saveS3Config(next)).toEqual({ success: true });
    expect(deletions).toEqual([{ bucket: 'old-bucket', keys: ['abandoned'] }]);
    expect(await bucket()).toBe('new-bucket');
  });

  it('accepts new credentials for the same bucket when the old ones fail', async () => {
    storageIsUp = false;
    expect(
      await saveS3Config({ ...OLD_S3, s3AccessKeyId: 'replacement' }),
    ).toEqual({ success: true });
    expect(await prisma.unreferencedFile.count()).toBe(1);
  });
});

describe('changing one setting of the storage after an abandoned import', () => {
  it.each([
    ['s3Endpoint', 'https://new.example.org'],
    ['s3Bucket', 'new-bucket'],
    ['storageProvider', 'uploadthing'],
  ] as const)('%s first empties the old storage', async (key, value) => {
    const stored = async () =>
      (await prisma.appSettings.findUnique({ where: { key } }))?.value;
    const before = await stored();

    storageIsUp = false;
    expect(await setAppSetting(key, value)).toMatchObject({
      success: false,
      error: expect.stringContaining('filesRemainInCurrentStorage'),
    });
    expect(await stored()).toBe(before);

    storageIsUp = true;
    expect(await setAppSetting(key, value)).toEqual({ success: true });
    expect(deletions).toEqual([{ bucket: 'old-bucket', keys: ['abandoned'] }]);
    expect(await stored()).toBe(value);
  });

  it.each([
    ['s3Bucket', OLD_S3.s3Bucket],
    ['s3SecretAccessKey', 'replacement'],
  ] as const)(
    '%s is accepted without a deletion when the place stays the same',
    async (key, value) => {
      storageIsUp = false;
      expect(await setAppSetting(key, value)).toEqual({ success: true });
      expect(await prisma.unreferencedFile.count()).toBe(1);
    },
  );
});

describe('changing the UploadThing token after an abandoned import', () => {
  const tokenOf = (appId: string, apiKey: string) =>
    Buffer.from(JSON.stringify({ apiKey, appId, regions: ['a'] })).toString(
      'base64',
    );
  const storedToken = async () =>
    (
      await prisma.appSettings.findUnique({
        where: { key: 'uploadThingToken' },
      })
    )?.value;
  const save = (uploadThingToken: string) =>
    setUploadThingToken({ uploadThingToken });
  const oldToken = tokenOf('old-app', 'sk_live_old');

  beforeEach(async () => {
    deleteFiles.mockReset();
    deleteFiles.mockResolvedValue({ success: true });
    await prisma.appSettings.update({
      where: { key: 'storageProvider' },
      data: { value: 'uploadthing' },
    });
    await prisma.appSettings.create({
      data: { key: 'uploadThingToken', value: oldToken },
    });
  });

  it('first empties the old app when the token is for another one', async () => {
    const next = tokenOf('new-app', 'sk_live_new');
    deleteFiles.mockRejectedValueOnce(new Error('down'));
    expect(await save(next)).toMatchObject({
      success: false,
      fieldErrors: {
        uploadThingToken: [
          expect.stringContaining('filesRemainInCurrentStorage'),
        ],
      },
    });
    expect(await storedToken()).toBe(oldToken);

    expect(await save(next)).toEqual({ success: true });
    expect(await prisma.unreferencedFile.count()).toBe(0);
    expect(await storedToken()).toBe(next);
  });

  it('accepts a new token for the same app when the old one fails', async () => {
    const next = tokenOf('old-app', 'sk_live_new');
    expect(await save(next)).toEqual({ success: true });
    expect(deleteFiles).not.toHaveBeenCalled();
    expect(await prisma.unreferencedFile.count()).toBe(1);
    expect(await storedToken()).toBe(next);
  });
});
