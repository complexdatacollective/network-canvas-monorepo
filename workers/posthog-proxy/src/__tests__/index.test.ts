import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  POSTHOG_LOCATION_PROPERTIES,
  POSTHOG_RESEARCHER_PAGE_HEADER,
} from '@codaco/shared-consts';

import worker from '../index.ts';

const ADDRESS = '203.0.113.7';
const WEBSITE = 'https://networkcanvas.com';
const FRESCO = 'https://fresco.example.edu';
const RESEARCHER_PAGE = { [POSTHOG_RESEARCHER_PAGE_HEADER]: 'true' };

const ADDRESS_HEADERS = [
  'x-forwarded-for',
  'cf-connecting-ip',
  'cf-connecting-ipv6',
  'true-client-ip',
  'x-real-ip',
];

// Cloudflare can add these, and any others that start with `cf-`.
const LOCATION_HEADERS = {
  'cf-ipcountry': 'US',
  'cf-ipcity': 'Chicago',
  'cf-timezone': 'America/Chicago',
  'cf-some-later-header': 'Illinois',
};

type Sent = {
  origin?: string;
  headers?: Record<string, string>;
  path?: string;
  body?: BodyInit | Promise<BodyInit>;
};

/** The request that PostHog receives for one that is sent to the relay. */
async function received({ origin, headers, path, body }: Sent) {
  const upstream = vi.fn(async (_request: Request) => new Response('{}'));
  vi.stubGlobal('fetch', upstream);

  const all = new Headers(ADDRESS_HEADERS.map((name) => [name, ADDRESS]));
  if (origin) all.set('origin', origin);
  for (const [name, value] of Object.entries(headers ?? {})) {
    all.set(name, value);
  }

  await worker.fetch(
    new Request(`https://ph-relay.networkcanvas.com${path ?? '/i/v0/e/'}`, {
      method: 'POST',
      headers: all,
      body: (await body) ?? '{}',
    }),
    {},
    { waitUntil: () => undefined },
  );

  expect(upstream).toHaveBeenCalledOnce();
  return upstream.mock.calls[0]![0];
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([
  '/i/v0/e/',
  '//example.org/capture/',
  '/\\\\example.org/capture/',
  '//user@example.org/',
])('sends %s to PostHog and nowhere else', async (path) => {
  const { url } = await received({ path });
  expect(new URL(url).host).toBe('us.i.posthog.com');
});

describe('the network address of the person', () => {
  it.each([
    WEBSITE,
    'https://www.networkcanvas.com',
    'https://documentation.networkcanvas.com',
    'https://protocolgallery.networkcanvas.com',
    'https://architect.networkcanvas.com',
  ])('is passed on for a visit to %s', async (origin) => {
    const { headers } = await received({ origin });
    expect(headers.get('x-forwarded-for')).toBe(ADDRESS);
  });

  it('is passed on for a researcher page of a Fresco deployment', async () => {
    const { headers } = await received({
      origin: FRESCO,
      headers: RESEARCHER_PAGE,
    });
    expect(headers.get('x-forwarded-for')).toBe(ADDRESS);
    expect(headers.get(POSTHOG_RESEARCHER_PAGE_HEADER)).toBeNull();
  });

  it('can be allowed by a browser on another origin', async () => {
    const preflight = await worker.fetch(
      new Request('https://ph-relay.networkcanvas.com/i/v0/e/', {
        method: 'OPTIONS',
        headers: { origin: FRESCO },
      }),
      {},
      { waitUntil: () => undefined },
    );
    expect(preflight.headers.get('access-control-allow-headers')).toBe(
      `Content-Type, ${POSTHOG_RESEARCHER_PAGE_HEADER}`,
    );
  });

  it('is the real one where Cloudflare also made one up', async () => {
    const { headers } = await received({
      origin: WEBSITE,
      headers: {
        'cf-connecting-ip': '240.16.0.1',
        'cf-connecting-ipv6': '2001:db8::7',
      },
    });
    expect(headers.get('x-forwarded-for')).toBe('2001:db8::7');
  });

  it.each([
    ['Interviewer', 'https://interviewer.networkcanvas.com'],
    ['Interviewer on a tablet', 'capacitor://localhost'],
    ['a Fresco page without the mark', FRESCO],
    [
      'a Fresco deployment on our own domain',
      'https://study.networkcanvas.com',
    ],
    ['a lookalike of a website', 'https://networkcanvas.com.example.edu'],
    ['the server of a Fresco deployment', undefined],
  ])('is never passed on for %s', async (_app, origin) => {
    const { headers } = await received({ origin, headers: LOCATION_HEADERS });
    for (const name of [...ADDRESS_HEADERS, ...Object.keys(LOCATION_HEADERS)]) {
      expect(headers.get(name)).toBeNull();
    }
  });

  it.each([
    ['anonymous feedback', '{"properties":{"$geoip_disable":true}}'],
    ['events that cannot be read', 'not a payload'],
  ])('is not passed on with %s from a website', async (_kind, body) => {
    const { headers } = await received({ origin: WEBSITE, body });
    expect(headers.get('x-forwarded-for')).toBeNull();
  });
});

describe("the time zone of the person's device", () => {
  const event = () => ({
    event: 'NodeAdded',
    properties: {
      ...Object.fromEntries(
        POSTHOG_LOCATION_PROPERTIES.map((name) => [name, 'here']),
      ),
      label: 'Zoë 名前',
    },
  });
  const withoutTimeZone = {
    event: 'NodeAdded',
    properties: { label: 'Zoë 名前' },
  };
  const base64 = (value: unknown) =>
    btoa(
      String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))),
    );
  const gzip = (value: unknown) =>
    new Response(
      new Blob([JSON.stringify(value)])
        .stream()
        .pipeThrough(new CompressionStream('gzip')),
    ).arrayBuffer();

  it.each<[string, Sent, unknown]>([
    [
      'gzip',
      {
        path: '/e/?compression=gzip-js&ver=1',
        body: gzip([event(), event()]),
      },
      [withoutTimeZone, withoutTimeZone],
    ],
    [
      'base64, as sendBeacon sends it',
      {
        path: '/e/?compression=base64&ver=1',
        body: `data=${encodeURIComponent(base64(event()))}`,
      },
      withoutTimeZone,
    ],
    [
      'JSON',
      { path: '/e/?ver=1', body: JSON.stringify([event()]) },
      [withoutTimeZone],
    ],
    [
      'a batch',
      {
        path: '/batch/?ver=1',
        body: JSON.stringify({ api_key: 'key', batch: [event()] }),
      },
      { api_key: 'key', batch: [withoutTimeZone] },
    ],
  ])(
    'is removed for a participant, from %s',
    async (_format, sent, expected) => {
      const request = await received({ origin: FRESCO, ...sent });
      expect(new URL(request.url).search).toBe('?ver=1');
      expect(request.headers.get('content-type')).toBe('application/json');
      expect(await request.json()).toEqual(expected);
    },
  );

  it.each([
    ['base64', (value: unknown) => encodeURIComponent(base64(value))],
    ['base64 that was not escaped', (value: unknown) => base64(value)],
    ['JSON', (value: unknown) => encodeURIComponent(JSON.stringify(value))],
  ])(
    'is removed from a form with %s after another field',
    async (_kind, encode) => {
      const request = await received({
        origin: FRESCO,
        path: '/e/',
        body: `sent_at=1&data=${encode(event())}`,
      });
      expect(await request.json()).toEqual(withoutTimeZone);
    },
  );

  it.each([
    ['a website', { origin: WEBSITE }],
    ['a researcher page', { origin: FRESCO, headers: RESEARCHER_PAGE }],
  ])('is kept for %s', async (_page, sent) => {
    const body = await gzip([event()]);
    const path = '/e/?compression=gzip-js';
    const request = await received({ ...sent, path, body });
    expect(new URL(request.url).search).toBe('?compression=gzip-js');
    expect(await request.arrayBuffer()).toEqual(body);
  });

  it('leaves what cannot be read, or is not an event, as it was', async () => {
    for (const path of ['/e/', '/flags/']) {
      const request = await received({ origin: FRESCO, path, body: 'other' });
      expect(await request.text()).toBe('other');
    }
  });
});

describe('events that cannot be checked', () => {
  /** The status that the sender receives, if nothing is sent to PostHog. */
  async function refusal(path: string, init: RequestInit) {
    const upstream = vi.fn();
    vi.stubGlobal('fetch', upstream);
    const { status } = await worker.fetch(
      new Request(`https://ph-relay.networkcanvas.com${path}`, init),
      {},
      { waitUntil: () => undefined },
    );
    expect(upstream).not.toHaveBeenCalled();
    return status;
  }

  it('are refused in the address', async () => {
    expect(await refusal('/e/?data=e30=', { method: 'GET' })).toBe(400);
    expect(await refusal('/e/?data=e30=', { method: 'POST', body: '{}' })).toBe(
      400,
    );
  });

  it('are refused when they expand beyond the limit', async () => {
    const bomb = await new Response(
      new Blob([new Uint8Array(40 * 1024 * 1024)])
        .stream()
        .pipeThrough(new CompressionStream('gzip')),
    ).arrayBuffer();
    expect(bomb.byteLength).toBeLessThan(100 * 1024);
    expect(await refusal('/e/', { method: 'POST', body: bomb })).toBe(413);
  });
});
