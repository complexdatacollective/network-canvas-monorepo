import {
  deleteLocations,
  isEventPath,
  mayBeLocated,
  PayloadTooLargeError,
  readPayload,
} from './events.ts';

type Context = Pick<ExecutionContext, 'waitUntil'>;

const API_HOST = 'us.i.posthog.com';
const ASSET_HOST = 'us-assets.i.posthog.com';

// Never add an app that participants use. An origin that is not listed is
// treated as one, because Fresco runs on domains that this Worker cannot know.
const LOCATED_ORIGINS = new Set([
  'https://networkcanvas.com',
  'https://www.networkcanvas.com',
  'https://documentation.networkcanvas.com',
  'https://protocolgallery.networkcanvas.com',
  'https://architect.networkcanvas.com',
]);

// Must equal POSTHOG_RESEARCHER_PAGE_HEADER in @codaco/shared-consts. It is
// repeated here because that import would add the whole package to the Worker.
const RESEARCHER_PAGE_HEADER = 'x-researcher-page';

const SENDER_HEADERS = new Set([
  'forwarded',
  'x-forwarded-for',
  'true-client-ip',
  'x-real-ip',
  RESEARCHER_PAGE_HEADER,
]);

function corsHeaders(request: Request): HeadersInit {
  return {
    'Access-Control-Allow-Origin': request.headers.get('Origin') || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': `Content-Type, ${RESEARCHER_PAGE_HEADER}`,
    'Access-Control-Max-Age': '86400',
  };
}

function addCorsHeaders(response: Response, request: Request): Response {
  const newResponse = new Response(response.body, response);
  for (const [key, value] of Object.entries(corsHeaders(request))) {
    newResponse.headers.set(key, value);
  }
  return newResponse;
}

async function handleRequest(request: Request, ctx: Context) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  const url = new URL(request.url);
  const pathname = url.pathname;
  const search = url.search;
  const pathWithParams = pathname + search;

  let response: Response;
  if (pathname.startsWith('/static/')) {
    response = await retrieveStatic(request, pathWithParams, ctx);
  } else {
    try {
      response = await forwardRequest(request, pathWithParams);
    } catch (error) {
      if (!(error instanceof PayloadTooLargeError)) throw error;
      response = new Response('The events are too large.', { status: 413 });
    }
  }

  return addCorsHeaders(response, request);
}

async function retrieveStatic(
  request: Request,
  pathname: string,
  ctx: Context,
) {
  let response = await caches.default.match(request);
  if (!response) {
    response = await fetch(`https://${ASSET_HOST}${pathname}`);
    ctx.waitUntil(caches.default.put(request, response.clone()));
  }
  return response;
}

async function forwardRequest(request: Request, pathWithSearch: string) {
  // Joined as one string, because a path that starts with `//` would replace
  // the host if it was resolved against a base URL.
  const url = new URL(`https://${API_HOST}${pathWithSearch}`);
  const isEvents = isEventPath(url.pathname);
  // PostHog also accepts events in the address, where they would not be checked.
  if (isEvents && (request.method !== 'POST' || url.searchParams.has('data'))) {
    return new Response('Send events in the body of a POST request.', {
      status: 400,
    });
  }

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const received = hasBody ? await request.arrayBuffer() : null;
  let body: BodyInit | null = received;

  // With Pseudo-IPv4 in overwrite mode, CF-Connecting-IP is a made-up address,
  // and CF-Connecting-IPv6 is the real one.
  const clientAddress =
    request.headers.get('cf-connecting-ipv6') ??
    request.headers.get('cf-connecting-ip');
  const originHeaders = new Headers(request.headers);
  originHeaders.delete('cookie');
  // A participant's network address and location must not reach PostHog.
  // Cloudflare describes the sender in headers that start with `cf-`.
  for (const header of request.headers.keys()) {
    if (header.startsWith('cf-') || SENDER_HEADERS.has(header)) {
      originHeaders.delete(header);
    }
  }

  const isResearcherPage =
    LOCATED_ORIGINS.has(request.headers.get('origin') ?? '') ||
    request.headers.get(RESEARCHER_PAGE_HEADER) === 'true';
  const payload =
    isEvents && received ? await readPayload(received) : undefined;

  if (isResearcherPage) {
    // PostHog works out a person's location from this address.
    if (clientAddress && (!isEvents || mayBeLocated(payload))) {
      originHeaders.set('x-forwarded-for', clientAddress);
    }
  } else if (deleteLocations(payload)) {
    // Installed versions of the apps still send these. The events are sent on
    // as plain JSON, whatever format they arrived in.
    body = JSON.stringify(payload);
    url.searchParams.delete('compression');
    originHeaders.set('content-type', 'application/json');
    originHeaders.delete('content-encoding');
    originHeaders.delete('content-length');
  }

  const originRequest = new Request(url, {
    method: request.method,
    headers: originHeaders,
    body,
    redirect: request.redirect,
  });

  return await fetch(originRequest);
}

export default {
  async fetch(request: Request, _env: Env, ctx: Context) {
    return handleRequest(request, ctx);
  },
};
