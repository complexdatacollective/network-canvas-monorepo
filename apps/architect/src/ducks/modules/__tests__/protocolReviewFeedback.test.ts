// fake-indexeddb must be installed before Dexie opens a database.
import 'fake-indexeddb/auto';
import { configureStore } from '@reduxjs/toolkit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type Finding,
  type ReviewResult,
} from '@codaco/protocol-builder-core/review/contract';
import { FEEDBACK_COMMENT_MAX_LENGTH } from '@codaco/protocol-builder-core/review/reviewFeedback';
import { REVIEW_PATH } from '@codaco/protocol-review-worker/contract';
import { posthog, sendFeedbackEvent } from '~/analytics';
import { timelineActions } from '~/ducks/middleware/timeline';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId } from '~/ducks/modules/app';
import {
  cancelReview,
  checkFixAvailability,
  commentOnReview,
  decideFinding,
  dismissReview,
  getProtocolReviewComment,
  getProtocolReviewFindings,
  rateFinding,
  sendFeedback,
  setShareReviews,
  startReview,
  undoFix,
} from '~/ducks/modules/protocolReview';
import { rootReducer } from '~/ducks/modules/root';
import {
  makeFinding,
  makeProtocol,
  NAMES_PROMPT_ID,
  NAMES_STAGE_ID,
  op,
  WELCOME_STAGE_ID,
} from '~/protocolReview/__tests__/fixtures';
import {
  COMMENT,
  PROBLEM_SURVEY_ID,
  RATING,
  REASON,
  REVIEW_SURVEY_ID,
  surveyEvents,
} from '~/protocolReview/__tests__/surveyEvents';
import { keepProtocolReviewOnActiveProtocol } from '~/protocolReview/reviewListener';
import {
  readReviewRecord,
  writeReviewRecord,
} from '~/protocolReview/reviewStore';

vi.mock('~/analytics', () => ({
  posthog: { capture: vi.fn() },
  sendFeedbackEvent: vi.fn(async () => {}),
}));

const makeStore = () => {
  const created = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });
  keepProtocolReviewOnActiveProtocol(created);
  return created;
};

type Store = ReturnType<typeof makeStore>;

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
    [
      op(
        'set',
        `/stages/${WELCOME_STAGE_ID}/content/en`,
        'Welcome to our study',
      ),
    ],
    { stageId: WELCOME_STAGE_ID, severity: 'suggestion', category: 'burden' },
  ),
  makeFinding('advice', [], { category: 'research_fit' }),
];

const RESULT: ReviewResult = {
  reviewId: '0b8f4c1e-9d0a-4a3e-8f8f-1f2e3d4c5b6a',
  findings: FINDINGS,
  quota: { limit: 5, remaining: 4, resetsAt: '2099-01-01T00:00:00.000Z' },
};

/** The review service: answers every review with `RESULT`. */
const fetchImpl = vi.fn<typeof fetch>(async (input) => {
  const { pathname } = new URL(
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : input.url,
  );
  if (pathname !== REVIEW_PATH) throw new Error(`Unexpected ${pathname}`);
  return new Response(
    `data: ${JSON.stringify({ type: 'result', result: RESULT })}\n\n`,
    { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
  );
});

const problemEvents = () => surveyEvents(PROBLEM_SURVEY_ID);
const commentEvents = () => surveyEvents(REVIEW_SURVEY_ID);

/** The last event sent about each problem, by finding id. */
const latestByFinding = () =>
  Object.fromEntries(
    problemEvents().map((event) => [String(event.finding_id), event]),
  );

/**
 * The random id an unshared review's responses go under, which must not be
 * the review's own id.
 */
const feedbackId = () => {
  const id = store.getState().protocolReview.record?.review?.feedbackId;
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  expect(id).not.toBe(RESULT.reviewId);
  return id;
};

const outcomes = () =>
  Object.fromEntries(
    Object.entries(latestByFinding()).map(([id, event]) => [id, event.outcome]),
  );

let protocolCounter = 0;
let store: Store;

/** Opens a protocol and completes a review of it, shared or not. */
const reviewed = async (share: boolean) => {
  protocolCounter += 1;
  const id = `feedback-protocol-${protocolCounter}`;
  store.dispatch(setActiveProtocolId(id));
  store.dispatch(setActiveProtocol(makeProtocol()));
  await vi.waitFor(() => {
    expect(store.getState().protocolReview.record?.protocolId).toBe(id);
  });
  await store.dispatch(setShareReviews(share));
  expect(await store.dispatch(startReview())).toMatchObject({
    status: 'completed',
  });
  await store.dispatch(checkFixAvailability());
  vi.mocked(posthog.capture).mockClear();
  vi.mocked(sendFeedbackEvent).mockClear();
  return id;
};

beforeEach(() => {
  vi.stubGlobal('fetch', fetchImpl);
  store = makeStore();
  localStorage.clear();
});

afterEach(() => {
  store.dispatch(cancelReview());
  // Closing the protocol sends any feedback still waiting, to the mock.
  store.dispatch(setActiveProtocolId(null));
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('feedback on a review that was not shared', () => {
  it('sends a rated problem without the review id, and nothing for one only decided', async () => {
    await reviewed(false);
    expect(
      (
        await readReviewRecord(
          store.getState().protocolReview.record?.protocolId ?? '',
        )
      ).review?.shared,
    ).toBe(false);

    await store.dispatch(decideFinding('title', 'fix'));
    await store.dispatch(decideFinding('advice', 'dismissed'));
    await store.dispatch(sendFeedback());
    expect(problemEvents()).toEqual([]);

    expect(
      await store.dispatch(rateFinding('title', 'not_useful', 'wrong')),
    ).toEqual({ ok: true });
    await store.dispatch(sendFeedback());
    expect(problemEvents()).toEqual([
      {
        $survey_id: PROBLEM_SURVEY_ID,
        $survey_submission_id: `${feedbackId()}:title`,
        $survey_completed: true,
        [RATING]: 'Not useful',
        [REASON]: 'It is wrong about my protocol',
        finding_id: 'title',
        shared: false,
        outcome: 'fixed',
        severity: 'suggestion',
        category: 'burden',
        provider: 'anthropic',
      },
    ]);

    // A rated problem's outcome is sent again when it changes, and a rating
    // taken back leaves the response incomplete.
    await store.dispatch(undoFix('title'));
    await store.dispatch(sendFeedback());
    expect(latestByFinding().title).toMatchObject({ outcome: 'undecided' });
    await store.dispatch(rateFinding('title', null));
    await store.dispatch(sendFeedback());
    expect(problemEvents()).toHaveLength(3);
    expect(latestByFinding().title).toMatchObject({ $survey_completed: false });
    expect(latestByFinding().title).toHaveProperty(RATING, '');

    await store.dispatch(dismissReview());
    expect(problemEvents()).toHaveLength(3);
    expect(commentEvents()).toEqual([]);
  });

  it('sends written feedback, without the review id', async () => {
    await reviewed(false);
    expect(await store.dispatch(commentOnReview('Too many suggestions.'))).toBe(
      'sent',
    );
    expect(commentEvents()).toEqual([
      {
        $survey_id: REVIEW_SURVEY_ID,
        $survey_submission_id: feedbackId(),
        $survey_completed: true,
        [COMMENT]: 'Too many suggestions.',
        shared: false,
        provider: 'anthropic',
      },
    ]);
    expect(problemEvents()).toEqual([]);
  });
});

describe('feedback on a shared review', () => {
  it('sends nothing while nothing has been done with the review', async () => {
    await reviewed(true);
    await store.dispatch(sendFeedback());
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it('says what was done with each problem, and again only for a problem that changes', async () => {
    const id = await reviewed(true);
    await store.dispatch(decideFinding('title', 'fix'));
    await store.dispatch(decideFinding('advice', 'dismissed'));
    await store.dispatch(sendFeedback());

    expect(problemEvents()).toEqual([
      {
        $survey_id: PROBLEM_SURVEY_ID,
        $survey_submission_id: `${RESULT.reviewId}:title`,
        $survey_completed: false,
        // Not rated yet: both questions are sent unanswered.
        [RATING]: '',
        [REASON]: '',
        review_id: RESULT.reviewId,
        finding_id: 'title',
        shared: true,
        outcome: 'fixed',
        severity: 'suggestion',
        category: 'burden',
        provider: 'anthropic',
      },
      expect.objectContaining({
        $survey_submission_id: `${RESULT.reviewId}:advice`,
        outcome: 'dismissed',
      }),
    ]);
    // What was sent is remembered beside the review; a problem nothing has
    // happened to was never due, so it is not there.
    expect((await readReviewRecord(id)).review?.feedbackSent).toEqual({
      findings: {
        title: { outcome: 'fixed', rating: null, reason: null },
        advice: { outcome: 'dismissed', rating: null, reason: null },
      },
      comment: '',
    });

    await store.dispatch(sendFeedback());
    expect(problemEvents()).toHaveLength(2);

    await store.dispatch(decideFinding('advice', 'undecided'));
    await store.dispatch(decideFinding('prompt', 'mine'));
    await store.dispatch(sendFeedback());
    expect(problemEvents()).toHaveLength(4);
    expect(outcomes()).toEqual({
      prompt: 'mine',
      title: 'fixed',
      advice: 'undecided',
    });
  });

  it('goes by itself a little after the last choice', async () => {
    await reviewed(true);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await store.dispatch(decideFinding('title', 'fix'));
    await vi.advanceTimersByTimeAsync(2000);
    await store.dispatch(decideFinding('advice', 'dismissed'));
    await vi.advanceTimersByTimeAsync(2000);
    expect(problemEvents()).toEqual([]);

    await vi.advanceTimersByTimeAsync(1000);
    vi.useRealTimers();
    await vi.waitFor(() => expect(problemEvents()).toHaveLength(2));
    expect(outcomes()).toEqual({ title: 'fixed', advice: 'dismissed' });
  });

  it('tells a fix made as written from one the researcher edited first', async () => {
    await reviewed(true);
    const [edit] =
      getProtocolReviewFindings(store.getState()).find(
        (finding) => finding.id === 'title',
      )?.textEdits ?? [];
    if (!edit) throw new Error('The title fix rewrites no text');
    expect(
      await store.dispatch(
        decideFinding('title', 'fix', { [edit.path]: 'Welcome, everyone' }),
      ),
    ).toEqual({ ok: true });
    // Opening a value to edit and leaving it as suggested is not an edit.
    const [unchanged] =
      getProtocolReviewFindings(store.getState()).find(
        (finding) => finding.id === 'prompt',
      )?.textEdits ?? [];
    if (!unchanged) throw new Error('The prompt fix rewrites no text');
    expect(
      await store.dispatch(
        decideFinding('prompt', 'fix', {
          [unchanged.path]: 'Name everyone you know',
        }),
      ),
    ).toEqual({ ok: true });
    await store.dispatch(sendFeedback());
    expect(outcomes()).toEqual({ prompt: 'fixed', title: 'fixed_edited' });
  });

  it('follows a fix that is undone, from the review or the toolbar', async () => {
    await reviewed(true);
    await store.dispatch(decideFinding('title', 'fix'));
    await store.dispatch(decideFinding('prompt', 'fix'));
    await store.dispatch(sendFeedback());
    expect(outcomes()).toEqual({ prompt: 'fixed', title: 'fixed' });

    expect(await store.dispatch(undoFix('prompt'))).toEqual({ ok: true });
    await store.dispatch(sendFeedback());
    expect(outcomes()).toEqual({ prompt: 'undecided', title: 'fixed' });

    // The app's own Undo takes the fix to the prompt back in (its undo was
    // the last change), then a second takes it out again with the title's.
    store.dispatch(timelineActions.undo());
    store.dispatch(timelineActions.undo());
    store.dispatch(timelineActions.undo());
    await store.dispatch(sendFeedback());
    expect(outcomes()).toEqual({ prompt: 'undecided', title: 'undecided' });
  });

  it('answers the survey with the rating, and a reason only for a problem that was not useful', async () => {
    await reviewed(true);
    await store.dispatch(rateFinding('prompt', 'useful', 'wrong'));
    await store.dispatch(rateFinding('title', 'not_useful', 'not_relevant'));
    await store.dispatch(rateFinding('advice', 'not_useful'));
    await store.dispatch(sendFeedback());

    const latest = latestByFinding();
    expect(latest.prompt).toMatchObject({
      $survey_completed: true,
      [RATING]: 'Useful',
    });
    expect(latest.prompt).toHaveProperty(REASON, '');
    expect(latest.title).toMatchObject({
      $survey_completed: true,
      [RATING]: 'Not useful',
      [REASON]: 'It does not matter for my study',
    });
    expect(latest.advice).toMatchObject({ [RATING]: 'Not useful' });
    expect(latest.advice).toHaveProperty(REASON, '');
    expect(
      getProtocolReviewFindings(store.getState()).map(
        ({ rating, ratingReason }) => [rating, ratingReason],
      ),
    ).toEqual([
      ['useful', null],
      ['not_useful', 'not_relevant'],
      ['not_useful', null],
    ]);

    // A rating taken back leaves the response incomplete and unanswered.
    await store.dispatch(rateFinding('title', null));
    await store.dispatch(sendFeedback());
    expect(problemEvents()).toHaveLength(4);
    expect(latestByFinding().title).toMatchObject({ $survey_completed: false });
    expect(latestByFinding().title).toHaveProperty(RATING, '');
    expect(latestByFinding().title).toHaveProperty(REASON, '');

    // A reason given with Not useful is cleared when the rating becomes Useful,
    // since PostHog would otherwise keep it beside the new rating.
    await store.dispatch(rateFinding('advice', 'not_useful', 'wrong'));
    await store.dispatch(sendFeedback());
    await store.dispatch(rateFinding('advice', 'useful'));
    await store.dispatch(sendFeedback());
    expect(latestByFinding().advice).toMatchObject({
      [RATING]: 'Useful',
      [REASON]: '',
    });
  });

  it('sends written feedback as soon as it is made, trimmed and within the limit', async () => {
    await reviewed(true);
    const long = 'x'.repeat(FEEDBACK_COMMENT_MAX_LENGTH + 50);
    expect(await store.dispatch(commentOnReview(`  ${long}  `))).toBe('sent');
    expect(commentEvents()).toEqual([
      {
        $survey_id: REVIEW_SURVEY_ID,
        $survey_submission_id: RESULT.reviewId,
        $survey_completed: true,
        [COMMENT]: 'x'.repeat(FEEDBACK_COMMENT_MAX_LENGTH),
        review_id: RESULT.reviewId,
        shared: true,
        provider: 'anthropic',
      },
    ]);
    expect(getProtocolReviewComment(store.getState())).toBe(
      'x'.repeat(FEEDBACK_COMMENT_MAX_LENGTH),
    );

    // Emptied, the comment sent before is taken back.
    await store.dispatch(commentOnReview('   '));
    expect(commentEvents()).toHaveLength(2);
    expect(commentEvents()[1]).toMatchObject({ $survey_completed: false });
    expect(commentEvents()[1]).toHaveProperty(COMMENT, '');
  });

  it('is sent as the review is dismissed, when some is still waiting', async () => {
    await reviewed(true);
    await store.dispatch(decideFinding('advice', 'dismissed'));
    expect(problemEvents()).toEqual([]);
    expect(await store.dispatch(dismissReview())).toBe(true);
    expect(outcomes()).toEqual({ advice: 'dismissed' });
  });
});

describe('sending feedback', () => {
  it('goes anonymously, never through the identified PostHog client', async () => {
    await reviewed(true);
    await store.dispatch(rateFinding('title', 'useful'));
    await store.dispatch(commentOnReview('Helpful.'));
    expect(problemEvents().length).toBeGreaterThan(0);
    expect(commentEvents()).toHaveLength(1);
    expect(
      vi
        .mocked(posthog.capture)
        .mock.calls.filter(([event]) => event === 'survey sent'),
    ).toEqual([]);
  });

  it('keeps a problem the relay refused due, and sends only it again', async () => {
    await reviewed(true);
    await store.dispatch(rateFinding('prompt', 'useful'));
    await store.dispatch(rateFinding('title', 'not_useful'));
    vi.mocked(sendFeedbackEvent).mockImplementation(
      async (_event, properties) => {
        if (properties.finding_id === 'title') throw new Error('offline');
      },
    );
    await store.dispatch(sendFeedback());
    const first = problemEvents().length;

    vi.mocked(sendFeedbackEvent).mockImplementation(async () => {});
    await store.dispatch(sendFeedback());
    const resent = problemEvents().slice(first);
    expect(resent).toHaveLength(1);
    expect(resent[0]).toMatchObject({
      finding_id: 'title',
      [RATING]: 'Not useful',
    });

    await store.dispatch(sendFeedback());
    expect(problemEvents()).toHaveLength(first + 1);
  });

  it('says written feedback failed, keeps it, and sends it with the next send', async () => {
    await reviewed(false);
    vi.mocked(sendFeedbackEvent).mockRejectedValueOnce(new Error('offline'));
    expect(await store.dispatch(commentOnReview('Too long.'))).toBe('failed');
    expect(getProtocolReviewComment(store.getState())).toBe('Too long.');

    await store.dispatch(sendFeedback());
    expect(commentEvents()).toHaveLength(2);
    expect(commentEvents()[1]).toMatchObject({ [COMMENT]: 'Too long.' });
    await store.dispatch(sendFeedback());
    expect(commentEvents()).toHaveLength(2);
  });

  it('sends what was waiting at once when the protocol is closed', async () => {
    await reviewed(true);
    await store.dispatch(rateFinding('prompt', 'useful'));
    expect(problemEvents()).toEqual([]);
    // Closing it before the wait is over sends now, well inside the wait.
    store.dispatch(setActiveProtocolId(null));
    await vi.waitFor(
      () =>
        expect(problemEvents()).toEqual([
          expect.objectContaining({ finding_id: 'prompt', [RATING]: 'Useful' }),
        ]),
      { timeout: 1000 },
    );
  });

  it('sends a rating even when the protocol closes as it is saved', async () => {
    await reviewed(true);
    const rating = store.dispatch(rateFinding('prompt', 'useful'));
    store.dispatch(setActiveProtocolId(null));
    await rating;
    await vi.waitFor(
      () =>
        expect(problemEvents()).toEqual([
          expect.objectContaining({ finding_id: 'prompt', [RATING]: 'Useful' }),
        ]),
      { timeout: 1000 },
    );
  });

  it('keeps the id made for an older review before sending under it, and names its provider', async () => {
    const id = await reviewed(false);
    const saved = await readReviewRecord(id);
    const {
      feedbackId: _id,
      provider: _provider,
      ...legacy
    } = saved.review ?? {};
    await writeReviewRecord({
      ...saved,
      review: legacy as NonNullable<typeof saved.review>,
    });
    store.dispatch(setActiveProtocolId(null));
    store.dispatch(setActiveProtocolId(id));
    await vi.waitFor(() => {
      expect(store.getState().protocolReview.record?.review).toBeTruthy();
    });

    await store.dispatch(rateFinding('prompt', 'useful'));
    store.dispatch(setActiveProtocolId(null));
    await vi.waitFor(() => expect(problemEvents()).toHaveLength(1));

    const kept = (await readReviewRecord(id)).review?.feedbackId;
    expect(kept).toMatch(/^[0-9a-f-]{36}$/);
    expect(problemEvents()[0]).toMatchObject({
      $survey_submission_id: `${kept}:prompt`,
      provider: 'anthropic',
    });
  });

  it('still sends a change made while written feedback was being saved', async () => {
    await reviewed(true);
    const commenting = store.dispatch(commentOnReview('Too long.'));
    const rating = store.dispatch(rateFinding('prompt', 'useful'));
    expect(await commenting).toBe('sent');
    await rating;
    await vi.waitFor(
      () =>
        expect(latestByFinding().prompt).toMatchObject({ [RATING]: 'Useful' }),
      { timeout: 5000 },
    );
  });

  it('sends written feedback even when the protocol closes as it is saved', async () => {
    await reviewed(false);
    const commenting = store.dispatch(commentOnReview('Too long.'));
    store.dispatch(setActiveProtocolId(null));
    expect(await commenting).toBe('sent');
    expect(commentEvents()).toEqual([
      expect.objectContaining({ [COMMENT]: 'Too long.' }),
    ]);
  });

  it('sends one thing at a time, in order', async () => {
    await reviewed(true);
    await store.dispatch(rateFinding('prompt', 'useful'));
    let deliver = () => {};
    vi.mocked(sendFeedbackEvent).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          deliver = resolve;
        }),
    );
    const first = store.dispatch(sendFeedback());
    await vi.waitFor(() => expect(problemEvents()).toHaveLength(1));

    await store.dispatch(rateFinding('title', 'useful'));
    const dismissing = store.dispatch(dismissReview());
    expect(await dismissing).toBe(true);
    // The dismissal's send waits for the one before it.
    expect(problemEvents()).toHaveLength(1);
    deliver();
    await first;
    // The first send was not yet noted, so the prompt goes again with the
    // title, under the same submission id.
    await vi.waitFor(() =>
      expect(problemEvents().slice(1)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ finding_id: 'title', [RATING]: 'Useful' }),
        ]),
      ),
    );
  });

  it('keeps a change made while a send was on its way', async () => {
    await reviewed(true);
    await store.dispatch(rateFinding('prompt', 'useful'));
    let deliver = () => {};
    vi.mocked(sendFeedbackEvent).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          deliver = resolve;
        }),
    );
    const sending = store.dispatch(sendFeedback());
    await vi.waitFor(() => expect(problemEvents().length).toBeGreaterThan(0));
    await store.dispatch(rateFinding('title', 'useful'));
    deliver();
    await sending;

    expect(
      getProtocolReviewFindings(store.getState()).find(
        (finding) => finding.id === 'title',
      )?.rating,
    ).toBe('useful');
    const before = problemEvents().length;
    await store.dispatch(sendFeedback());
    expect(problemEvents().slice(before)).toEqual([
      expect.objectContaining({ finding_id: 'title', [RATING]: 'Useful' }),
    ]);
  });
});
