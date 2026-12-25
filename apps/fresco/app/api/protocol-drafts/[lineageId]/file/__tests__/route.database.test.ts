import { Effect, Layer } from 'effect';
import JSZip from 'jszip';
import { beforeEach, expect, it, vi } from 'vitest';

import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { prisma } from '~/lib/db';
import { createProtocol } from '~/lib/protocol-draft/openDraft';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

import { GET } from '../route';

const { requireApiAuth } = vi.hoisted(() => ({ requireApiAuth: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('~/lib/auth/guards', () => ({ requireApiAuth }));
vi.mock('~/lib/posthog-server', () => ({
  captureException: vi.fn(),
  flushPostHog: vi.fn(),
}));
vi.mock('~/lib/storage/layers/StorageLayer', () => ({
  getStorageLayer: () =>
    Promise.resolve(
      Layer.succeed(AssetStorage, {
        generatePresignedUploadUrls: () => Effect.die('not used'),
        copyAsset: () => Effect.die('not used'),
        writeAsset: () => Effect.die('not used'),
        confirmAsset: () => Effect.die('not used'),
        deleteAssets: () => Effect.die('not used'),
        readAsset: () => Effect.succeed(new TextEncoder().encode('picture')),
      }),
    ),
}));

const KEY_VALUE = 'pk.own-secret-value';

const download = (lineageId: string) =>
  GET(new Request('http://localhost'), {
    params: Promise.resolve({ lineageId }),
  });

const storeDraft = (change: Partial<CurrentProtocol> = {}) =>
  createProtocol({
    document: {
      ...createEmptyProtocol({ name: 'Friends' }),
      assetManifest: {
        key: { type: 'apikey', name: 'Mapbox', value: 'not used' },
        photo: { type: 'image', name: 'Photo', source: 'photo.png' },
      },
      ...change,
    },
  });

beforeEach(async () => {
  requireApiAuth.mockReset().mockResolvedValue({ user: { userId: 'u' } });
  await prisma.protocolDraft.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.asset.createMany({
    data: [
      { key: 'key', type: 'apikey', value: KEY_VALUE },
      { key: 'photo', type: 'image', value: null },
    ].map((asset) => ({
      ...asset,
      assetId: asset.key,
      name: asset.key,
      url: '',
      size: 7,
    })),
  });
});

it('makes a file with the resources of the draft', async () => {
  const { lineageId } = await storeDraft();
  const response = await download(lineageId);

  expect(response.status).toBe(200);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  const zip = await JSZip.loadAsync(await response.arrayBuffer());
  const document: unknown = JSON.parse(
    (await zip.file('protocol.json')?.async('string')) ?? '',
  );
  expect(document).toMatchObject({
    name: 'Friends',
    assetManifest: {
      key: { value: KEY_VALUE },
      photo: { source: 'photo.png' },
    },
  });
  expect(await zip.file('assets/photo.png')?.async('string')).toBe('picture');
});

it('names the files that are missing', async () => {
  const { lineageId } = await storeDraft();
  await prisma.asset.delete({ where: { key: 'photo' } });
  const response = await download(lineageId);

  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({
    status: 'missingFiles',
    names: ['Photo'],
  });
});

it('says what every app would refuse in the file', async () => {
  const document = createEmptyProtocol({ name: 'Friends' });
  const { lineageId } = await storeDraft({
    localization: { ...document.localization, defaultLocale: 'ja' },
  });
  const response = await download(lineageId);

  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({
    status: 'refused',
    refusals: [expect.any(Object)],
  });
});

it('finds no draft that does not exist', async () => {
  expect((await download('unknown')).status).toBe(404);
});

it('gives nothing to somebody who is not signed in', async () => {
  const { lineageId } = await storeDraft();
  requireApiAuth.mockRejectedValue(new Error('Unauthorized'));
  const response = await download(lineageId);

  expect(response.status).toBe(401);
  expect(await response.text()).not.toContain('Friends');
});
