// fake-indexeddb must be installed before Dexie opens a database.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { withSuppliedWording } from '@codaco/interview/supplied-wording';
import {
  FINDING_CATEGORIES,
  FINDING_SEVERITIES,
  type Finding,
  type ProviderAvailability,
  REVIEW_ERROR_CODES,
  REVIEW_PROVIDERS,
  type ReviewResult,
} from '@codaco/protocol-builder-core/review/contract';
import { FINDING_DECISIONS } from '@codaco/protocol-builder-core/review/record';
import {
  makeFinding,
  makeProtocol,
  op,
  STUDY_CONTEXT,
  WELCOME_STAGE_ID,
  NAMES_STAGE_ID,
  NAMES_PROMPT_ID,
  FINISH_STAGE_ID,
  PERSON,
} from '@codaco/protocol-builder-core/testing/reviewFixtures';
import { WITHHELD_API_KEY } from '@codaco/protocol-builder/review/reviewSession';
import { type ReviewEvent } from '@codaco/protocol-review-worker/contract';
import { posthog } from '~/analytics';
import { timelineActions } from '~/ducks/middleware/timeline';
import {
  actionCreators,
  setActiveProtocol,
} from '~/ducks/modules/activeProtocol';
import {
  getActiveProtocolId,
  setActiveProtocolId,
  setProtocolLockState,
} from '~/ducks/modules/app';
import { test as stagesTest } from '~/ducks/modules/protocol/stages';
import { editProtocol } from '~/protocolBuilder/__tests__/editProtocol';
import { openStage } from '~/protocolBuilder/editorDrafts';
import { reviewSessionOf } from '~/protocolReview/reviewListener';
import {
  clearReviewRecords,
  readReviewRecord,
} from '~/protocolReview/reviewStore';
import {
  PROTOCOL_REVIEW_PROVIDER_KEY,
  PROTOCOL_REVIEW_QUOTA_KEY,
} from '~/utils/storageNames';

import {
  fixesChecked,
  makeReviewStore,
  openProtocol,
  sessionOf,
  stateOf,
  stopReview,
  type ReviewStore,
} from './protocolReviewStore';

vi.mock('~/analytics', () => ({
  posthog: { capture: vi.fn() },
  sendFeedbackEvent: vi.fn(async () => {}),
}));

const FINDINGS: Finding[] = [
  makeFinding(
    'prompt',
    [
      op(
        'set',
        `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`,
        'Name everyone you know',
      ),
    ],
    { stageId: NAMES_STAGE_ID, severity: 'serious', category: 'wording' },
  ),
  makeFinding(
    'title',
    [op('set', `/stages/${WELCOME_STAGE_ID}/label`, 'Welcome to our study')],
    { stageId: WELCOME_STAGE_ID, severity: 'suggestion', category: 'burden' },
  ),
  makeFinding(
    'broken',
    [op('set', `/stages/${WELCOME_STAGE_ID}/type`, 'NotAStage')],
    {
      codebookEntity: 'node',
      codebookTypeId: PERSON,
      category: 'structure',
    },
  ),
  makeFinding('advice', [], { category: 'research_fit' }),
];

const RESULT: ReviewResult = {
  reviewId: '0b8f4c1e-9d0a-4a3e-8f8f-1f2e3d4c5b6a',
  findings: FINDINGS,
  quota: { limit: 5, remaining: 4, resetsAt: '2099-01-01T00:00:00.000Z' },
};

/** A streamed answer the test releases event by event. */
const gatedAnswer = () => {
  const encoder = new TextEncoder();
  let stream: ReadableStreamDefaultController<Uint8Array> | undefined;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      stream = controller;
    },
  });
  let requestBody: unknown;
  const fetchImpl = vi.fn<typeof fetch>(async (_url, init) => {
    requestBody = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  });
  return {
    fetchImpl,
    requestBody: () => requestBody,
    send: (event: ReviewEvent) =>
      stream?.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)),
    finish: (result: ReviewResult = RESULT) => {
      stream?.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({ type: 'result', result })}\n\n`,
        ),
      );
      stream?.close();
    },
  };
};

const answering = (result: ReviewResult = RESULT) => {
  const answer = gatedAnswer();
  answer.finish(result);
  return answer;
};

const protocolOf = (store: ReviewStore) => {
  const protocol = store.getState().activeProtocol.present;
  if (!protocol) throw new Error('No protocol open');
  return protocol;
};

const promptText = (store: ReviewStore) => {
  const stage = protocolOf(store).stages[1];
  return stage && 'prompts' in stage ? stage.prompts[0]?.text : undefined;
};

const findingOf = (store: ReviewStore, id: string) => {
  const finding = stateOf(store).findings.find(
    (candidate) => candidate.id === id,
  );
  if (!finding) throw new Error(`No finding ${id}`);
  return finding;
};

/** Opens a protocol and completes a review of it. */
const reviewed = async (store: ReviewStore) => {
  const id = await openProtocol(store);
  vi.stubGlobal('fetch', answering().fetchImpl);
  expect(await sessionOf(store).start()).toEqual({
    status: 'completed',
    findingCount: FINDINGS.length,
  });
  await fixesChecked(store);
  return id;
};

let store: ReviewStore;

beforeEach(() => {
  // A test that does not answer the request itself must never reach a network.
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async () => {
      throw new Error('This test must not request a review');
    }),
  );
  store = makeReviewStore();
  localStorage.clear();
  vi.mocked(posthog.capture).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  stopReview(store);
});

describe('startReview refusals', () => {
  it('refuses when offline', async () => {
    await openProtocol(store);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(await sessionOf(store).start()).toEqual({
      status: 'refused',
      reason: 'offline',
    });
  });

  it('has no session to review with while nothing is open', async () => {
    expect(reviewSessionOf(store).getSnapshot()).toBeNull();
    // The control: opening a protocol makes one.
    await openProtocol(store);
    expect(reviewSessionOf(store).getSnapshot()).not.toBeNull();
  });

  it('refuses when the experiment is off', async () => {
    const { experiments: _off, ...withoutExperiment } = makeProtocol();
    await openProtocol(store, withoutExperiment);
    expect(await sessionOf(store).start()).toMatchObject({
      reason: 'experiment_off',
    });
  });

  it('refuses when the study details are missing or incomplete', async () => {
    await openProtocol(
      store,
      makeProtocol({ experiments: { protocolReview: {} } }),
    );
    expect(await sessionOf(store).start()).toMatchObject({
      reason: 'missing_study_context',
    });
    await openProtocol(
      store,
      makeProtocol({
        experiments: {
          protocolReview: {
            studyContext: { ...STUDY_CONTEXT, synopsis: ' ' },
          },
        },
      }),
    );
    expect(await sessionOf(store).start()).toMatchObject({
      reason: 'missing_study_context',
    });
  });

  it('reviews a protocol whose study details have no research questions, sending none', async () => {
    await openProtocol(
      store,
      makeProtocol({
        experiments: {
          protocolReview: {
            studyContext: { ...STUDY_CONTEXT, researchQuestions: [] },
          },
        },
      }),
    );
    const answer = answering();
    vi.stubGlobal('fetch', answer.fetchImpl);
    expect(await sessionOf(store).start()).toMatchObject({
      status: 'completed',
    });
    expect(answer.requestBody()).toMatchObject({
      studyContext: { ...STUDY_CONTEXT, researchQuestions: [] },
    });
  });

  it('names what stops a review being asked for ahead of study details still to give', async () => {
    // The dialog a review is asked for through is where the details are
    // given, so they are the last thing to stand in the way.
    const now = Date.now();
    localStorage.setItem(
      PROTOCOL_REVIEW_QUOTA_KEY,
      JSON.stringify({
        limit: 5,
        remaining: 0,
        resetsAt: new Date(now + 60_000).toISOString(),
      }),
    );
    await openProtocol(
      store,
      makeProtocol({ experiments: { protocolReview: {} } }),
    );
    expect(await sessionOf(store).start()).toEqual({
      status: 'refused',
      reason: 'hourly_limit',
    });
    vi.useFakeTimers({ now: now + 60_000, toFake: ['Date'] });
    expect(await sessionOf(store).start()).toEqual({
      status: 'refused',
      reason: 'missing_study_context',
    });
  });

  it('refuses while a review is running', async () => {
    await openProtocol(store);
    const answer = gatedAnswer();
    vi.stubGlobal('fetch', answer.fetchImpl);
    const first = sessionOf(store).start();
    await vi.waitFor(() => {
      expect(stateOf(store).run.status).toBe('running');
    });
    expect(await sessionOf(store).start()).toMatchObject({
      reason: 'running',
    });
    answer.finish();
    expect(await first).toMatchObject({ status: 'completed' });
    expect(answer.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('reviews again though nothing has changed since the last review', async () => {
    await reviewed(store);
    const first = stateOf(store).summary?.reviewId;
    vi.stubGlobal(
      'fetch',
      answering({
        ...RESULT,
        reviewId: '5d2c1b0a-7e6f-4a3b-9c8d-0f1e2d3c4b5a',
      }).fetchImpl,
    );
    expect(await sessionOf(store).start()).toMatchObject({
      status: 'completed',
    });
    expect(stateOf(store).summary?.reviewId).toBe(
      '5d2c1b0a-7e6f-4a3b-9c8d-0f1e2d3c4b5a',
    );
    expect(first).not.toBe('5d2c1b0a-7e6f-4a3b-9c8d-0f1e2d3c4b5a');
  });

  it('refuses while the stored hourly quota is used up, and not once it resets', async () => {
    const now = Date.now();
    localStorage.setItem(
      PROTOCOL_REVIEW_QUOTA_KEY,
      JSON.stringify({
        limit: 5,
        remaining: 0,
        resetsAt: new Date(now + 60_000).toISOString(),
      }),
    );
    await openProtocol(store);
    expect(await sessionOf(store).start()).toEqual({
      status: 'refused',
      reason: 'hourly_limit',
    });
    vi.useFakeTimers({ now: now + 60_000, toFake: ['Date'] });
    vi.stubGlobal('fetch', answering().fetchImpl);
    expect(await sessionOf(store).start()).toMatchObject({
      status: 'completed',
    });
  });
});

describe('a review run', () => {
  it('sends the protocol with the wording a participant is shown written out, and saves the result beside it', async () => {
    const id = await openProtocol(store);
    const answer = gatedAnswer();
    vi.stubGlobal('fetch', answer.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(answer.fetchImpl).toHaveBeenCalled());

    // The store holds none of the Finish button's wording, because it reads
    // as Network Canvas words it; the review is sent it all the same.
    expect(protocolOf(store).stages[2]).not.toHaveProperty('finishLabel');
    const sent = answer.requestBody();
    expect(sent).toEqual({
      installationId: expect.stringMatching(/^[0-9a-f-]{36}$/u),
      provider: 'anthropic',
      locale: 'en',
      share: false,
      studyContext: STUDY_CONTEXT,
      protocol: JSON.parse(
        JSON.stringify({
          ...withSuppliedWording(protocolOf(store)),
          experiments: undefined,
        }),
      ),
    });
    expect(sent).toMatchObject({
      protocol: {
        stages: [{}, {}, { finishLabel: { en: 'Finish', fr: 'Terminer' } }],
      },
    });

    answer.send({ type: 'progress', received: 2000 });
    await vi.waitFor(() => {
      expect(stateOf(store).run).toMatchObject({
        status: 'running',
        received: 2000,
      });
    });
    answer.finish();
    expect(await run).toEqual({ status: 'completed', findingCount: 4 });

    expect(stateOf(store).run).toEqual({ status: 'idle' });
    const stored = await readReviewRecord(id);
    expect(stored.review?.findings.map((f) => f.finding.id)).toEqual([
      'prompt',
      'title',
      'broken',
      'advice',
    ]);
    expect(stored.review?.locale).toBe('en');
    expect(stored.review?.provider).toBe('anthropic');
    expect(stateOf(store).counts).toEqual({
      total: 4,
      undecided: 4,
      fixed: 0,
      mine: 0,
      done: 0,
      dismissed: 0,
    });
    expect(
      JSON.parse(localStorage.getItem(PROTOCOL_REVIEW_QUOTA_KEY) ?? ''),
    ).toEqual(RESULT.quota);
  });

  it('withholds every API key from the protocol it sends, and sends the other resources as the protocol names them', async () => {
    await openProtocol(
      store,
      makeProtocol({
        assetManifest: {
          map: {
            id: 'map',
            type: 'apikey',
            name: 'Mapbox key',
            value: 'pk.a-real-secret',
          },
          photo: {
            id: 'photo',
            type: 'image',
            name: 'Campus',
            source: 'campus.png',
          },
        },
      }),
    );
    const answer = gatedAnswer();
    vi.stubGlobal('fetch', answer.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(answer.fetchImpl).toHaveBeenCalled());

    const sent = answer.requestBody();
    expect(JSON.stringify(sent)).not.toContain('pk.a-real-secret');
    expect(sent).toMatchObject({
      protocol: {
        assetManifest: {
          map: {
            id: 'map',
            type: 'apikey',
            name: 'Mapbox key',
            value: WITHHELD_API_KEY,
          },
          photo: {
            id: 'photo',
            type: 'image',
            name: 'Campus',
            source: 'campus.png',
          },
        },
      },
    });
    // Only the copy that is sent: the protocol keeps its key.
    expect(protocolOf(store).assetManifest?.map).toMatchObject({
      value: 'pk.a-real-secret',
    });
    answer.finish();
    await run;
  });

  it('records targets against the protocol sent, when the answer arrives after it changed', async () => {
    await openProtocol(store);
    const answer = gatedAnswer();
    vi.stubGlobal('fetch', answer.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(answer.fetchImpl).toHaveBeenCalled());

    // The researcher rewrites the prompt while the review runs, as the
    // stage editor writes a translation.
    editProtocol(store, {
      type: 'setLocalizedStrings',
      updates: [
        {
          path: ['stages', 1, 'prompts', 0, 'text'],
          value: { en: 'My own words', fr: 'Nommez' },
        },
      ],
    });
    answer.finish();
    await run;
    await fixesChecked(store);

    expect(findingOf(store, 'prompt').availability).toBe('changed');
    expect(findingOf(store, 'prompt').canFix).toBe(false);
    expect(findingOf(store, 'title').availability).toBe('available');
    expect(await sessionOf(store).decide('prompt', 'fix')).toEqual({
      ok: false,
      reason: 'changed',
    });
    expect(promptText(store)).toEqual({ en: 'My own words', fr: 'Nommez' });
  });

  it('aborts a review in flight when its protocol closes, and saves nothing', async () => {
    const id = await openProtocol(store);
    const answer = gatedAnswer();
    vi.stubGlobal('fetch', answer.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(answer.fetchImpl).toHaveBeenCalled());
    store.dispatch(setActiveProtocolId(null));
    expect(await run).toEqual({ status: 'cancelled' });
    expect((await readReviewRecord(id)).review).toBeNull();
  });

  it('cancels on request', async () => {
    const id = await openProtocol(store);
    const answer = gatedAnswer();
    vi.stubGlobal('fetch', answer.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(answer.fetchImpl).toHaveBeenCalled());
    sessionOf(store).cancel();
    expect(await run).toEqual({ status: 'cancelled' });
    expect(stateOf(store).run).toEqual({ status: 'idle' });
    expect((await readReviewRecord(id)).review).toBeNull();
  });

  it('fails with the service’s code, and remembers an hourly limit', async () => {
    await openProtocol(store);
    const retryAt = '2099-01-01T00:00:00.000Z';
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(
        async () =>
          new Response(JSON.stringify({ error: 'hourly_limit', retryAt }), {
            status: 429,
          }),
      ),
    );
    expect(await sessionOf(store).start()).toEqual({
      status: 'failed',
      code: 'hourly_limit',
      retryAt,
      provider: 'anthropic',
    });
    expect(stateOf(store).run).toEqual({
      status: 'failed',
      code: 'hourly_limit',
      retryAt,
      provider: 'anthropic',
    });
    expect(stateOf(store).quota).toEqual({
      limit: 5,
      remaining: 0,
      resetsAt: retryAt,
    });
    expect(await sessionOf(store).start()).toEqual({
      status: 'refused',
      reason: 'hourly_limit',
    });
    expect(posthog.capture).toHaveBeenCalledWith('protocol_review_failed', {
      error_code: 'hourly_limit',
      provider: 'anthropic',
    });
  });

  it('shows how much of the thinking and of the answer has arrived', async () => {
    await openProtocol(store);
    const answer = gatedAnswer();
    vi.stubGlobal('fetch', answer.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(answer.fetchImpl).toHaveBeenCalled());

    answer.send({ type: 'progress', received: 0, thinking: 3000 });
    await vi.waitFor(() => {
      expect(stateOf(store).run).toMatchObject({ received: 0, thinking: 3000 });
    });
    answer.send({ type: 'progress', received: 40, thinking: 3000 });
    await vi.waitFor(() => {
      expect(stateOf(store).run).toMatchObject({
        received: 40,
        thinking: 3000,
      });
    });
    answer.finish();
    await run;
  });
});

describe('decisions', () => {
  it('derives availability from the protocol as it stands', async () => {
    await reviewed(store);
    expect(findingOf(store, 'prompt')).toMatchObject({
      status: 'undecided',
      availability: 'available',
      canFix: true,
      location: {
        kind: 'stage',
        position: 2,
        place: { page: 'stage', stageId: NAMES_STAGE_ID },
      },
      textEdits: [
        {
          now: 'Name people',
          after: 'Name everyone you know',
          locale: 'en',
          otherTranslations: ['fr'],
        },
      ],
    });
    expect(findingOf(store, 'broken')).toMatchObject({
      availability: 'invalid',
      canFix: false,
    });
    expect(findingOf(store, 'advice')).toMatchObject({
      availability: 'none',
      canFix: false,
    });
  });

  it('Fix for me applies the edits as one undo step, which the app’s Undo takes back', async () => {
    await reviewed(store);
    const pastBefore = store.getState().activeProtocol.past.length;
    expect(await sessionOf(store).decide('prompt', 'fix')).toEqual({
      ok: true,
    });
    expect(store.getState().activeProtocol.past).toHaveLength(pastBefore + 1);
    // The other translation is kept, as Architect's own editors keep it.
    expect(promptText(store)).toEqual({
      en: 'Name everyone you know',
      fr: 'Nommez',
    });
    expect(findingOf(store, 'prompt')).toMatchObject({
      status: 'fixed',
      decision: 'fix',
      canUndo: true,
    });
    expect(stateOf(store).counts.fixed).toBe(1);

    store.dispatch(timelineActions.undo());
    expect(promptText(store)).toEqual({ en: 'Name people', fr: 'Nommez' });
    expect(findingOf(store, 'prompt')).toMatchObject({
      status: 'undecided',
      canUndo: false,
    });

    store.dispatch(timelineActions.redo());
    expect(findingOf(store, 'prompt').status).toBe('fixed');
  });

  it('does not remove the stage an editor has open, which would lose its draft', async () => {
    await openProtocol(store);
    const [first] = protocolOf(store).stages;
    if (!first) throw new Error('The fixture needs a stage');
    const removal = makeFinding('drop', [op('remove', `/stages/${first.id}`)], {
      stageId: first.id,
      category: 'structure',
    });
    vi.stubGlobal(
      'fetch',
      answering({ ...RESULT, findings: [removal] }).fetchImpl,
    );
    await sessionOf(store).start();
    await fixesChecked(store);
    const before = protocolOf(store);

    const close = openStage.registerStage(first.id, () => {});
    expect(await sessionOf(store).decide('drop', 'fix')).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(protocolOf(store)).toBe(before);

    close();
    expect(await sessionOf(store).decide('drop', 'fix')).toEqual({
      ok: true,
    });
    expect(protocolOf(store).stages.map((stage) => stage.id)).not.toContain(
      first.id,
    );
  });

  it('does not change the interface of the stage an editor has open', async () => {
    await openProtocol(store);
    const names = protocolOf(store).stages.find(
      (stage) => stage.id === NAMES_STAGE_ID,
    );
    if (!names) throw new Error('The fixture needs the names stage');
    const converted = makeFinding(
      'convert',
      [
        op('set', `/stages/${WELCOME_STAGE_ID}`, {
          ...names,
          id: WELCOME_STAGE_ID,
          prompts: [
            {
              id: '5b0c2a4e-1f7d-4c3a-8e9b-0a1b2c3d4e09',
              text: { en: 'Name others', fr: 'Autres' },
            },
          ],
        }),
      ],
      { stageId: WELCOME_STAGE_ID, category: 'structure' },
    );
    vi.stubGlobal(
      'fetch',
      answering({ ...RESULT, findings: [converted] }).fetchImpl,
    );
    await sessionOf(store).start();
    await fixesChecked(store);
    const before = protocolOf(store);

    const close = openStage.registerStage(WELCOME_STAGE_ID, () => {});
    expect(await sessionOf(store).decide('convert', 'fix')).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(protocolOf(store)).toBe(before);

    close();
    expect(await sessionOf(store).decide('convert', 'fix')).toEqual({
      ok: true,
    });
    expect(
      protocolOf(store).stages.find((stage) => stage.id === WELCOME_STAGE_ID)
        ?.type,
    ).toBe(names.type);
  });

  it('returns a fix that reorders stages to undecided when the order is put back', async () => {
    await openProtocol(store);
    const stageIds = () => protocolOf(store).stages.map((stage) => stage.id);
    const [first, second, ...rest] = protocolOf(store).stages;
    if (!first || !second) throw new Error('The fixture needs two stages');
    // Moves the first stage to just after the second.
    const moved = makeFinding(
      'order',
      [
        op('remove', `/stages/${first.id}`),
        op('insert', `/stages/${rest[0]?.id ?? '-'}`, first),
      ],
      { stageId: first.id, category: 'structure' },
    );
    vi.stubGlobal(
      'fetch',
      answering({ ...RESULT, findings: [moved] }).fetchImpl,
    );
    await sessionOf(store).start();
    await fixesChecked(store);
    const original = stageIds();

    expect(await sessionOf(store).decide('order', 'fix')).toEqual({
      ok: true,
    });
    expect(stageIds().slice(0, 2)).toEqual([second.id, first.id]);
    expect(findingOf(store, 'order')).toMatchObject({
      status: 'fixed',
      canUndo: true,
    });

    // The stage's own content is as the fix left it; only the order is not.
    store.dispatch(timelineActions.undo());
    expect(stageIds()).toEqual(original);
    expect(findingOf(store, 'order')).toMatchObject({
      status: 'undecided',
      canUndo: false,
    });

    store.dispatch(timelineActions.redo());
    expect(findingOf(store, 'order').status).toBe('fixed');
  });

  it('refuses Fix for me in a tab that does not own the saved copy', async () => {
    await reviewed(store);
    store.dispatch(setProtocolLockState('open-elsewhere'));
    const before = protocolOf(store);
    expect(await sessionOf(store).decide('prompt', 'fix')).toEqual({
      ok: false,
      reason: 'not_owned',
    });
    expect(protocolOf(store)).toBe(before);
  });

  it('never lets an invalid fix reach the store', async () => {
    await reviewed(store);
    const before = protocolOf(store);
    expect(await sessionOf(store).decide('broken', 'fix')).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(protocolOf(store)).toBe(before);
  });

  it('Undo on the finding applies the inverse as a new step and returns it to undecided', async () => {
    const id = await reviewed(store);
    const original = protocolOf(store);
    await sessionOf(store).decide('title', 'fix');
    const pastAfterFix = store.getState().activeProtocol.past.length;
    expect(await sessionOf(store).undoFix('title')).toEqual({ ok: true });
    expect(store.getState().activeProtocol.past).toHaveLength(pastAfterFix + 1);
    expect(protocolOf(store).stages).toEqual(original.stages);
    expect(findingOf(store, 'title')).toMatchObject({
      status: 'undecided',
      availability: 'available',
      canFix: true,
      canUndo: false,
    });
    // The record of the applied fix is kept, so the fix is recognised if the
    // app's own Undo puts it back.
    const stored = await readReviewRecord(id);
    expect(stored.review?.findings[1]).toMatchObject({ decision: 'fix' });
    expect(stored.review?.findings[1]?.inverse).not.toBeNull();
  });

  it('shows a fix the researcher adjusted as fixed again when the app’s Undo takes back its Undo', async () => {
    await reviewed(store);
    const path = findingOf(store, 'prompt').textEdits[0]?.path;
    if (path === undefined) throw new Error('The fix rewrites no text');
    expect(
      await sessionOf(store).decide('prompt', 'fix', {
        [path]: 'Name your friends',
      }),
    ).toEqual({ ok: true });
    expect(promptText(store)).toEqual({
      en: 'Name your friends',
      fr: 'Nommez',
    });

    expect(await sessionOf(store).undoFix('prompt')).toEqual({ ok: true });
    expect(promptText(store)).toEqual({ en: 'Name people', fr: 'Nommez' });
    expect(findingOf(store, 'prompt').status).toBe('undecided');

    // The app's Undo takes the finding's Undo back: the adjusted text is in
    // the protocol again, which the review's own suggestion does not match.
    store.dispatch(timelineActions.undo());
    expect(promptText(store)).toEqual({
      en: 'Name your friends',
      fr: 'Nommez',
    });
    await vi.waitFor(() =>
      expect(findingOf(store, 'prompt')).toMatchObject({
        status: 'fixed',
        canUndo: true,
      }),
    );

    // And the finding's Undo works on it again.
    expect(await sessionOf(store).undoFix('prompt')).toEqual({ ok: true });
    expect(promptText(store)).toEqual({ en: 'Name people', fr: 'Nommez' });
    expect(findingOf(store, 'prompt').status).toBe('undecided');
  });

  it('rewords text Network Canvas supplies, which the protocol holds only once it differs, and Undo takes it back out', async () => {
    await openProtocol(store);
    vi.stubGlobal(
      'fetch',
      answering({
        ...RESULT,
        findings: [
          makeFinding(
            'finish',
            [
              op(
                'set',
                `/stages/${FINISH_STAGE_ID}/finishLabel/en`,
                'Send my answers',
              ),
            ],
            { stageId: FINISH_STAGE_ID },
          ),
        ],
      }).fetchImpl,
    );
    await sessionOf(store).start();
    await fixesChecked(store);
    const original = protocolOf(store);
    expect(original.stages[2]).not.toHaveProperty('finishLabel');
    expect(findingOf(store, 'finish')).toMatchObject({
      status: 'undecided',
      availability: 'available',
      textEdits: [{ now: 'Finish', after: 'Send my answers', locale: 'en' }],
    });

    expect(await sessionOf(store).decide('finish', 'fix')).toEqual({
      ok: true,
    });
    expect(protocolOf(store).stages[2]).toMatchObject({
      finishLabel: { en: 'Send my answers' },
    });
    expect(findingOf(store, 'finish')).toMatchObject({
      status: 'fixed',
      canUndo: true,
    });

    expect(await sessionOf(store).undoFix('finish')).toEqual({ ok: true });
    expect(protocolOf(store)).toEqual(original);
    expect(findingOf(store, 'finish')).toMatchObject({
      status: 'undecided',
      availability: 'available',
    });
  });

  it('keeps a fix made, and withdraws its Undo, once the researcher rewrites what the fix wrote', async () => {
    await reviewed(store);
    await sessionOf(store).decide('title', 'fix');
    store.dispatch(
      actionCreators.updateProtocol({
        stages: protocolOf(store).stages.map((stage, index) =>
          index === 0 ? { ...stage, label: 'Mine now' } : stage,
        ),
      }),
    );
    expect(findingOf(store, 'title')).toMatchObject({
      status: 'fixed',
      canFix: false,
      canUndo: false,
    });
    expect(await sessionOf(store).undoFix('title')).toEqual({
      ok: false,
      reason: 'not_fixed',
    });
  });

  it('keeps Fix it myself and Dismiss, and restores only a dismissal to undecided', async () => {
    const id = await reviewed(store);
    await sessionOf(store).decide('prompt', 'mine');
    await sessionOf(store).decide('title', 'dismissed');
    expect(findingOf(store, 'prompt')).toMatchObject({
      status: 'mine',
      canFix: true,
      canRestore: false,
    });
    expect(findingOf(store, 'title')).toMatchObject({
      status: 'dismissed',
      canFix: false,
      canRestore: true,
    });
    expect(stateOf(store).counts).toMatchObject({
      undecided: 2,
      mine: 1,
      dismissed: 1,
    });
    await sessionOf(store).decide('title', 'undecided');
    expect(findingOf(store, 'title').status).toBe('undecided');
    // Kept beside the protocol, so a reopened protocol finds them again.
    const reopened = makeReviewStore();
    reopened.dispatch(setActiveProtocolId(id));
    reopened.dispatch(setActiveProtocol(makeProtocol()));
    await vi.waitFor(() => {
      expect(stateOf(reopened).recordRead).toBe(true);
    });
    expect(stateOf(reopened).findings.map((f) => f.status)).toEqual([
      'mine',
      'undecided',
      'undecided',
      'undecided',
    ]);
  });

  it('shows a problem as fixed once another fix has already made its change, and undecided again once that is undone', async () => {
    await openProtocol(store);
    vi.stubGlobal(
      'fetch',
      answering({
        ...RESULT,
        findings: [
          makeFinding(
            'dropWelcome',
            [op('remove', `/stages/${WELCOME_STAGE_ID}`)],
            {
              stageId: WELCOME_STAGE_ID,
              category: 'structure',
            },
          ),
          makeFinding(
            'alsoDropWelcome',
            [op('remove', `/stages/${WELCOME_STAGE_ID}`)],
            {
              category: 'structure',
            },
          ),
        ],
      }).fetchImpl,
    );
    await sessionOf(store).start();
    await fixesChecked(store);

    expect(await sessionOf(store).decide('dropWelcome', 'fix')).toEqual({
      ok: true,
    });
    expect(findingOf(store, 'alsoDropWelcome')).toMatchObject({
      status: 'fixed',
      decision: 'undecided',
      canFix: false,
      canUndo: false,
    });
    expect(stateOf(store).counts.fixed).toBe(2);
    expect(await sessionOf(store).undoFix('alsoDropWelcome')).toEqual({
      ok: false,
      reason: 'not_fixed',
    });

    store.dispatch(timelineActions.undo());
    await fixesChecked(store);
    expect(findingOf(store, 'alsoDropWelcome')).toMatchObject({
      status: 'undecided',
      availability: 'available',
    });
  });

  it('numbers the stages a problem names as the protocol stands now', async () => {
    await openProtocol(store);
    vi.stubGlobal(
      'fetch',
      answering({
        ...RESULT,
        findings: [
          makeFinding(
            'dropWelcome',
            [op('remove', `/stages/${WELCOME_STAGE_ID}`)],
            {
              stageId: WELCOME_STAGE_ID,
              category: 'structure',
            },
          ),
          makeFinding(
            'finishCopy',
            [op('set', `/stages/${FINISH_STAGE_ID}/content/en`, 'All done.')],
            {
              stageId: FINISH_STAGE_ID,
              title: 'Stage 3 · Finish is abrupt.',
              explanation:
                'Stage 1 · Welcome promises more than Stage 3 · Finish.',
              fix: {
                summary: 'Reword Stage 3 · Finish.',
                changes: ['Stage 3 · Finish: say the interview is over.'],
                operations: [
                  op(
                    'set',
                    `/stages/${FINISH_STAGE_ID}/content/en`,
                    'All done.',
                  ),
                ],
              },
            },
          ),
        ],
      }).fetchImpl,
    );
    await sessionOf(store).start();
    await fixesChecked(store);
    expect(findingOf(store, 'finishCopy')).toMatchObject({
      title: 'Stage 3 · Finish is abrupt.',
      location: { kind: 'stage', position: 3 },
    });

    await sessionOf(store).decide('dropWelcome', 'fix');
    expect(findingOf(store, 'finishCopy')).toMatchObject({
      title: 'Stage 2 · Finish is abrupt.',
      explanation: 'Stage Welcome promises more than Stage 2 · Finish.',
      fixSummary: 'Reword Stage 2 · Finish.',
      fixChanges: ['Stage 2 · Finish: say the interview is over.'],
      location: { kind: 'stage', position: 2 },
    });
  });

  it('refuses to re-decide a fix that holds; Undo is the way back', async () => {
    await reviewed(store);
    await sessionOf(store).decide('title', 'fix');
    expect(await sessionOf(store).decide('title', 'dismissed')).toEqual({
      ok: false,
      reason: 'fixed',
    });
  });
});

describe('stage numbers in the review’s text', () => {
  const NUMBERED = makeFinding(
    'numbered',
    [
      op(
        'set',
        `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/en`,
        'Name everyone you know',
      ),
    ],
    {
      stageId: NAMES_STAGE_ID,
      title: 'Stage 2 · Names asks too little',
      explanation: 'Stage 2 · Names comes after Stage 1 · Welcome.',
      fix: {
        summary: 'Reword Stage 2 · Names.',
        changes: ['Stage 2 · Names: reword the first prompt'],
        operations: [
          op(
            'set',
            `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/en`,
            'Name everyone',
          ),
        ],
      },
    },
  );
  const REMOVES_WELCOME = makeFinding(
    'remove-welcome',
    [op('remove', `/stages/${WELCOME_STAGE_ID}`)],
    { stageId: WELCOME_STAGE_ID, category: 'structure' },
  );

  const texts = () => {
    const finding = findingOf(store, 'numbered');
    return {
      title: finding.title,
      explanation: finding.explanation,
      summary: finding.fixSummary,
      changes: finding.fixChanges,
      position:
        finding.location.kind === 'stage' ? finding.location.position : null,
    };
  };

  const reviewedWith = async (findings: Finding[]) => {
    await openProtocol(store);
    vi.stubGlobal('fetch', answering({ ...RESULT, findings }).fetchImpl);
    await sessionOf(store).start();
    await fixesChecked(store);
  };

  it('follow a stage the researcher deleted', async () => {
    await reviewedWith([NUMBERED]);
    store.dispatch(stagesTest.deleteStage(WELCOME_STAGE_ID));

    expect(texts()).toEqual({
      title: 'Stage 1 · Names asks too little',
      explanation: 'Stage 1 · Names comes after Stage Welcome.',
      summary: 'Reword Stage 1 · Names.',
      changes: ['Stage 1 · Names: reword the first prompt'],
      position: 1,
    });
  });

  it('follow stages the researcher reordered', async () => {
    await reviewedWith([NUMBERED]);
    store.dispatch(stagesTest.moveStage(1, 0));

    expect(texts()).toMatchObject({
      title: 'Stage 1 · Names asks too little',
      explanation: 'Stage 1 · Names comes after Stage 2 · Welcome.',
      position: 1,
    });
  });

  it('follow a stage another fix removed, and its Undo', async () => {
    await reviewedWith([NUMBERED, REMOVES_WELCOME]);
    expect(await sessionOf(store).decide('remove-welcome', 'fix')).toEqual({
      ok: true,
    });

    expect(texts()).toMatchObject({
      title: 'Stage 1 · Names asks too little',
      changes: ['Stage 1 · Names: reword the first prompt'],
      position: 1,
    });

    store.dispatch(timelineActions.undo());
    expect(texts()).toMatchObject({
      title: 'Stage 2 · Names asks too little',
      changes: ['Stage 2 · Names: reword the first prompt'],
      position: 2,
    });
  });
});

describe('sharing', () => {
  it('is not chosen until the researcher chooses, and nothing is shared meanwhile', async () => {
    await openProtocol(store);
    expect(stateOf(store).shareReviews).toBeNull();
    const answer = answering();
    vi.stubGlobal('fetch', answer.fetchImpl);
    await sessionOf(store).start();
    expect(answer.requestBody()).toMatchObject({ share: false });
    expect(stateOf(store).shareReviews).toBeNull();
  });

  it.each([true, false])(
    'keeps a choice of %s between reviews, and sends it with the request',
    async (choice) => {
      await openProtocol(store);
      await sessionOf(store).setShareReviews(choice);
      const answer = answering();
      vi.stubGlobal('fetch', answer.fetchImpl);
      await sessionOf(store).start();
      expect(answer.requestBody()).toMatchObject({ share: choice });
      expect(stateOf(store).shareReviews).toBe(choice);
    },
  );
});

describe('dismissing a review', () => {
  it('removes the review from the record, keeping the sharing choice and what its fixes changed', async () => {
    const id = await reviewed(store);
    await sessionOf(store).setShareReviews(true);
    await sessionOf(store).decide('title', 'fix');
    const fixed = store.getState().activeProtocol.present;

    expect(await sessionOf(store).dismiss()).toBe(true);

    expect(stateOf(store)).toMatchObject({ shareReviews: true, summary: null });
    expect(await readReviewRecord(id)).toEqual({
      protocolId: id,
      shareReviews: true,
      review: null,
    });
    expect(stateOf(store).findings).toEqual([]);
    expect(store.getState().activeProtocol.present).toBe(fixed);
  });

  it('does nothing with no review, or in a tab that does not hold the protocol', async () => {
    await openProtocol(store);
    expect(await sessionOf(store).dismiss()).toBe(false);

    const id = await reviewed(store);
    const reviewId = stateOf(store).summary?.reviewId;
    store.dispatch(setProtocolLockState('open-elsewhere'));
    expect(await sessionOf(store).dismiss()).toBe(false);
    expect(stateOf(store).summary?.reviewId).toBe(reviewId);
    expect((await readReviewRecord(id)).review?.reviewId).toBe(reviewId);
  });
});

describe('a review that is stopped, replaced or outlived', () => {
  it('counts a review cancelled while running against the displayed quota', async () => {
    const quota = {
      limit: 5,
      remaining: 3,
      resetsAt: '2099-01-01T00:00:00.000Z',
    };
    localStorage.setItem(PROTOCOL_REVIEW_QUOTA_KEY, JSON.stringify(quota));
    await openProtocol(store);
    expect(stateOf(store).quota?.remaining).toBe(3);
    const answer = gatedAnswer();
    vi.stubGlobal('fetch', answer.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(answer.fetchImpl).toHaveBeenCalled());
    sessionOf(store).cancel();
    expect(await run).toEqual({ status: 'cancelled' });

    expect(stateOf(store).quota?.remaining).toBe(2);
    expect(
      JSON.parse(localStorage.getItem(PROTOCOL_REVIEW_QUOTA_KEY) ?? 'null'),
    ).toMatchObject({ remaining: 2 });
    // Nothing running, nothing to count.
    sessionOf(store).cancel();
    expect(stateOf(store).quota?.remaining).toBe(2);
  });

  it('counts a review cancelled after the saved quota ran out into a new window', async () => {
    localStorage.setItem(
      PROTOCOL_REVIEW_QUOTA_KEY,
      JSON.stringify({
        limit: 5,
        remaining: 0,
        resetsAt: '2000-01-01T00:00:00.000Z',
      }),
    );
    await openProtocol(store);
    const answer = gatedAnswer();
    vi.stubGlobal('fetch', answer.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(answer.fetchImpl).toHaveBeenCalled());
    sessionOf(store).cancel();
    expect(await run).toEqual({ status: 'cancelled' });

    expect(stateOf(store).quota?.remaining).toBe(4);
    const saved = JSON.parse(
      localStorage.getItem(PROTOCOL_REVIEW_QUOTA_KEY) ?? 'null',
    );
    expect(saved).toMatchObject({ remaining: 4 });
    expect(Date.parse(saved.resetsAt)).toBeGreaterThan(Date.now());
  });

  it('counts a review cancelled before any quota was saved', async () => {
    localStorage.removeItem(PROTOCOL_REVIEW_QUOTA_KEY);
    await openProtocol(store);
    const answer = gatedAnswer();
    vi.stubGlobal('fetch', answer.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(answer.fetchImpl).toHaveBeenCalled());
    sessionOf(store).cancel();
    expect(await run).toEqual({ status: 'cancelled' });

    expect(stateOf(store).quota).toMatchObject({
      limit: 5,
      remaining: 4,
    });
    const saved = JSON.parse(
      localStorage.getItem(PROTOCOL_REVIEW_QUOTA_KEY) ?? 'null',
    );
    expect(saved).toMatchObject({ limit: 5, remaining: 4 });
    expect(Date.parse(saved.resetsAt)).toBeGreaterThan(Date.now());
  });

  it('saves nothing when every review was cleared while it ran', async () => {
    const id = await openProtocol(store);
    const answer = gatedAnswer();
    vi.stubGlobal('fetch', answer.fetchImpl);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(answer.fetchImpl).toHaveBeenCalled());

    await clearReviewRecords();
    answer.finish();

    expect(await run).toEqual({ status: 'cancelled' });
    expect((await readReviewRecord(id)).review).toBeNull();
    expect(stateOf(store).run).toEqual({ status: 'idle' });
  });

  it('does not apply Fix for me to a review dismissed while the edit was checked', async () => {
    const id = await reviewed(store);
    const before = store.getState().activeProtocol.present;

    const deciding = sessionOf(store).decide('title', 'fix');
    const dismissing = sessionOf(store).dismiss();

    expect(await deciding).toEqual({ ok: false, reason: 'no_review' });
    await dismissing;
    expect(store.getState().activeProtocol.present).toBe(before);
    expect((await readReviewRecord(id)).review).toBeNull();
    expect(stateOf(store).summary).toBeNull();
  });
});

describe('analytics', () => {
  it('sends only fixed codes, numbers and booleans', async () => {
    await reviewed(store);
    await sessionOf(store).decide('prompt', 'fix');
    await sessionOf(store).undoFix('prompt');
    await sessionOf(store).decide('title', 'mine');
    await sessionOf(store).decide('broken', 'dismissed');

    const calls = vi.mocked(posthog.capture).mock.calls;
    expect(calls.map(([event]) => event)).toEqual([
      'protocol_review_started',
      'protocol_review_completed',
      'protocol_review_decision',
      'protocol_review_decision',
      'protocol_review_decision',
      'protocol_review_decision',
    ]);
    expect(calls[0]?.[1]).toEqual({ share: false, provider: 'anthropic' });
    expect(calls[1]?.[1]).toEqual({
      finding_count: 4,
      serious_count: 1,
      worth_fixing_count: 2,
      suggestion_count: 1,
      duration_ms: expect.any(Number),
      provider: 'anthropic',
    });

    const allowed = new Set<string>([
      ...FINDING_SEVERITIES,
      ...FINDING_CATEGORIES,
      ...FINDING_DECISIONS,
      ...REVIEW_ERROR_CODES,
      ...REVIEW_PROVIDERS,
    ]);
    for (const [, properties] of calls) {
      for (const value of Object.values(properties ?? {})) {
        if (typeof value === 'string') expect(allowed).toContain(value);
        else expect(['number', 'boolean']).toContain(typeof value);
      }
    }
  });
});

describe('providers', () => {
  const NOW = Date.parse('2026-11-12T12:00:00.000Z');
  const LATER = '2026-11-13T00:00:00.000Z';
  const MUCH_LATER = '2026-12-01T00:00:00.000Z';

  // LATER and MUCH_LATER are fixed dates, so the clock must stay before them.
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });
  /**
   * A stand-in for the service: `status` answers which providers have budget
   * left, and `review` every review. Records what each review asked for.
   */
  const service = ({
    status,
    review,
  }: {
    status?: ProviderAvailability[] | 'down';
    review?: () => Response;
  }) => {
    const reviews: { provider?: string }[] = [];
    let statusRequests = 0;
    const fetchImpl = vi.fn<typeof fetch>(async (url, init) => {
      const href =
        typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
      if (href.endsWith('/providers')) {
        statusRequests += 1;
        if (status === undefined || status === 'down') {
          throw new TypeError('Failed to fetch');
        }
        return new Response(JSON.stringify({ providers: status }));
      }
      reviews.push(
        typeof init?.body === 'string'
          ? (JSON.parse(init.body) as { provider?: string })
          : {},
      );
      if (review) return review();
      return answering({
        ...RESULT,
        reviewId: crypto.randomUUID(),
      }).fetchImpl(url, init);
    });
    vi.stubGlobal('fetch', fetchImpl);
    return { reviews, statusRequests: () => statusRequests };
  };

  const spent = (
    provider: 'anthropic' | 'openai',
    retryAt: string | null,
  ): ProviderAvailability => ({
    provider,
    available: false,
    reason: 'daily_limit',
    retryAt,
  });
  const open_ = (provider: 'anthropic' | 'openai'): ProviderAvailability => ({
    provider,
    available: true,
    reason: null,
    retryAt: null,
  });

  // What the service said is known for as long as the page is open.
  afterEach(async () => {
    service({ status: [open_('anthropic'), open_('openai')] });
    await openProtocol(store);
    await sessionOf(store).refreshProviders();
  });

  it('names the chosen provider in the request, records it with the review, and remembers the choice', async () => {
    const { reviews } = service({});
    const id = await openProtocol(store);
    sessionOf(store).chooseWriter('openai');
    expect(localStorage.getItem(PROTOCOL_REVIEW_PROVIDER_KEY)).toBe('openai');
    expect(await sessionOf(store).start()).toMatchObject({
      status: 'completed',
    });
    expect(reviews).toEqual([expect.objectContaining({ provider: 'openai' })]);
    expect((await readReviewRecord(id)).review?.provider).toBe('openai');
    expect(posthog.capture).toHaveBeenCalledWith('protocol_review_started', {
      share: false,
      provider: 'openai',
    });

    // A new session in this browser starts from the same choice.
    const next = makeReviewStore();
    await openProtocol(next);
    expect(stateOf(next).writer).toBe('openai');
    stopReview(next);
  });

  it.each(['daily_limit', 'monthly_limit'] as const)(
    'after a %s refusal asks the service about the others, and sends the next review to one with budget',
    async (code) => {
      let refuse = true;
      const { reviews, statusRequests } = service({
        status: [spent('anthropic', MUCH_LATER), open_('openai')],
        review: () => {
          if (!refuse) {
            return new Response(
              `data: ${JSON.stringify({ type: 'result', result: RESULT })}\n\n`,
              { headers: { 'Content-Type': 'text/event-stream' } },
            );
          }
          refuse = false;
          return new Response(
            JSON.stringify({ error: code, retryAt: MUCH_LATER }),
            { status: 503 },
          );
        },
      });
      await openProtocol(store);
      expect(await sessionOf(store).start()).toEqual({
        status: 'failed',
        code,
        retryAt: MUCH_LATER,
        provider: 'anthropic',
      });
      expect(stateOf(store).run).toEqual({
        status: 'failed',
        code,
        retryAt: MUCH_LATER,
        provider: 'anthropic',
      });
      await vi.waitFor(() => expect(statusRequests()).toBe(1));

      expect(await sessionOf(store).start()).toMatchObject({
        status: 'completed',
      });
      expect(reviews.map((review) => review.provider)).toEqual([
        'anthropic',
        'openai',
      ]);
      expect(
        (await readReviewRecord(getActiveProtocolId(store.getState()) ?? ''))
          .review?.provider,
      ).toBe('openai');
      // The choice itself stands, for when its budget starts again.
      expect(stateOf(store).writer).toBe('anthropic');
      expect(localStorage.getItem(PROTOCOL_REVIEW_PROVIDER_KEY)).toBeNull();
    },
  );

  it('starts nothing while every provider’s budget is spent, and starts again when one does', async () => {
    const { reviews } = service({
      status: [spent('anthropic', MUCH_LATER), spent('openai', LATER)],
    });
    await openProtocol(store);
    await sessionOf(store).refreshProviders();

    expect(await sessionOf(store).start()).toEqual({
      status: 'refused',
      reason: 'budget_spent',
    });
    expect(reviews).toEqual([]);

    vi.setSystemTime(Date.parse(LATER));
    expect(await sessionOf(store).start()).toMatchObject({
      status: 'completed',
    });
    expect(reviews.map((review) => review.provider)).toEqual(['openai']);
  });

  it('replaces what it knew with each answer, and keeps it when no answer comes', async () => {
    const first = service({
      status: [open_('anthropic'), spent('openai', LATER)],
    });
    await openProtocol(store);
    await sessionOf(store).refreshProviders();
    expect(first.statusRequests()).toBe(1);
    expect(stateOf(store).spent).toEqual({
      openai: { retryAt: LATER },
    });

    service({ status: 'down' });
    await sessionOf(store).refreshProviders();
    expect(stateOf(store).spent).toEqual({
      openai: { retryAt: LATER },
    });

    service({ status: [spent('anthropic', null), open_('openai')] });
    await sessionOf(store).refreshProviders();
    expect(stateOf(store).spent).toEqual({
      anthropic: { retryAt: null },
    });
  });

  it('keeps the choice and what the service said when another protocol opens', async () => {
    service({ status: [open_('anthropic'), spent('openai', LATER)] });
    await openProtocol(store);
    sessionOf(store).chooseWriter('openai');
    await sessionOf(store).refreshProviders();
    await openProtocol(store);
    expect(stateOf(store).writer).toBe('openai');
    expect(stateOf(store).spent).toEqual({
      openai: { retryAt: LATER },
    });
  });

  it('asks the service once while an answer is awaited', async () => {
    let release: (response: Response) => void = () => undefined;
    const fetchImpl = vi.fn<typeof fetch>(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    await openProtocol(store);
    vi.stubGlobal('fetch', fetchImpl);
    const both = Promise.all([
      sessionOf(store).refreshProviders(),
      sessionOf(store).refreshProviders(),
    ]);
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalled());
    release(
      new Response(
        JSON.stringify({
          providers: [spent('anthropic', LATER), open_('openai')],
        }),
      ),
    );
    await both;
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(stateOf(store).spent).toEqual({
      anthropic: { retryAt: LATER },
    });
  });
});
