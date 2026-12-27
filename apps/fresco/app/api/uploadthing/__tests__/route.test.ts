import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { z } from 'zod/mini';

import { POST } from '~/app/api/uploadthing/route';

const { getAdmittedSession, recordUpload } = vi.hoisted(() => ({
  getAdmittedSession: vi.fn(),
  recordUpload: vi.fn(),
}));

vi.mock('~/lib/auth/guards', () => ({ getAdmittedSession }));
vi.mock('~/lib/storage/unreferencedFiles', () => ({ recordUpload }));
vi.mock('~/lib/storage/config', () => ({
  getStorageConfig: () =>
    Promise.resolve({
      provider: 'uploadthing',
      token: btoa(
        JSON.stringify({
          apiKey: 'sk_live_invented',
          appId: 'invented',
          regions: ['sea1'],
        }),
      ),
    }),
}));

const requestUpload = () =>
  POST(
    new NextRequest(
      'http://localhost/api/uploadthing?actionType=upload&slug=assetRouter',
      {
        method: 'POST',
        headers: { 'x-uploadthing-package': '@uploadthing/client' },
        body: JSON.stringify({
          input: undefined,
          files: ['a.png', 'b.csv'].map((name) => ({
            name,
            size: 10,
            type: 'image/png',
            lastModified: 0,
          })),
        }),
      },
    ),
  );

beforeEach(() => {
  // Nothing in this test may reach UploadThing.
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(Response.json({ ok: true }))),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it('records each upload that it gives an address for, without a call from UploadThing', async () => {
  getAdmittedSession.mockResolvedValue({ user: {} });

  const response = await requestUpload();

  expect(response.status).toBe(200);
  const issued = z
    .array(z.object({ key: z.string(), url: z.string() }))
    .check(z.length(2))
    .parse(await response.json());
  expect(recordUpload.mock.calls).toEqual([[issued.map(({ key }) => key)]]);
});

it('records nothing for a person who is not signed in', async () => {
  getAdmittedSession.mockResolvedValue(null);

  const response = await requestUpload();

  expect(response.ok).toBe(false);
  expect(recordUpload).not.toHaveBeenCalled();
});
