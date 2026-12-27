import { expect, it, vi } from 'vitest';

import { listTemplates } from '../templates';

const { sample } = vi.hoisted(() => ({
  sample: { isReadable: false },
}));

vi.mock('server-only', () => ({}));
vi.mock('@codaco/protocols/sample', async (original) => {
  const { default: document } = await original<{ default: unknown }>();
  return {
    get default() {
      return sample.isReadable ? document : undefined;
    },
  };
});

it('reads the templates again when it could not read them before', async () => {
  await expect(listTemplates()).rejects.toThrow();
  sample.isReadable = true;
  expect(await listTemplates()).toHaveLength(10);
});
