import { inspect } from 'node:util';

import { Effect } from 'effect';
import { expect, it, vi } from 'vitest';

import { runOnServer } from '../runOnServer';

it('says where a call failed, without the message of the error', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const error = Object.assign(
    new Error('Invalid data:\n  { value: "secret-key" }'),
    { code: 'P2000' },
  );

  const exit = await Effect.runPromiseExit(
    runOnServer(() => Promise.reject(error)),
  );
  const logged = log.mock.calls.flat().join('\n');
  log.mockRestore();

  expect(exit._tag).toBe('Failure');
  expect(logged).toContain('Error P2000');
  expect(logged).toContain('runOnServer.test.ts');
  expect(inspect(exit, { depth: null })).not.toContain('secret-key');
  expect(logged).not.toContain('secret-key');
});
