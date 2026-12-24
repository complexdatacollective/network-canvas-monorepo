import { expect, it, vi } from 'vitest';

import { ourFileRouter } from '~/app/api/uploadthing/core';

const { recordUpload } = vi.hoisted(() => ({ recordUpload: vi.fn() }));

vi.mock('~/lib/auth/guards', () => ({ getAdmittedSession: vi.fn() }));
vi.mock('~/lib/storage/unreferencedFiles', () => ({ recordUpload }));

it('records a file that UploadThing has received', async () => {
  const route: { onUploadComplete: (args: unknown) => unknown } =
    ourFileRouter.assetRouter;
  await route.onUploadComplete({ file: { key: 'a' }, metadata: {} });
  expect(recordUpload.mock.calls).toEqual([[['a']]]);
});
