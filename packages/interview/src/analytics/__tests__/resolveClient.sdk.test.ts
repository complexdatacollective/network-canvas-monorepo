import { expect, it, vi } from 'vitest';

import { resolveClient } from '../resolveClient';

// Uses the real posthog-js, so that this fails if a new version sends the time
// zone of the device despite the configuration.
it('sends no time zone with an event', async () => {
  vi.stubGlobal('fetch', async () => new Response('{}'));
  const client = await resolveClient({ disableAnalytics: false });
  if (!client || !('on' in client) || typeof client.on !== 'function') {
    throw new Error('posthog-js did not load');
  }
  const captured = vi.fn();
  client.on('eventCaptured', captured);

  client.capture('NodeAdded');

  expect(captured).toHaveBeenCalledOnce();
  const { properties } = captured.mock.calls[0]![0];
  expect(properties).toHaveProperty('$lib', 'web');
  expect(properties).not.toHaveProperty('$timezone');
  expect(properties).not.toHaveProperty('$timezone_offset');
});
