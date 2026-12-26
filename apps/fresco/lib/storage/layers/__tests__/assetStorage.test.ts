import {
  CopyObjectCommand,
  DeleteObjectsCommand,
  type DeleteObjectsCommandOutput,
  GetObjectCommand,
  HeadObjectCommand,
  NoSuchKey,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { Effect, type Layer } from 'effect';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { S3AssetStorage } from '~/lib/storage/layers/S3AssetStorage';
import { UploadThingAssetStorage } from '~/lib/storage/layers/UploadThingAssetStorage';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

const {
  send,
  findAsset,
  findStaged,
  findVersion,
  generateSignedURL,
  uploadFiles,
} = vi.hoisted(() => ({
  send: vi.fn(),
  findAsset: vi.fn(),
  findStaged: vi.fn(),
  findVersion: vi.fn(),
  generateSignedURL: vi.fn(),
  uploadFiles: vi.fn(),
}));

vi.mock('~/lib/storage/layers/S3Client', () => ({
  getS3Server: () => Promise.resolve({ client: { send }, bucket: 'assets' }),
  getS3Public: vi.fn(),
}));
vi.mock('~/lib/db', () => ({
  prisma: {
    asset: { findUnique: findAsset },
    stagedResource: { findFirst: findStaged },
    protocol: { findFirst: findVersion },
  },
}));
vi.mock('~/lib/uploadthing/server-helpers', () => ({
  getUTApi: () => Promise.resolve({ generateSignedURL, uploadFiles }),
}));

const bytes = new Uint8Array([1, 2, 3]);

const read = (layer: Layer.Layer<AssetStorage>) =>
  Effect.gen(function* () {
    return yield* (yield* AssetStorage).readAsset('a.png');
  }).pipe(Effect.provide(layer), Effect.runPromise);

const confirm = (layer: Layer.Layer<AssetStorage>) =>
  Effect.gen(function* () {
    yield* (yield* AssetStorage).confirmAsset('a.png');
  }).pipe(Effect.provide(layer), Effect.runPromise);

const write = (layer: Layer.Layer<AssetStorage>) =>
  Effect.gen(function* () {
    return yield* (yield* AssetStorage).writeAsset({
      name: 'A photo.PNG',
      contents: bytes,
    });
  }).pipe(Effect.provide(layer), Effect.runPromise);

const remove = (keys: string[]) =>
  Effect.gen(function* () {
    yield* (yield* AssetStorage).deleteAssets(keys);
  }).pipe(Effect.provide(S3AssetStorage), Effect.runPromise);

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe('reading a file from S3', () => {
  it('gives its bytes', async () => {
    send.mockResolvedValue({
      Body: { transformToByteArray: () => Promise.resolve(bytes) },
    });

    expect(await read(S3AssetStorage)).toEqual(bytes);
    const command: unknown = send.mock.calls[0]?.[0];
    expect(command).toBeInstanceOf(GetObjectCommand);
    expect(command).toHaveProperty('input', { Bucket: 'assets', Key: 'a.png' });
  });

  it('fails when the file is missing or empty of content', async () => {
    send.mockRejectedValueOnce(new Error('NoSuchKey'));
    await expect(read(S3AssetStorage)).rejects.toMatchObject({
      _tag: 'AssetStorageError',
    });
    send.mockResolvedValueOnce({});
    await expect(read(S3AssetStorage)).rejects.toMatchObject({
      _tag: 'AssetStorageError',
    });
  });
});

describe('telling a missing file from a failure of storage', () => {
  const answerWith = (current: number, earlier: number) => {
    generateSignedURL.mockResolvedValue({ ufsUrl: 'https://signed.test/a' });
    vi.stubGlobal(
      'fetch',
      vi.fn((address: string | URL) =>
        Promise.resolve(
          new Response('no', {
            status:
              new URL(address).origin === 'https://signed.test'
                ? current
                : earlier,
          }),
        ),
      ),
    );
  };

  it('takes the word of S3', async () => {
    send.mockRejectedValueOnce(
      new NoSuchKey({ message: 'No such key', $metadata: {} }),
    );
    await expect(read(S3AssetStorage)).rejects.toMatchObject({
      isMissing: true,
    });
    send.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    await expect(read(S3AssetStorage)).rejects.toMatchObject({
      isMissing: false,
    });
  });

  it.each([
    [404, 404, true],
    [404, 500, false],
    [500, 404, false],
  ])(
    'needs both addresses of UploadThing to say so: %i and %i',
    async (current, earlier, isMissing) => {
      findAsset.mockResolvedValue({ url: 'https://earlier.ufs.sh/f/a.png' });
      answerWith(current, earlier);
      await expect(read(UploadThingAssetStorage)).rejects.toMatchObject({
        isMissing,
      });
    },
  );

  it.each([
    [404, true],
    [503, false],
  ])(
    'needs one address when no other is known: %i',
    async (current, isMissing) => {
      answerWith(current, 404);
      await expect(read(UploadThingAssetStorage)).rejects.toMatchObject({
        isMissing,
      });
    },
  );
});

describe('reading a file from UploadThing', () => {
  it('gives the bytes behind a signed URL', async () => {
    generateSignedURL.mockResolvedValue({ ufsUrl: 'https://signed.test/a' });
    const fetchFile = vi.fn().mockResolvedValue(new Response(bytes));
    vi.stubGlobal('fetch', fetchFile);

    expect(await read(UploadThingAssetStorage)).toEqual(bytes);
    expect(generateSignedURL).toHaveBeenCalledWith('a.png');
    expect(fetchFile.mock.calls[0]?.[0]).toBe('https://signed.test/a');
  });

  it('fails when the answer is an error, whose body is not the file', async () => {
    generateSignedURL.mockResolvedValue({ ufsUrl: 'https://signed.test/a' });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('no', { status: 404 })),
    );
    await expect(read(UploadThingAssetStorage)).rejects.toMatchObject({
      _tag: 'AssetStorageError',
    });
  });
});

describe('a file that was uploaded with an earlier UploadThing token', () => {
  const fetchFile = vi.fn();
  beforeEach(() => {
    fetchFile.mockReset();
    fetchFile.mockImplementation((address: string | URL) =>
      Promise.resolve(
        new URL(address).origin === 'https://signed.test'
          ? new Response('no', { status: 404 })
          : new Response(bytes),
      ),
    );
    vi.stubGlobal('fetch', fetchFile);
    generateSignedURL.mockResolvedValue({ ufsUrl: 'https://signed.test/a' });
  });

  it.each(['https://earlier.ufs.sh/f/a.png', 'https://utfs.io/f/a.png'])(
    'is read at the address that was stored with it: %s',
    async (url) => {
      findAsset.mockResolvedValue({ url });
      expect(await read(UploadThingAssetStorage)).toEqual(bytes);
      await expect(confirm(UploadThingAssetStorage)).resolves.toBeUndefined();
      expect(String(fetchFile.mock.calls[1]?.[0])).toBe(url);
    },
  );

  it('is read when it was added to a draft', async () => {
    findStaged.mockResolvedValue({ url: 'https://earlier.ufs.sh/f/a.png' });
    expect(await read(UploadThingAssetStorage)).toEqual(bytes);
  });

  it('is read when it is the imported file of a version', async () => {
    findVersion.mockResolvedValue({
      originalFileUrl: 'https://earlier.ufs.sh/f/a.png',
    });
    expect(await read(UploadThingAssetStorage)).toEqual(bytes);
  });

  it.each([
    'https://example.com/f/a.png',
    'https://ufs.sh.example.com/f/a.png',
    'https://notufs.sh/f/a.png',
    'http://earlier.ufs.sh/f/a.png',
    'https://earlier.ufs.sh:8443/f/a.png',
    '/api/assets/a.png',
  ])('is not asked for anywhere else: %s', async (url) => {
    findAsset.mockResolvedValue({ url });
    await expect(read(UploadThingAssetStorage)).rejects.toMatchObject({
      _tag: 'AssetStorageError',
    });
    expect(fetchFile).toHaveBeenCalledOnce();
  });
});

describe('storing a file', () => {
  it('sends it to S3 under a new key with the same extension', async () => {
    send.mockResolvedValue({});

    const key = await write(S3AssetStorage);

    expect(key).toMatch(/^[0-9a-f-]{36}\.png$/);
    const command: unknown = send.mock.calls[0]?.[0];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command).toHaveProperty('input', {
      Bucket: 'assets',
      Key: key,
      Body: bytes,
    });
  });

  it('sends it to UploadThing, which chooses the key', async () => {
    uploadFiles.mockResolvedValue({ data: { key: 'chosen' }, error: null });

    expect(await write(UploadThingAssetStorage)).toBe('chosen');

    const file: unknown = uploadFiles.mock.calls[0]?.[0];
    if (!(file instanceof File)) throw new Error('No file was sent');
    expect(file.name).toBe('A photo.PNG');
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(bytes);
  });

  it('fails when the storage refuses the file', async () => {
    send.mockRejectedValue(new Error('AccessDenied'));
    uploadFiles.mockResolvedValue({ data: null, error: { code: 'FORBIDDEN' } });
    for (const layer of [S3AssetStorage, UploadThingAssetStorage]) {
      await expect(write(layer)).rejects.toMatchObject({
        _tag: 'AssetStorageError',
      });
    }
  });
});

describe('confirming that a file is there', () => {
  it('asks S3 without reading the file', async () => {
    send.mockResolvedValueOnce({});
    await expect(confirm(S3AssetStorage)).resolves.toBeUndefined();
    const command: unknown = send.mock.calls[0]?.[0];
    expect(command).toBeInstanceOf(HeadObjectCommand);
    expect(command).toHaveProperty('input', { Bucket: 'assets', Key: 'a.png' });

    send.mockRejectedValueOnce(new Error('NotFound'));
    await expect(confirm(S3AssetStorage)).rejects.toMatchObject({
      _tag: 'AssetStorageError',
    });
  });

  it('asks UploadThing without reading the file', async () => {
    generateSignedURL.mockResolvedValue({ ufsUrl: 'https://signed.test/a' });
    const cancel = vi.fn();
    const fetchFile = vi
      .fn()
      .mockResolvedValueOnce(new Response(new ReadableStream({ cancel })))
      .mockResolvedValueOnce(new Response('no', { status: 404 }));
    vi.stubGlobal('fetch', fetchFile);

    await expect(confirm(UploadThingAssetStorage)).resolves.toBeUndefined();
    expect(cancel).toHaveBeenCalledOnce();
    await expect(confirm(UploadThingAssetStorage)).rejects.toMatchObject({
      _tag: 'AssetStorageError',
    });
  });
});

it('copies a file of S3 to another key', async () => {
  send.mockResolvedValue({});
  await Effect.gen(function* () {
    yield* (yield* AssetStorage).copyAsset('a b.png', 'c.png');
  }).pipe(Effect.provide(S3AssetStorage), Effect.runPromise);

  const command: unknown = send.mock.calls[0]?.[0];
  expect(command).toBeInstanceOf(CopyObjectCommand);
  expect(command).toHaveProperty('input', {
    Bucket: 'assets',
    CopySource: 'assets/a%20b.png',
    Key: 'c.png',
  });
});

describe('deleting files from S3', () => {
  const answer = (Errors?: DeleteObjectsCommandOutput['Errors']) => ({
    Errors,
  });

  it('sends at most 1000 keys in each request', async () => {
    send.mockResolvedValue(answer());
    await remove(Array.from({ length: 1001 }, (_, index) => `${index}`));

    const sizes = send.mock.calls.map(([command]) =>
      command instanceof DeleteObjectsCommand
        ? command.input.Delete?.Objects?.length
        : undefined,
    );
    expect(sizes).toEqual([1000, 1]);
  });

  it('fails when S3 could not delete one of them', async () => {
    send.mockResolvedValue(answer([{ Key: 'b', Code: 'AccessDenied' }]));
    await expect(remove(['a', 'b'])).rejects.toMatchObject({
      _tag: 'AssetStorageError',
    });
  });

  it('succeeds when a file was never uploaded', async () => {
    send.mockResolvedValue(answer([{ Key: 'b', Code: 'NoSuchKey' }]));
    await expect(remove(['a', 'b'])).resolves.toBeUndefined();
  });
});
