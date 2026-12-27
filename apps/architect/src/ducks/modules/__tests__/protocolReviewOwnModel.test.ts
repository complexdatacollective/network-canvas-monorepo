// fake-indexeddb must be installed before Dexie opens a database.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OWN_MODEL,
  type OwnModelSettings,
} from '@codaco/protocol-builder-core/review/ownModel';
import {
  chatChunk,
  makeFinding,
  op,
} from '@codaco/protocol-builder-core/testing/reviewFixtures';
import { posthog } from '~/analytics';
import { readReviewRecord } from '~/protocolReview/reviewStore';
import {
  PROTOCOL_REVIEW_OWN_MODEL_KEY,
  PROTOCOL_REVIEW_PROVIDER_KEY,
  PROTOCOL_REVIEW_QUOTA_KEY,
} from '~/utils/storageNames';

import {
  makeReviewStore,
  openProtocol,
  sessionOf,
  stateOf,
  stopReview,
  type ReviewStore,
} from './protocolReviewStore';

vi.mock('~/analytics', () => ({ posthog: { capture: vi.fn() } }));

const SETTINGS: OwnModelSettings = {
  address: 'http://localhost:11434/v1',
  model: 'llama',
  apiKey: 'sk-own',
};

const ENDPOINT = 'http://localhost:11434/v1/chat/completions';

const { id: _id, ...WRITTEN } = makeFinding(
  'x',
  [op('set', '/stages/names/prompts/p1/text', 'Name everyone you know')],
  { stageId: 'names', severity: 'serious', category: 'wording' },
);
const ANSWER = JSON.stringify({ findings: [WRITTEN] });

/** A stand-in for the researcher's endpoint, which answers when released. */
const ownEndpoint = () => {
  const encoder = new TextEncoder();
  let stream: ReadableStreamDefaultController<Uint8Array> | undefined;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      stream = controller;
    },
  });
  const urls: string[] = [];
  const fetchImpl = vi.fn<typeof fetch>(async (url, init) => {
    urls.push(
      typeof url === 'string' ? url : url instanceof URL ? url.href : url.url,
    );
    init?.signal?.addEventListener('abort', () => {
      try {
        stream?.error(new DOMException('Aborted', 'AbortError'));
      } catch {
        // Already closed.
      }
    });
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  });
  return {
    fetchImpl,
    urls,
    answer: (content: string = ANSWER) => {
      stream?.enqueue(
        encoder.encode(`${chatChunk({ content })}data: [DONE]\n\n`),
      );
      stream?.close();
    },
  };
};

/** Opens a protocol in a browser that has chosen its own model. */
const openWithOwnModel = async (store: ReviewStore) => {
  const id = await openProtocol(store);
  sessionOf(store).saveOwnModel(SETTINGS);
  sessionOf(store).chooseWriter(OWN_MODEL);
  return id;
};

const spentQuota = () =>
  JSON.stringify({
    limit: 5,
    remaining: 0,
    resetsAt: new Date(Date.now() + 60_000).toISOString(),
  });

let store: ReviewStore;

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async () => {
      throw new Error('This test must not send a request');
    }),
  );
  store = makeReviewStore();
  localStorage.clear();
  vi.mocked(posthog.capture).mockClear();
});

afterEach(() => {
  stopReview(store);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('who writes the review', () => {
  it('is read from this browser when a protocol opens', async () => {
    localStorage.setItem(
      PROTOCOL_REVIEW_OWN_MODEL_KEY,
      JSON.stringify(SETTINGS),
    );
    localStorage.setItem(PROTOCOL_REVIEW_PROVIDER_KEY, OWN_MODEL);
    await openProtocol(store);
    expect(stateOf(store).ownModel).toEqual(SETTINGS);
    expect(stateOf(store).writer).toBe(OWN_MODEL);
  });

  it('keeps the endpoint in this browser when it is saved', async () => {
    await openWithOwnModel(store);
    expect(
      JSON.parse(localStorage.getItem(PROTOCOL_REVIEW_OWN_MODEL_KEY) ?? ''),
    ).toEqual(SETTINGS);
    expect(localStorage.getItem(PROTOCOL_REVIEW_PROVIDER_KEY)).toBe(OWN_MODEL);
  });
});

describe('a review the researcher’s own model writes', () => {
  it('goes only to their endpoint, and is saved as any review is', async () => {
    const id = await openWithOwnModel(store);
    await sessionOf(store).setShareReviews(true);
    const endpoint = ownEndpoint();
    vi.stubGlobal('fetch', endpoint.fetchImpl);

    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(endpoint.fetchImpl).toHaveBeenCalled());
    expect(stateOf(store).run).toMatchObject({
      status: 'running',
      provider: OWN_MODEL,
    });
    endpoint.answer();

    expect(await run).toEqual({ status: 'completed', findingCount: 1 });
    // One request, to the endpoint: nothing went to the review service.
    expect(endpoint.urls).toEqual([ENDPOINT]);

    const record = await readReviewRecord(id);
    expect(record.review).toMatchObject({
      provider: OWN_MODEL,
      locale: 'en',
      findings: [{ decision: 'undecided' }],
    });
    expect(record.review?.reviewId).toMatch(/^[0-9a-f-]{36}$/u);
    expect(stateOf(store).findings).toMatchObject([
      { id: 'f1', severity: 'serious' },
    ]);
  });

  it('is never shared, whatever was chosen for the protocol, and says so in its analytics', async () => {
    await openWithOwnModel(store);
    await sessionOf(store).setShareReviews(true);
    const endpoint = ownEndpoint();
    vi.stubGlobal('fetch', endpoint.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(endpoint.fetchImpl).toHaveBeenCalled());
    endpoint.answer();
    await run;

    expect(posthog.capture).toHaveBeenCalledWith('protocol_review_started', {
      share: false,
      provider: OWN_MODEL,
    });
    expect(posthog.capture).toHaveBeenCalledWith(
      'protocol_review_completed',
      expect.objectContaining({ provider: OWN_MODEL, finding_count: 1 }),
    );
    // Where the endpoint is, which model and the key are told to nobody.
    expect(JSON.stringify(vi.mocked(posthog.capture).mock.calls)).not.toMatch(
      /localhost|llama|sk-own/u,
    );
  });

  it('is not held by the service’s hourly limit, and does not count against it', async () => {
    localStorage.setItem(PROTOCOL_REVIEW_QUOTA_KEY, spentQuota());
    await openProtocol(store);
    expect(await sessionOf(store).start()).toEqual({
      status: 'refused',
      reason: 'hourly_limit',
    });

    sessionOf(store).saveOwnModel(SETTINGS);
    sessionOf(store).chooseWriter(OWN_MODEL);

    const before = localStorage.getItem(PROTOCOL_REVIEW_QUOTA_KEY);
    const endpoint = ownEndpoint();
    vi.stubGlobal('fetch', endpoint.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(endpoint.fetchImpl).toHaveBeenCalled());
    endpoint.answer();
    expect(await run).toMatchObject({ status: 'completed' });
    expect(localStorage.getItem(PROTOCOL_REVIEW_QUOTA_KEY)).toBe(before);
  });

  it('starts while offline: the endpoint may be on this computer', async () => {
    await openWithOwnModel(store);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const endpoint = ownEndpoint();
    vi.stubGlobal('fetch', endpoint.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(endpoint.fetchImpl).toHaveBeenCalled());
    endpoint.answer();
    expect(await run).toMatchObject({ status: 'completed' });
  });

  it('fails with the endpoint’s own code, and saves nothing', async () => {
    const id = await openWithOwnModel(store);
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => new Response('{}', { status: 401 })),
    );
    expect(await sessionOf(store).start()).toEqual({
      status: 'failed',
      code: 'refused',
      provider: OWN_MODEL,
    });
    expect(stateOf(store).run).toEqual({
      status: 'failed',
      code: 'refused',
      provider: OWN_MODEL,
    });
    expect((await readReviewRecord(id)).review).toBeNull();
    expect(posthog.capture).toHaveBeenCalledWith('protocol_review_failed', {
      error_code: 'refused',
      provider: OWN_MODEL,
    });
  });

  it('does not take an answer it cannot read for a review with no problems', async () => {
    const id = await openWithOwnModel(store);
    const endpoint = ownEndpoint();
    vi.stubGlobal('fetch', endpoint.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(endpoint.fetchImpl).toHaveBeenCalled());
    endpoint.answer('Your protocol looks fine to me.');
    expect(await run).toMatchObject({
      status: 'failed',
      code: 'unreadable_answer',
    });
    expect((await readReviewRecord(id)).review).toBeNull();
  });

  it('stops when cancelled, without counting against the hourly limit', async () => {
    await openWithOwnModel(store);
    const endpoint = ownEndpoint();
    vi.stubGlobal('fetch', endpoint.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(endpoint.fetchImpl).toHaveBeenCalled());

    sessionOf(store).cancel();
    expect(await run).toEqual({ status: 'cancelled' });
    expect(stateOf(store).run).toEqual({ status: 'idle' });
    // A review of the service's that is stopped is counted; this one is not.
    expect(localStorage.getItem(PROTOCOL_REVIEW_QUOTA_KEY)).toBeNull();
    expect(stateOf(store).quota).toBeNull();
  });
});
