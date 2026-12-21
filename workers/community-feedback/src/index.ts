/**
 * Posts feedback written in Architect or Interviewer as a new topic on the
 * community forum, under one shared forum account, so that the person who
 * wrote it stays anonymous.
 *
 * A browser cannot forge `Origin`, so the allow-list stops any other website
 * from posting through the Worker. It does not stop a script that sets the
 * header itself, which is why posts are also rate-limited.
 */

const MAX_TITLE_LENGTH = 255;
const MAX_BODY_LENGTH = 20_000;

type FeedbackPost = { title: string; body: string };

/**
 * `DEV_ALLOWED_ORIGIN` is set only in `.dev.vars` for local development, so
 * the generated `Env` does not declare it.
 */
type FeedbackEnv = Env & { DEV_ALLOWED_ORIGIN?: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

function readPost(value: unknown): FeedbackPost | null {
  if (!isRecord(value)) return null;
  const { title, body } = value;
  if (typeof title !== 'string' || typeof body !== 'string') return null;
  const post = { title: title.trim(), body: body.trim() };
  if (post.title === '' || post.title.length > MAX_TITLE_LENGTH) return null;
  if (post.body === '' || post.body.length > MAX_BODY_LENGTH) return null;
  return post;
}

function appFor(request: Request, env: FeedbackEnv): string | null {
  const origin = request.headers.get('Origin');
  if (origin === null) return null;
  if (env.DEV_ALLOWED_ORIGIN && origin === env.DEV_ALLOWED_ORIGIN) {
    return 'a local development build';
  }
  const apps: Record<string, string> = env.ALLOWED_ORIGINS;
  return Object.hasOwn(apps, origin) ? (apps[origin] ?? null) : null;
}

const corsHeaders = (origin: string): Record<string, string> => ({
  'Access-Control-Allow-Origin': origin,
  'Vary': 'Origin',
});

const json = (status: number, body: unknown, headers: HeadersInit) =>
  Response.json(body, { status, headers });

async function createTopic(
  post: FeedbackPost,
  app: string,
  env: Env,
): Promise<Response> {
  // A request of its own, so nothing of the sender's (their address, their
  // cookies) reaches the forum.
  return fetch(new URL('/posts.json', env.DISCOURSE_URL), {
    method: 'POST',
    headers: {
      'Api-Key': env.DISCOURSE_API_KEY,
      'Api-Username': env.DISCOURSE_USERNAME,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify({
      title: post.title,
      raw: `${post.body}\n\n---\n*Sent anonymously from ${app}.*`,
      category: env.DISCOURSE_CATEGORY_ID,
    }),
  });
}

function discourseErrors(value: unknown): string[] {
  if (!isRecord(value) || !Array.isArray(value.errors)) return [];
  return value.errors.filter(
    (error): error is string => typeof error === 'string',
  );
}

function topicUrl(value: unknown, env: Env): string | null {
  if (!isRecord(value)) return null;
  const { topic_id: id, topic_slug: slug } = value;
  if (typeof id !== 'number' || typeof slug !== 'string') return null;
  return new URL(`/t/${slug}/${id}`, env.DISCOURSE_URL).toString();
}

/**
 * Whether this post is within the rate limits. The sender's address is only
 * the key that Cloudflare counts posts under: it is not stored or logged here.
 * A post refused by the limit on its address does not count towards the total.
 */
async function withinRateLimits(
  request: Request,
  env: FeedbackEnv,
): Promise<boolean> {
  const address = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const perAddress = await env.POSTS_PER_ADDRESS.limit({ key: address });
  if (!perAddress.success) return false;
  const inTotal = await env.POSTS_IN_TOTAL.limit({ key: 'all' });
  return inTotal.success;
}

async function handleRequest(
  request: Request,
  env: FeedbackEnv,
): Promise<Response> {
  const app = appFor(request, env);
  const origin = request.headers.get('Origin');
  if (app === null || origin === null) {
    return new Response(null, { status: 403 });
  }
  const cors = corsHeaders(origin);

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...cors,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
      },
    });
  }
  if (request.method !== 'POST') {
    return new Response(null, {
      status: 405,
      headers: { ...cors, Allow: 'POST, OPTIONS' },
    });
  }

  const post = readPost(await request.json().catch(() => null));
  if (post === null) return json(400, { errors: [] }, cors);

  if (!(await withinRateLimits(request, env))) {
    return json(429, { errors: [] }, { ...cors, 'Retry-After': '60' });
  }

  const response = await createTopic(post, app, env);
  const answer: unknown = await response.json().catch(() => null);
  if (response.ok) {
    return json(201, { url: topicUrl(answer, env) }, cors);
  }
  if (response.status === 422) {
    return json(422, { errors: discourseErrors(answer) }, cors);
  }
  // The forum's status only; never what was written.
  console.error(`The forum refused a post with HTTP ${response.status}.`);
  return json(502, { errors: [] }, cors);
}

export default {
  async fetch(request: Request, env: FeedbackEnv) {
    return handleRequest(request, env);
  },
};
