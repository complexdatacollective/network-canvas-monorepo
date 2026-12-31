import { afterEach, describe, expect, it, vi } from 'vitest';

import { POSTHOG_RESEARCHER_PAGE_HEADER } from '@codaco/shared-consts';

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
async function headersSentToPostHog(
  origin?: string,
  marks: Record<string, string> = {},
) {
  const upstream = vi.fn(async (_request: Request) => new Response('{}'));
  vi.stubGlobal('fetch', upstream);

  const headers = new Headers(ADDRESS_HEADERS.map((name) => [name, ADDRESS]));
  if (origin) headers.set('origin', origin);
  for (const [name, value] of Object.entries(marks)) headers.set(name, value);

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
  it('is passed on for a researcher page of a Fresco deployment', async () => {
    const headers = await headersSentToPostHog('https://fresco.example.edu', {
      [POSTHOG_RESEARCHER_PAGE_HEADER]: 'true',
    });
    expect(headers.get('x-forwarded-for')).toBe(ADDRESS);
    expect(headers.get(POSTHOG_RESEARCHER_PAGE_HEADER)).toBeNull();
  });

  it('can be allowed by a browser on another origin', async () => {
    const preflight = await worker.fetch(
      new Request('https://ph-relay.networkcanvas.com/i/v0/e/', {
        method: 'OPTIONS',
        headers: { origin: 'https://fresco.example.edu' },
      }),
      {},
      { waitUntil: () => undefined },
    );
    expect(preflight.headers.get('access-control-allow-headers')).toBe(
      `Content-Type, ${POSTHOG_RESEARCHER_PAGE_HEADER}`,
    );
  });

  it.each([
    'https://networkcanvas.com',
    'https://www.networkcanvas.com',
    'https://documentation.networkcanvas.com',
    'https://protocolgallery.networkcanvas.com',
    'https://architect.networkcanvas.com',
  ])('is passed on for a visit to %s', async (origin) => {
    const headers = await headersSentToPostHog(origin);
    expect(headers.get('x-forwarded-for')).toBe(ADDRESS);
  });

  it.each([
    ['Interviewer', 'https://interviewer.networkcanvas.com'],
    ['Interviewer on a tablet', 'capacitor://localhost'],
    ['a Fresco page without the mark', 'https://fresco.example.edu'],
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
