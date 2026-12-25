import { Effect, Layer } from 'effect';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '~/app/api/storage/presign/route';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

const { recordUpload } = vi.hoisted(() => ({ recordUpload: vi.fn() }));

vi.mock('~/lib/auth/guards', () => ({ requireApiAuth: vi.fn() }));
vi.mock('~/queries/storageProvider', () => ({
  getStorageProvider: () => Promise.resolve('s3'),
}));
vi.mock('~/lib/storage/unreferencedFiles', () => ({ recordUpload }));
vi.mock('~/lib/storage/layers/StorageLayer', () => ({
  getStorageLayer: () =>
    Promise.resolve(
      Layer.succeed(AssetStorage, {
        generatePresignedUploadUrls: (files) =>
          Effect.succeed(
            files.map(({ name }) => ({
              uploadUrl: `https://storage.test/${name}`,
              fileKey: `key-${name}`,
            })),
          ),
        copyAsset: () => Effect.die('not used'),
        writeAsset: () => Effect.die('not used'),
        confirmAsset: () => Effect.die('not used'),
        readAsset: () => Effect.die('not used'),
        deleteAssets: () => Effect.die('not used'),
      }),
    ),
}));

const post = () =>
  POST(
    new Request('http://localhost/api/storage/presign', {
      method: 'POST',
      body: JSON.stringify({
        files: [
          { name: 'a', size: 1 },
          { name: 'b', size: 1 },
        ],
      }),
    }),
  );

beforeEach(() => {
  recordUpload.mockReset();
});

describe('POST /api/storage/presign', () => {
  it('records each upload and gives out its URL', async () => {
    const response = await post();
    expect(response.status).toBe(200);
    expect(recordUpload.mock.calls).toEqual([[['key-a', 'key-b']]]);
  });

  it('gives out no URL for an upload that it could not record', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    recordUpload.mockRejectedValue(new Error('database is down'));
    const response = await post();
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('storage.test');
  });
});
