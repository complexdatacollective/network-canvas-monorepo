import { gunzipSync } from 'node:zlib';

import { expect, vi } from 'vitest';

export const INTERVIEW = '/interview/clh3k4j5k0000abcdefghijkl';

type Sent = {
  isMarked: boolean;
  events: { event: string; properties: Record<string, unknown> }[];
};

const requests: Sent[] = [];

function read(init: RequestInit): Sent {
  const body = init.body;
  const bytes =
    typeof body === 'string'
      ? Buffer.from(body)
      : Buffer.from(new Uint8Array(body as ArrayBuffer));
  // Gzip starts with this byte, and JSON cannot.
  const json = bytes[0] === 0x1f ? gunzipSync(bytes) : bytes;
  const payload = JSON.parse(json.toString('utf8')) as {
    batch: Sent['events'];
  };
  return {
    isMarked: new Headers(init.headers).has('x-researcher-page'),
    events: payload.batch,
  };
}

/** The request that contains the named event, once posthog-js has sent it. */
export function requestWith(name: string): Promise<Sent> {
  return vi.waitFor(
    () => {
      const found = requests.find(({ events }) =>
        events.some(({ event }) => event === name),
      );
      if (!found) throw new Error(`${name} was not sent`);
      return found;
    },
    { timeout: 10_000, interval: 50 },
  );
}

export function expectNoLocation(
  properties: Record<string, unknown> | undefined,
) {
  expect(properties).toHaveProperty('$lib', 'web');
  expect(properties).not.toHaveProperty('$timezone');
  expect(properties).not.toHaveProperty('$timezone_offset');
}

/**
 * Prepares a test that uses the real posthog-js and reads the requests that it
 * makes. Such a test fails if a new version sends the time zone of the device,
 * or the header, from a page that a participant sees. posthog-js keeps its
 * state for the life of a test file, so each file has one test.
 */
export function recordRequests() {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (new URL(url).pathname === '/e/') requests.push(read(init));
    return new Response('{}');
  });
  // The test setup pins Intl.DateTimeFormat to a class, which posthog-js cannot
  // read a time zone from because it calls it without `new`.
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function () {
    const format = Object.create(null);
    format.resolvedOptions = () => ({ timeZone: 'America/Chicago' });
    return format;
  });
}

export function goTo(path: string) {
  window.history.pushState({}, '', path);
}
