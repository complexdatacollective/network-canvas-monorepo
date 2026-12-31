import { posthog } from 'posthog-js';
import { expect, it, vi } from 'vitest';

import { captureClientEvent, startPostHog } from '../posthog-client';

// Uses the real posthog-js, so that this fails if a new version sends the time
// zone of the device, or the header, from a page that a participant sees.
it('sends where the person is from researcher pages only', async () => {
  vi.stubGlobal('fetch', async () => new Response('{}'));
  // The test setup pins Intl.DateTimeFormat to a class, which posthog-js cannot
  // read a time zone from because it calls it without `new`.
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function () {
    const format = Object.create(null);
    format.resolvedOptions = () => ({ timeZone: 'America/Chicago' });
    return format;
  });
  window.history.pushState({}, '', '/dashboard');
  await startPostHog();
  const captured = vi.fn();
  posthog.on('eventCaptured', captured);
  const captureOn = async (path: string) => {
    window.history.pushState({}, '', path);
    captured.mockClear();
    captureClientEvent('ProtocolInstalled');
    await vi.waitFor(() =>
      expect(captured).toHaveBeenCalledWith(
        expect.objectContaining({ event: 'ProtocolInstalled' }),
      ),
    );
    return captured.mock.lastCall![0].properties;
  };

  const fromDashboard = await captureOn('/dashboard');
  expect(fromDashboard).toHaveProperty('$timezone', 'America/Chicago');
  expect(fromDashboard).toHaveProperty('$timezone_offset');
  expect(posthog.config.request_headers).toEqual({
    'x-researcher-page': 'true',
  });

  const properties = await captureOn('/interview/clh3k4j5k0000abcdefghijkl');
  expect(properties).toHaveProperty('$lib', 'web');
  expect(properties).not.toHaveProperty('$timezone');
  expect(properties).not.toHaveProperty('$timezone_offset');
  expect(posthog.config.request_headers).toEqual({});
});
