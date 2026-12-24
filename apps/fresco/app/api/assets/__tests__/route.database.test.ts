import { beforeEach, expect, it, vi } from 'vitest';

import { GET } from '~/app/api/assets/[key]/route';
import { prisma } from '~/lib/db';

vi.mock('server-only', () => ({}));
vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: () => Promise.resolve('https://storage.test/signed'),
}));
vi.mock('~/lib/storage/layers/S3Client', () => ({
  getS3PublicClient: () => Promise.resolve({}),
  getS3Bucket: () => Promise.resolve('assets'),
}));
vi.mock('~/lib/auth/guards', () => ({
  getAdmittedSession: () => Promise.resolve(null),
}));

const statusOf = async (key: string) =>
  (
    await GET(new Request(`http://localhost/api/assets/${key}`), {
      params: Promise.resolve({ key }),
    })
  ).status;

beforeEach(() => prisma.asset.deleteMany());

it('serves the file of a resource, but no object that an API key names', async () => {
  await prisma.asset.createMany({
    data: [
      { key: 'image.png', assetId: 'image', type: 'image' },
      { key: 'backup.sql', assetId: 'backup.sql', type: 'apikey' },
    ].map((asset) => ({ ...asset, name: 'Resource', url: '', size: 0 })),
  });

  expect(await statusOf('image.png')).toBe(307);
  expect(await statusOf('backup.sql')).toBe(404);
});
