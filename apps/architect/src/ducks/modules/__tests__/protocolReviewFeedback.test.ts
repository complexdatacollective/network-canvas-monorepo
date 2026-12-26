// fake-indexeddb must be installed before Dexie opens a database.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type Finding,
  type ReviewResult,
} from '@codaco/protocol-builder-core/review/contract';
import { FEEDBACK_COMMENT_MAX_LENGTH } from '@codaco/protocol-builder-core/review/reviewFeedback';
import {
  makeFinding,
  makeProtocol,
  NAMES_PROMPT_ID,
  NAMES_STAGE_ID,
  op,
  WELCOME_STAGE_ID,
} from '@codaco/protocol-builder-core/testing/reviewFixtures';
import { REVIEW_PATH } from '@codaco/protocol-review-worker/contract';
import { posthog, sendFeedbackEvent } from '~/analytics';
import { timelineActions } from '~/ducks/middleware/timeline';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import {
  getActiveProtocolId,
  setActiveProtocolId,
  setProtocolLockState,
} from '~/ducks/modules/app';
import {
  COMMENT,
  PROBLEM_SURVEY_ID,
  RATING,
  REASON,
  REVIEW_SURVEY_ID,
  surveyEvents,
} from '~/protocolReview/__tests__/surveyEvents';
import {
  readReviewRecord,
  writeReviewRecord,
} from '~/protocolReview/reviewStore';

import {
  fixesChecked,
  makeReviewStore,
  type ReviewStore,
  sessionOf,
  stateOf,
  stopReview,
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
const feedbackId = async () => {
  const { review } = await readReviewRecord(
    getActiveProtocolId(store.getState()) ?? '',
  );
  const id = review?.feedbackId;
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  expect(id).not.toBe(RESULT.reviewId);
  return id;
};

const outcomes = () =>
  Object.fromEntries(
    Object.entries(latestByFinding()).map(([id, event]) => [id, event.outcome]),
  );

let protocolCounter = 0;
let store: ReviewStore;

/** Opens a protocol and completes a review of it, shared or not. */
const reviewed = async (share: boolean) => {
  protocolCounter += 1;
  const id = `feedback-protocol-${protocolCounter}`;
  store.dispatch(setActiveProtocolId(id));
  store.dispatch(setActiveProtocol(makeProtocol()));
  await vi.waitFor(() => {
    expect(stateOf(store).recordRead).toBe(true);
  });
  await sessionOf(store).setShareReviews(share);
  expect(await sessionOf(store).start()).toMatchObject({
    status: 'completed',
  });
  await fixesChecked(store);
  vi.mocked(posthog.capture).mockClear();
  vi.mocked(sendFeedbackEvent).mockClear();
  return id;
};

/** Lets the sends that have begun finish, and their answers be saved. */
const settled = async () => {
  for (let turn = 0; turn < 50; turn += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one turn of the event loop after another
    await new Promise((resolve) => {
      setImmediate(resolve);
    });
  }
};

/**
 * Sends what is due, and waits for it. Becoming the owner of the protocol
 * schedules everything that is still due, as opening it does.
 */
const feedbackSent = async () => {
  store.dispatch(setProtocolLockState('open-elsewhere'));
  store.dispatch(setProtocolLockState('owned'));
  await settled();
  await vi.advanceTimersByTimeAsync(3000);
  await settled();
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('fetch', fetchImpl);
  store = makeReviewStore();
  localStorage.clear();
});

afterEach(() => {
  stopReview(store);
  // Closing the protocol sends any feedback still waiting, to the mock.
  store.dispatch(setActiveProtocolId(null));
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('feedback on a review that was not shared', () => {
  it('sends a rated problem without the review id, and nothing for one only decided', async () => {
    await reviewed(false);
    expect(
      (await readReviewRecord(getActiveProtocolId(store.getState()) ?? ''))
        .review?.shared,
    ).toBe(false);

    await sessionOf(store).decide('title', 'fix');
    await sessionOf(store).decide('advice', 'dismissed');
    await feedbackSent();
    expect(problemEvents()).toEqual([]);

    expect(await sessionOf(store).rate('title', 'not_useful', 'wrong')).toEqual(
      { ok: true },
    );
    await feedbackSent();
    expect(problemEvents()).toEqual([
      {
        $survey_id: PROBLEM_SURVEY_ID,
        $survey_submission_id: `${await feedbackId()}:title`,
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
    await sessionOf(store).undoFix('title');
    await feedbackSent();
    expect(latestByFinding().title).toMatchObject({ outcome: 'undecided' });
    await sessionOf(store).rate('title', null);
    await feedbackSent();
    expect(problemEvents()).toHaveLength(3);
    expect(latestByFinding().title).toMatchObject({ $survey_completed: false });
    expect(latestByFinding().title).toHaveProperty(RATING, '');

    await sessionOf(store).dismiss();
    expect(problemEvents()).toHaveLength(3);
    expect(commentEvents()).toEqual([]);
  });

  it('sends written feedback, without the review id', async () => {
    await reviewed(false);
    expect(await sessionOf(store).comment('Too many suggestions.')).toBe(
      'sent',
    );
    expect(commentEvents()).toEqual([
      {
        $survey_id: REVIEW_SURVEY_ID,
        $survey_submission_id: await feedbackId(),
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
    await feedbackSent();
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it('says what was done with each problem, and again only for a problem that changes', async () => {
    const id = await reviewed(true);
    await sessionOf(store).decide('title', 'fix');
    await sessionOf(store).decide('advice', 'dismissed');
    await feedbackSent();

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

    await feedbackSent();
    expect(problemEvents()).toHaveLength(2);

    await sessionOf(store).decide('advice', 'undecided');
    await sessionOf(store).decide('prompt', 'mine');
    await feedbackSent();
    expect(problemEvents()).toHaveLength(4);
    expect(outcomes()).toEqual({
      prompt: 'mine',
      title: 'fixed',
      advice: 'undecided',
    });
  });

  it('goes by itself a little after the last choice', async () => {
    await reviewed(true);
    await sessionOf(store).decide('title', 'fix');
    await vi.advanceTimersByTimeAsync(2000);
    await sessionOf(store).decide('advice', 'dismissed');
    await vi.advanceTimersByTimeAsync(2000);
    expect(problemEvents()).toEqual([]);

    await vi.advanceTimersByTimeAsync(1000);
    await vi.waitFor(() => expect(problemEvents()).toHaveLength(2));
    expect(outcomes()).toEqual({ title: 'fixed', advice: 'dismissed' });
  });

  it('tells a fix made as written from one the researcher edited first', async () => {
    await reviewed(true);
    const [edit] =
      stateOf(store).findings.find((finding) => finding.id === 'title')
        ?.textEdits ?? [];
    if (!edit) throw new Error('The title fix rewrites no text');
    expect(
      await sessionOf(store).decide('title', 'fix', {
        [edit.path]: 'Welcome, everyone',
      }),
    ).toEqual({ ok: true });
    // Opening a value to edit and leaving it as suggested is not an edit.
    const [unchanged] =
      stateOf(store).findings.find((finding) => finding.id === 'prompt')
        ?.textEdits ?? [];
    if (!unchanged) throw new Error('The prompt fix rewrites no text');
    expect(
      await sessionOf(store).decide('prompt', 'fix', {
        [unchanged.path]: 'Name everyone you know',
      }),
    ).toEqual({ ok: true });
    await feedbackSent();
    expect(outcomes()).toEqual({ prompt: 'fixed', title: 'fixed_edited' });
  });

  it('follows a fix that is undone, from the review or the toolbar', async () => {
    await reviewed(true);
    await sessionOf(store).decide('title', 'fix');
    await sessionOf(store).decide('prompt', 'fix');
    await feedbackSent();
    expect(outcomes()).toEqual({ prompt: 'fixed', title: 'fixed' });

    expect(await sessionOf(store).undoFix('prompt')).toEqual({ ok: true });
    await feedbackSent();
    expect(outcomes()).toEqual({ prompt: 'undecided', title: 'fixed' });

    // The app's own Undo takes the fix to the prompt back in (its undo was
    // the last change), then a second takes it out again with the title's.
    store.dispatch(timelineActions.undo());
    store.dispatch(timelineActions.undo());
    store.dispatch(timelineActions.undo());
    await feedbackSent();
    expect(outcomes()).toEqual({ prompt: 'undecided', title: 'undecided' });
  });

  it('answers the survey with the rating, and a reason only for a problem that was not useful', async () => {
    await reviewed(true);
    await sessionOf(store).rate('prompt', 'useful', 'wrong');
    await sessionOf(store).rate('title', 'not_useful', 'not_relevant');
    await sessionOf(store).rate('advice', 'not_useful');
    await feedbackSent();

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
      stateOf(store).findings.map(({ rating, ratingReason }) => [
        rating,
        ratingReason,
      ]),
    ).toEqual([
      ['useful', null],
      ['not_useful', 'not_relevant'],
      ['not_useful', null],
    ]);

    // A rating taken back leaves the response incomplete and unanswered.
    await sessionOf(store).rate('title', null);
    await feedbackSent();
    expect(problemEvents()).toHaveLength(4);
    expect(latestByFinding().title).toMatchObject({ $survey_completed: false });
    expect(latestByFinding().title).toHaveProperty(RATING, '');
    expect(latestByFinding().title).toHaveProperty(REASON, '');

    // A reason given with Not useful is cleared when the rating becomes Useful,
    // since PostHog would otherwise keep it beside the new rating.
    await sessionOf(store).rate('advice', 'not_useful', 'wrong');
    await feedbackSent();
    await sessionOf(store).rate('advice', 'useful');
    await feedbackSent();
    expect(latestByFinding().advice).toMatchObject({
      [RATING]: 'Useful',
      [REASON]: '',
    });
  });

  it('sends written feedback as soon as it is made, trimmed and within the limit', async () => {
    await reviewed(true);
    const long = 'x'.repeat(FEEDBACK_COMMENT_MAX_LENGTH + 50);
    expect(await sessionOf(store).comment(`  ${long}  `)).toBe('sent');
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
    expect(stateOf(store).comment).toBe(
      'x'.repeat(FEEDBACK_COMMENT_MAX_LENGTH),
    );

    // Emptied, the comment sent before is taken back.
    await sessionOf(store).comment('   ');
    expect(commentEvents()).toHaveLength(2);
    expect(commentEvents()[1]).toMatchObject({ $survey_completed: false });
    expect(commentEvents()[1]).toHaveProperty(COMMENT, '');
  });

  it('is sent as the review is dismissed, when some is still waiting', async () => {
    await reviewed(true);
    await sessionOf(store).decide('advice', 'dismissed');
    expect(problemEvents()).toEqual([]);
    expect(await sessionOf(store).dismiss()).toBe(true);
    expect(outcomes()).toEqual({ advice: 'dismissed' });
  });
});

describe('sending feedback', () => {
  it('goes anonymously, never through the identified PostHog client', async () => {
    await reviewed(true);
    await sessionOf(store).rate('title', 'useful');
    await sessionOf(store).comment('Helpful.');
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
    await sessionOf(store).rate('prompt', 'useful');
    await sessionOf(store).rate('title', 'not_useful');
    vi.mocked(sendFeedbackEvent).mockImplementation(
      async (_event, properties) => {
        if (properties.finding_id === 'title') throw new Error('offline');
      },
    );
    await feedbackSent();
    const first = problemEvents().length;

    vi.mocked(sendFeedbackEvent).mockImplementation(async () => {});
    await feedbackSent();
    const resent = problemEvents().slice(first);
    expect(resent).toHaveLength(1);
    expect(resent[0]).toMatchObject({
      finding_id: 'title',
      [RATING]: 'Not useful',
    });

    await feedbackSent();
    expect(problemEvents()).toHaveLength(first + 1);
  });

  it('says written feedback failed, keeps it, and sends it with the next send', async () => {
    await reviewed(false);
    vi.mocked(sendFeedbackEvent).mockRejectedValueOnce(new Error('offline'));
    expect(await sessionOf(store).comment('Too long.')).toBe('failed');
    expect(stateOf(store).comment).toBe('Too long.');

    await feedbackSent();
    expect(commentEvents()).toHaveLength(2);
    expect(commentEvents()[1]).toMatchObject({ [COMMENT]: 'Too long.' });
    await feedbackSent();
    expect(commentEvents()).toHaveLength(2);
  });

  it('sends what was waiting at once when the protocol is closed', async () => {
    await reviewed(true);
    await sessionOf(store).rate('prompt', 'useful');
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
    const rating = sessionOf(store).rate('prompt', 'useful');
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
      expect(stateOf(store).summary).toBeTruthy();
    });

    await sessionOf(store).rate('prompt', 'useful');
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
    const commenting = sessionOf(store).comment('Too long.');
    const rating = sessionOf(store).rate('prompt', 'useful');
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
    const commenting = sessionOf(store).comment('Too long.');
    store.dispatch(setActiveProtocolId(null));
    expect(await commenting).toBe('sent');
    expect(commentEvents()).toEqual([
      expect.objectContaining({ [COMMENT]: 'Too long.' }),
    ]);
  });

  it('sends one thing at a time, in order', async () => {
    await reviewed(true);
    await sessionOf(store).rate('prompt', 'useful');
    let deliver = () => {};
    vi.mocked(sendFeedbackEvent).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          deliver = resolve;
        }),
    );
    const first = feedbackSent();
    await vi.waitFor(() => expect(problemEvents()).toHaveLength(1));

    await sessionOf(store).rate('title', 'useful');
    const dismissing = sessionOf(store).dismiss();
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
    await sessionOf(store).rate('prompt', 'useful');
    let deliver = () => {};
    vi.mocked(sendFeedbackEvent).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          deliver = resolve;
        }),
    );
    const sending = feedbackSent();
    await vi.waitFor(() => expect(problemEvents().length).toBeGreaterThan(0));
    await sessionOf(store).rate('title', 'useful');
    deliver();
    await sending;
    await settled();

    expect(
      stateOf(store).findings.find((finding) => finding.id === 'title')?.rating,
    ).toBe('useful');
    const before = problemEvents().length;
    await feedbackSent();
    expect(problemEvents().slice(before)).toEqual([
      expect.objectContaining({ finding_id: 'title', [RATING]: 'Useful' }),
    ]);
  });
});
