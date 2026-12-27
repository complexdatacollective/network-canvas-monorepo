// fake-indexeddb must be installed before Dexie opens a database.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  Finding,
  ReviewResult,
} from '@codaco/protocol-builder-core/review/contract';
import {
  makeFinding,
  makeProtocol,
  op,
  WELCOME_STAGE_ID,
  NAMES_STAGE_ID,
  NAMES_PROMPT_ID,
  FINISH_STAGE_ID,
  FREQ,
  PERSON,
} from '@codaco/protocol-builder-core/testing/reviewFixtures';
import { testOptionId } from '@codaco/protocol-builder-core/testing/testId';
import type { ReviewOutcome } from '@codaco/protocol-builder/review/reviewServices';
import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import { timelineActions } from '~/ducks/middleware/timeline';
import { actionCreators } from '~/ducks/modules/activeProtocol';
import { getActiveProtocolId } from '~/ducks/modules/app';
import { editProtocol } from '~/protocolBuilder/__tests__/editProtocol';

/**
 * The slice's halves of the review engine's rules (the engine's own are in
 * `protocolReview/__tests__/reviewRules.test.ts`).
 */
import {
  fixesChecked,
  makeReviewStore,
  openProtocol,
  sessionOf,
  stateOf,
  type ReviewStore,
} from './protocolReviewStore';

vi.mock('~/analytics', () => ({
  posthog: { capture: vi.fn() },
  sendFeedbackEvent: vi.fn(async () => {}),
}));

const client = vi.hoisted(() => ({ requestReview: vi.fn() }));
vi.mock('~/protocolReview/reviewClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/protocolReview/reviewClient')>()),
  requestReview: client.requestReview,
}));

const DEEP = `${'['.repeat(100_000)}${']'.repeat(100_000)}`;

const resultOf = (findings: Finding[]): ReviewResult => ({
  reviewId: crypto.randomUUID(),
  findings,
  quota: { limit: 5, remaining: 4, resetsAt: '2099-01-01T00:00:00.000Z' },
});

/** Opens `protocol` and completes a review that found `findings`. */
const reviewed = async (
  target: ReviewStore,
  findings: Finding[],
  protocol: CurrentProtocol = makeProtocol(),
) => {
  const id = await openProtocol(target, protocol);
  client.requestReview.mockResolvedValueOnce({
    kind: 'result',
    result: resultOf(findings),
  } satisfies ReviewOutcome);
  expect(await sessionOf(target).start()).toMatchObject({
    status: 'completed',
  });
  return id;
};

const protocolOf = (target: ReviewStore) => {
  const protocol = target.getState().activeProtocol.present;
  if (!protocol) throw new Error('No protocol open');
  return protocol;
};

const findingOf = (target: ReviewStore, id: string) => {
  const finding = stateOf(target).findings.find(
    (candidate) => candidate.id === id,
  );
  if (!finding) throw new Error(`No finding ${id}`);
  return finding;
};

/** A new store that opens the same library row: what a reload does. */
const reload = async (id: string, protocol: CurrentProtocol) => {
  const reloaded = makeReviewStore();
  await openProtocol(reloaded, protocol, id);
  return reloaded;
};

const TITLE = makeFinding('title', [
  op('set', `/stages/${WELCOME_STAGE_ID}/label`, 'Welcome to our study'),
]);

let store: ReviewStore;

beforeEach(() => {
  store = makeReviewStore();
  client.requestReview.mockReset();
});

afterEach(() => {
  sessionOf(store).cancel();
  vi.restoreAllMocks();
});

describe('A: one finding’s failure never stops the others', () => {
  it('checks every fix even when one breaks what normalisation reads', async () => {
    await reviewed(store, [
      makeFinding('broken', [op('set', '/stages', {})]),
      TITLE,
    ]);
    await expect(fixesChecked(store)).resolves.toBe(undefined);
    expect(findingOf(store, 'broken').availability).toBe('invalid');
    expect(findingOf(store, 'title').availability).toBe('available');
  });

  it('refuses such a fix as invalid rather than throwing', async () => {
    await reviewed(store, [makeFinding('broken', [op('set', '/stages', {})])]);
    await expect(sessionOf(store).decide('broken', 'fix')).resolves.toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('saves a review whose fixes cannot even be recorded', async () => {
    await reviewed(store, [
      makeFinding('deep', [
        { op: 'set', path: '/description', value: DEEP },
        op('set', '/description', 'plain'),
      ]),
      TITLE,
    ]);
    await fixesChecked(store);
    expect(findingOf(store, 'deep').availability).toBe('invalid');
    expect(findingOf(store, 'title').availability).toBe('available');
  });
});

describe('B: Undo restores exactly what applying the fix changed, or is refused', () => {
  it('restores the wording that normalisation took with a removed stage', async () => {
    const original = makeProtocol();
    const customised: CurrentProtocol = {
      ...original,
      interfaceText: {
        ...original.interfaceText,
        quickAdd: {
          quickAddHint: { en: 'Press Enter to add', fr: 'Entrée pour ajouter' },
        },
      },
    };
    await reviewed(
      store,
      [makeFinding('drop', [op('remove', `/stages/${NAMES_STAGE_ID}`)])],
      customised,
    );
    await fixesChecked(store);
    const before = protocolOf(store);
    expect(await sessionOf(store).decide('drop', 'fix')).toEqual({
      ok: true,
    });
    expect(protocolOf(store).interfaceText?.quickAdd).toBeUndefined();
    expect(await sessionOf(store).undoFix('drop')).toEqual({ ok: true });
    expect(protocolOf(store)).toEqual(before);
  });

  it('keeps the fix made, and withdraws Undo, once the researcher edits a member the fix inserted', async () => {
    const stage = {
      id: createProtocolObjectId(),
      type: 'Information',
      label: 'Added',
      content: { en: '# Added' },
    };
    await reviewed(store, [
      makeFinding('add', [op('insert', `/stages/${FINISH_STAGE_ID}`, stage)]),
    ]);
    await fixesChecked(store);
    expect(await sessionOf(store).decide('add', 'fix')).toEqual({
      ok: true,
    });
    expect(findingOf(store, 'add').status).toBe('fixed');

    store.dispatch(
      actionCreators.updateProtocol({
        stages: protocolOf(store).stages.map((held, index) =>
          index === 2 ? { ...held, label: 'My own title' } : held,
        ),
      }),
    );
    expect(findingOf(store, 'add')).toMatchObject({
      status: 'fixed',
      canUndo: false,
    });
    expect(await sessionOf(store).undoFix('add')).toEqual({
      ok: false,
      reason: 'not_fixed',
    });
    expect(protocolOf(store).stages.map((s) => s.id)).toContain(stage.id);
  });

  it('withdraws Undo once the researcher re-creates what the fix removed', async () => {
    await reviewed(store, [
      makeFinding('drop', [
        op('remove', `/codebook/node/${PERSON}/variables/${FREQ}`),
      ]),
    ]);
    await fixesChecked(store);
    await sessionOf(store).decide('drop', 'fix');
    const person = protocolOf(store).codebook.node?.[PERSON];
    if (!person) throw new Error('fixture changed');
    store.dispatch(
      actionCreators.updateProtocol({
        codebook: {
          ...protocolOf(store).codebook,
          node: {
            [PERSON]: {
              ...person,
              variables: {
                ...person.variables,
                [FREQ]: { name: 'freq', type: 'text' },
              },
            },
          },
        },
      }),
    );
    expect(findingOf(store, 'drop').canUndo).toBe(false);
    expect(await sessionOf(store).undoFix('drop')).toEqual({
      ok: false,
      reason: 'not_fixed',
    });
  });

  it('is offered again after the app’s Undo and Redo bring the fix back', async () => {
    await reviewed(store, [TITLE]);
    await fixesChecked(store);
    await sessionOf(store).decide('title', 'fix');
    store.dispatch(timelineActions.undo());
    expect(findingOf(store, 'title').status).toBe('undecided');
    store.dispatch(timelineActions.redo());
    expect(findingOf(store, 'title').status).toBe('fixed');
  });
});

describe('C: an id-aware path reaches the member with that id, or nothing', () => {
  it('does not fix the stage that took the place of a deleted stage', async () => {
    await reviewed(store, [
      makeFinding('welcome', [
        op('set', `/stages/${WELCOME_STAGE_ID}/label`, 'Better'),
      ]),
      makeFinding('by-index', [op('set', '/stages/0/label', 'Better')]),
    ]);
    expect(await sessionOf(store).decide('by-index', 'fix')).toMatchObject({
      ok: false,
    });
    store.dispatch(
      actionCreators.updateProtocol({
        stages: protocolOf(store).stages.filter(
          (stage) => stage.id !== WELCOME_STAGE_ID,
        ),
      }),
    );
    await fixesChecked(store);
    expect(findingOf(store, 'welcome').availability).toBe('changed');
    expect(await sessionOf(store).decide('welcome', 'fix')).toEqual({
      ok: false,
      reason: 'changed',
    });
    expect(protocolOf(store).stages[0]).toMatchObject({
      id: NAMES_STAGE_ID,
    });
    expect(protocolOf(store).stages[0]).toHaveProperty('label', 'Names');
  });
});

describe('D: the session’s newest record wins until it has been saved', () => {
  const failWrites = () =>
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('The disk is full', 'QuotaExceededError');
    });

  it('keeps an opt-out from sharing that could not be saved, and does not share', async () => {
    const id = await reviewed(store, [TITLE]);
    await sessionOf(store).setShareReviews(true);
    await sessionOf(store).decide('title', 'mine');

    const writes = failWrites();
    await sessionOf(store).setShareReviews(false);
    await sessionOf(store).decide('title', 'dismissed');
    writes.mockRestore();

    const reopened = await reload(id, protocolOf(store));
    expect(stateOf(reopened).shareReviews).toBe(false);
    expect(findingOf(reopened, 'title').status).toBe('dismissed');

    editProtocol(reopened, {
      type: 'setLocalizedStrings',
      updates: [
        {
          path: ['stages', 0, 'content'],
          value: { en: 'Changed, so a new review may start', fr: '# Bonjour' },
        },
      ],
    });
    client.requestReview.mockResolvedValueOnce({
      kind: 'result',
      result: resultOf([]),
    } satisfies ReviewOutcome);
    await sessionOf(reopened).start();
    expect(client.requestReview).toHaveBeenLastCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({ share: false }),
      }),
    );
  });
});

describe('E: a finding’s availability is checked whenever it needs it', () => {
  it('after a reload, with nothing on screen to ask', async () => {
    const id = await reviewed(store, [TITLE]);
    const reopened = await reload(id, protocolOf(store));
    await vi.waitFor(() =>
      expect(findingOf(reopened, 'title').availability).toBe('available'),
    );
  });

  it('after a dismissed finding is restored, following a reload', async () => {
    const id = await reviewed(store, [TITLE]);
    await sessionOf(store).decide('title', 'dismissed');
    const reopened = await reload(id, protocolOf(store));
    await sessionOf(reopened).decide('title', 'undecided');
    await vi.waitFor(() =>
      expect(findingOf(reopened, 'title').availability).toBe('available'),
    );
  });

  it('after the protocol changes, with nothing on screen to ask', async () => {
    await reviewed(store, [TITLE]);
    await fixesChecked(store);
    editProtocol(store, {
      type: 'setLocalizedStrings',
      updates: [
        {
          path: ['stages', 0, 'content'],
          value: { en: 'Another content', fr: '# Bonjour' },
        },
      ],
    });
    expect(findingOf(store, 'title').availability).toBe('checking');
    await vi.waitFor(() =>
      expect(findingOf(store, 'title').availability).toBe('available'),
    );
  });

  it('after a fix the app’s Undo took back', async () => {
    await reviewed(store, [TITLE]);
    await fixesChecked(store);
    await sessionOf(store).decide('title', 'fix');
    store.dispatch(timelineActions.undo());
    await vi.waitFor(() =>
      expect(findingOf(store, 'title').availability).toBe('available'),
    );
  });
});

describe('F: the preview shows every text change a fix makes', () => {
  it('shows a replaced localized object as its changed translation', async () => {
    await reviewed(store, [
      makeFinding('prompt', [
        op('set', `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`, {
          en: 'New wording',
        }),
      ]),
    ]);
    expect(findingOf(store, 'prompt').textEdits).toEqual([
      {
        path: `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/en`,
        now: 'Name people',
        after: 'New wording',
        locale: 'en',
        otherTranslations: ['fr'],
        markdown: true,
        singleLine: true,
        textPath: ['stages', 1, 'prompts', 0, 'text'],
        kind: 'text',
        editable: true,
      },
    ]);
  });
});

describe('G: a problem reads as fixed only while its fix is made', () => {
  const titleOf = (target: ReviewStore) => {
    const [welcome] = protocolOf(target).stages;
    return welcome?.label;
  };
  const setTitle = (target: ReviewStore, text: string) =>
    target.dispatch(
      actionCreators.updateProtocol({
        stages: protocolOf(target).stages.map((stage, index) =>
          index === 0 ? { ...stage, label: text } : stage,
        ),
      }),
    );

  it('stays fixed while the researcher adjusts what the fix wrote', async () => {
    await reviewed(store, [TITLE]);
    await fixesChecked(store);
    await sessionOf(store).decide('title', 'fix');
    setTitle(store, 'Welcome to our study, and thank you');
    expect(findingOf(store, 'title')).toMatchObject({
      status: 'fixed',
      canUndo: false,
    });
    // Back to exactly what the fix wrote, its Undo is offered again.
    setTitle(store, 'Welcome to our study');
    await vi.waitFor(() =>
      expect(findingOf(store, 'title')).toMatchObject({
        status: 'fixed',
        canUndo: true,
      }),
    );
  });

  it('is undecided once the researcher puts back what was there before the fix', async () => {
    await reviewed(store, [TITLE]);
    await fixesChecked(store);
    await sessionOf(store).decide('title', 'fix');
    setTitle(store, 'Welcome');
    await fixesChecked(store);
    expect(findingOf(store, 'title')).toMatchObject({
      status: 'undecided',
      availability: 'available',
    });
  });

  it('does not read text written after the fix was undone as an adjustment of the fix', async () => {
    await reviewed(store, [TITLE]);
    await fixesChecked(store);
    await sessionOf(store).decide('title', 'fix');
    store.dispatch(timelineActions.undo());
    expect(titleOf(store)).toBe('Welcome');
    expect(findingOf(store, 'title').status).toBe('undecided');
    // The researcher's own wording, written in place of the fix they undid.
    setTitle(store, 'Good morning');
    expect(findingOf(store, 'title')).toMatchObject({
      status: 'undecided',
      availability: 'changed',
    });
    // The same after a reload: what was seen is kept with the review.
    const id = getActiveProtocolId(store.getState());
    if (id === null) throw new Error('No protocol open');
    await vi.waitFor(async () => {
      const reloaded = await reload(id, protocolOf(store));
      expect(findingOf(reloaded, 'title').status).toBe('undecided');
    });
  });

  it('reads as fixed again when the app’s Redo puts an adjusted fix back', async () => {
    await reviewed(store, [TITLE]);
    await fixesChecked(store);
    await sessionOf(store).decide('title', 'fix');
    setTitle(store, 'Welcome, all');
    store.dispatch(timelineActions.undo());
    store.dispatch(timelineActions.undo());
    expect(titleOf(store)).toBe('Welcome');
    expect(findingOf(store, 'title').status).toBe('undecided');
    store.dispatch(timelineActions.redo());
    expect(findingOf(store, 'title').status).toBe('fixed');
    store.dispatch(timelineActions.redo());
    expect(titleOf(store)).toBe('Welcome, all');
    expect(findingOf(store, 'title').status).toBe('fixed');
  });

  it('does not read a removal as made because the list got shorter', async () => {
    const NEVER = testOptionId(FREQ, 3);
    const options = [
      {
        id: testOptionId(FREQ, 1),
        label: { en: 'Often', fr: 'Souvent' },
        value: 1,
      },
      {
        id: testOptionId(FREQ, 2),
        label: { en: 'Rarely', fr: 'Rarement' },
        value: 2,
      },
      { id: NEVER, label: { en: 'Never', fr: 'Jamais' }, value: 3 },
    ];
    /** The fixture with `freq` offering `list`. */
    const offering = (list: typeof options): CurrentProtocol => {
      const protocol = makeProtocol();
      const person = protocol.codebook.node?.[PERSON];
      if (!person) throw new Error('fixture changed');
      return {
        ...protocol,
        codebook: {
          ...protocol.codebook,
          node: {
            [PERSON]: {
              ...person,
              variables: {
                ...person.variables,
                [FREQ]: { name: 'freq', type: 'ordinal', options: list },
              },
            },
          },
        },
      };
    };
    await reviewed(
      store,
      [
        makeFinding('drop', [
          op(
            'remove',
            `/codebook/node/${PERSON}/variables/${FREQ}/options/${NEVER}`,
          ),
        ]),
      ],
      offering(options),
    );
    expect(findingOf(store, 'drop').status).toBe('undecided');
    // The first option goes; the third is still there, at another index.
    store.dispatch(
      actionCreators.updateProtocol({
        codebook: offering(options.slice(1)).codebook,
      }),
    );
    expect(findingOf(store, 'drop')).toMatchObject({
      status: 'undecided',
      canFix: false,
    });
  });

  it('keeps a stage move fixed, and undoable as a move, through another fix to the stage it moved', async () => {
    const protocol = makeProtocol();
    const [welcome, names] = protocol.stages;
    if (!welcome || !names) throw new Error('fixture changed');
    await reviewed(store, [
      makeFinding('move', [
        op('remove', `/stages/${NAMES_STAGE_ID}`),
        op('insert', `/stages/${WELCOME_STAGE_ID}`, names),
      ]),
      makeFinding('prompt', [
        op(
          'set',
          `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/en`,
          'Name everyone',
        ),
      ]),
    ]);
    await fixesChecked(store);
    expect(await sessionOf(store).decide('move', 'fix')).toEqual({
      ok: true,
    });
    expect(protocolOf(store).stages.map((s) => s.id)).toEqual([
      NAMES_STAGE_ID,
      WELCOME_STAGE_ID,
      FINISH_STAGE_ID,
    ]);
    await fixesChecked(store);
    expect(await sessionOf(store).decide('prompt', 'fix')).toEqual({
      ok: true,
    });
    await fixesChecked(store);
    expect(findingOf(store, 'move')).toMatchObject({
      status: 'fixed',
      canUndo: true,
    });
    expect(findingOf(store, 'prompt').status).toBe('fixed');

    // Undoing the move puts the stage back with the other fix still in it.
    expect(await sessionOf(store).undoFix('move')).toEqual({ ok: true });
    expect(protocolOf(store).stages.map((s) => s.id)).toEqual([
      WELCOME_STAGE_ID,
      NAMES_STAGE_ID,
      FINISH_STAGE_ID,
    ]);
    expect(findingOf(store, 'move').status).toBe('undecided');
    expect(findingOf(store, 'prompt').status).toBe('fixed');
  });

  it('offers a stage move after the stage has changed, and moves the stage as it is', async () => {
    const protocol = makeProtocol();
    const [, names] = protocol.stages;
    if (!names) throw new Error('fixture changed');
    await reviewed(store, [
      makeFinding('move', [
        op('remove', `/stages/${NAMES_STAGE_ID}`),
        op('insert', `/stages/${WELCOME_STAGE_ID}`, names),
      ]),
    ]);
    store.dispatch(
      actionCreators.updateProtocol({
        stages: protocolOf(store).stages.map((stage, index) =>
          index === 1 ? { ...stage, label: 'Renamed since the review' } : stage,
        ),
      }),
    );
    await fixesChecked(store);
    expect(findingOf(store, 'move')).toMatchObject({
      status: 'undecided',
      canFix: true,
    });
    expect(await sessionOf(store).decide('move', 'fix')).toEqual({
      ok: true,
    });
    const [first] = protocolOf(store).stages;
    expect(first?.id).toBe(NAMES_STAGE_ID);
    expect(first?.label).toBe('Renamed since the review');
  });
});
