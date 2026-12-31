import { afterEach, describe, expect, it, vi } from 'vitest';

import worker from '../index.ts';

const ADDRESS = '203.0.113.7';

const ADDRESS_HEADERS = [
  'x-forwarded-for',
  'cf-connecting-ip',
  'cf-connecting-ipv6',
  'true-client-ip',
  'x-real-ip',
];

/** The headers that PostHog receives for an event sent from `origin`. */
async function headersSentToPostHog(origin?: string) {
  const upstream = vi.fn(async (_request: Request) => new Response('{}'));
  vi.stubGlobal('fetch', upstream);

  const headers = new Headers(ADDRESS_HEADERS.map((name) => [name, ADDRESS]));
  if (origin) headers.set('origin', origin);

  await worker.fetch(
    new Request('https://ph-relay.networkcanvas.com/i/v0/e/', {
      method: 'POST',
      headers,
      body: '{}',
    }),
    {},
    { waitUntil: () => undefined },
  );

  expect(upstream).toHaveBeenCalledOnce();
  return upstream.mock.calls[0]![0].headers;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the network address of the person', () => {
  it.each([
    'https://networkcanvas.com',
    'https://www.networkcanvas.com',
    'https://documentation.networkcanvas.com',
    'https://protocolgallery.networkcanvas.com',
  ])('is passed on for a visit to %s', async (origin) => {
    const headers = await headersSentToPostHog(origin);
    expect(headers.get('x-forwarded-for')).toBe(ADDRESS);
  });

  it.each([
    ['Architect', 'https://architect.networkcanvas.com'],
    ['Interviewer', 'https://interviewer.networkcanvas.com'],
    ['Interviewer on a tablet', 'capacitor://localhost'],
    ['a Fresco deployment', 'https://fresco.example.edu'],
    [
      'a Fresco deployment on our own domain',
      'https://study.networkcanvas.com',
    ],
    ['a lookalike of a website', 'https://networkcanvas.com.example.edu'],
    ['the server of a Fresco deployment', undefined],
  ])('is never passed on for %s', async (_app, origin) => {
    const headers = await headersSentToPostHog(origin);
    for (const name of ADDRESS_HEADERS) {
      expect(headers.get(name)).toBeNull();
    }
  });
});
