import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OWN_MODEL } from '@codaco/protocol-builder-core/review/ownModel';
import {
  chatChunk,
  makeProtocol,
} from '@codaco/protocol-builder-core/testing/reviewFixtures';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type {
  EditorReviewStorage,
  ProtocolEditorHost,
} from '../../host/editorHost.ts';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
  type MemoryEditorHostOptions,
} from '../../testing/memoryEditorHost.tsx';
import {
  createReviewSession,
  type ReviewSession,
  WITHHELD_API_KEY,
} from '../reviewSession.ts';
import {
  FEEDBACK,
  hostedService,
  OWN_MODEL_SETTINGS,
  TITLE_FINDING,
} from './reviewHost.ts';

const API_KEY = 'pk.the-value-of-the-key';
const API_KEY_ID = '7d9f3c1e-2b4a-4c5d-8e6f-0a1b2c3d4e5f';

const withApiKey = (): CurrentProtocol =>
  makeProtocol({
    assetManifest: {
      [API_KEY_ID]: { type: 'apikey', name: 'Map key', value: API_KEY },
    },
  });

/** The researcher's own model, which answers every review with one finding. */
const ownModelAnswers = (finding = TITLE_FINDING) => {
  const { id: _id, ...written } = finding;
  const answer = JSON.stringify({ findings: [written] });
  const fetchImpl = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(`${chatChunk({ content: answer })}data: [DONE]\n\n`, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      }),
    ),
  );
  vi.stubGlobal('fetch', fetchImpl);
  return fetchImpl;
};

const sessions: ReviewSession[] = [];

const open = async (host: ProtocolEditorHost) => {
  const session = createReviewSession(host, { locale: () => 'en' });
  sessions.push(session);
  await vi.waitFor(() => expect(session.getSnapshot().recordRead).toBe(true));
  return session;
};

const openWith = async (options: Partial<MemoryEditorHostOptions> = {}) => {
  const host = createMemoryEditorHost({ protocol: makeProtocol(), ...options });
  return { host, session: await open(host) };
};

const fixIsChecked = (session: ReviewSession) =>
  vi.waitFor(() =>
    expect(session.getSnapshot().findings[0]?.availability).toBe('available'),
  );

/** The id of the only problem: the session names what the own model wrote. */
const problemIn = (session: ReviewSession) =>
  session.getSnapshot().findings[0]?.id ?? '';

const labelIn = (host: MemoryEditorHost) =>
  host.protocol.getSnapshot().protocol.stages[0]?.label;

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(() =>
      Promise.reject(new Error('This test must not send a request')),
    ),
  );
});

afterEach(() => {
  for (const session of sessions.splice(0)) session.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('what a review request contains', () => {
  it('never contains the value of an API key when the host’s service writes the review', async () => {
    const { service, requests } = hostedService();
    const { session } = await openWith({
      protocol: withApiKey(),
      review: {
        hosted: service,
        settings: { writer: 'anthropic', ownModel: OWN_MODEL_SETTINGS },
      },
    });
    expect(await session.start()).toMatchObject({ status: 'completed' });

    expect(requests).toHaveLength(1);
    const sent = JSON.stringify(requests);
    expect(sent).toContain('Map key');
    expect(sent).toContain(WITHHELD_API_KEY);
    expect(sent).not.toContain(API_KEY);
    // The key of the researcher's own model is no business of the service.
    expect(sent).not.toContain(OWN_MODEL_SETTINGS.apiKey);
  });

  it('never contains the value of an API key when the researcher’s own model writes the review', async () => {
    const fetchImpl = ownModelAnswers();
    const { session } = await openWith({
      protocol: withApiKey(),
      review: { settings: { writer: OWN_MODEL, ownModel: OWN_MODEL_SETTINGS } },
    });
    expect(await session.start()).toMatchObject({ status: 'completed' });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe('http://localhost:11434/v1/chat/completions');
    const body = typeof init?.body === 'string' ? init.body : '';
    expect(body).toContain('Map key');
    expect(body).toContain(WITHHELD_API_KEY);
    expect(body).not.toContain(API_KEY);
    // Its own key goes in the header that asks for it, and not in the body.
    expect(body).not.toContain(OWN_MODEL_SETTINGS.apiKey);
    expect(new Headers(init?.headers).get('Authorization')).toBe(
      `Bearer ${OWN_MODEL_SETTINGS.apiKey}`,
    );
  });

  it.each([
    ['gives', true, true],
    ['does not give', false, false],
  ] as const)(
    '%s the model stage numbers when the app’s setting to number its stages is %s',
    async (_, numbersStages, given) => {
      const fetchImpl = ownModelAnswers();
      const { session } = await openWith({
        numbersStages,
        review: {
          settings: { writer: OWN_MODEL, ownModel: OWN_MODEL_SETTINGS },
        },
      });
      expect(await session.start()).toMatchObject({ status: 'completed' });

      const init = fetchImpl.mock.calls[0]?.[1];
      const body = typeof init?.body === 'string' ? init.body : '';
      expect(body).toEqual(expect.stringContaining('<stage_list>'));
      expect(body.includes('{\\"position\\":1')).toBe(given);
      expect(
        body.includes("The researcher's app shows no numbers on stages."),
      ).toBe(!given);
    },
  );
});

describe('stage numbers that a model writes in a problem', () => {
  const withNumbers = {
    ...TITLE_FINDING,
    title: 'Stage 1 · Welcome says little',
    explanation: 'Participants see Stage 1 · Welcome before the questions.',
    fix: {
      ...TITLE_FINDING.fix,
      summary: 'Gives Stage 1 · Welcome another name.',
      changes: ['Stage 1 · Welcome: use a longer name'],
    },
  };

  it.each([
    [
      true,
      {
        title: 'Stage 1 · Welcome says little',
        explanation: 'Participants see Stage 1 · Welcome before the questions.',
        fixSummary: 'Gives Stage 1 · Welcome another name.',
        fixChanges: ['Stage 1 · Welcome: use a longer name'],
      },
    ],
    [
      false,
      {
        title: 'Stage Welcome says little',
        explanation: 'Participants see Stage Welcome before the questions.',
        fixSummary: 'Gives Stage Welcome another name.',
        fixChanges: ['Stage Welcome: use a longer name'],
      },
    ],
  ])(
    'are shown only in an app that numbers its stages: %s',
    async (numbersStages, shown) => {
      ownModelAnswers(withNumbers);
      const { session } = await openWith({
        numbersStages,
        review: {
          settings: { writer: OWN_MODEL, ownModel: OWN_MODEL_SETTINGS },
        },
      });
      await session.start();
      expect(session.getSnapshot().findings[0]).toMatchObject(shown);
    },
  );
});

describe('a review record', () => {
  it('goes to the review storage and never to the host’s server', async () => {
    ownModelAnswers();
    const host = createMemoryEditorHost({
      protocol: makeProtocol(),
      review: { settings: { writer: OWN_MODEL, ownModel: OWN_MODEL_SETTINGS } },
    });
    const { protocolId } = host.protocol.getSnapshot();
    const session = await open(host);
    await session.start();
    await fixIsChecked(session);
    expect(await session.decide(problemIn(session), 'dismissed')).toEqual({
      ok: true,
    });
    expect(await session.decide(problemIn(session), 'fix')).toEqual({
      ok: true,
    });

    const record = await host.review.storage.read(protocolId);
    expect(record.review?.findings[0]).toMatchObject({
      finding: { explanation: TITLE_FINDING.explanation },
      decision: 'fix',
    });
    // Everything that the host was given to save: the fix, and nothing about
    // the review that it came from.
    expect(host.operations.map(({ type }) => type)).toEqual([
      'replaceProtocol',
    ]);
    const given = JSON.stringify(host.operations);
    expect(given).toContain('Welcome to our study');
    expect(given).not.toContain(TITLE_FINDING.explanation);
    expect(given).not.toContain(OWN_MODEL_SETTINGS.apiKey);
  });

  it('is not written by a researcher who may only read the protocol', async () => {
    const { service, requests } = hostedService();
    const { host, session } = await openWith({
      access: { state: 'readOnly', reason: { kind: 'ownOtherTab' } },
      review: {
        hosted: service,
        settings: { writer: 'anthropic', ownModel: null },
      },
    });
    const write = vi.spyOn(host.review.storage, 'write');
    expect(await session.start()).toEqual({ status: 'notEditing' });
    await session.setShareReviews(true);
    expect(requests).toEqual([]);
    expect(write).not.toHaveBeenCalled();
  });
});

describe('a host with no service and no feedback', () => {
  it('has only the researcher’s own model write reviews, whatever the browser remembers', async () => {
    const { session } = await openWith({
      review: { settings: { writer: 'openai', ownModel: null } },
    });
    expect(session.getSnapshot()).toMatchObject({
      providers: [],
      writer: OWN_MODEL,
      reviewsPerHour: 0,
    });
    expect(await session.start()).toEqual({
      status: 'refused',
      reason: 'missing_own_model',
    });
  });

  it('takes no comment', async () => {
    ownModelAnswers();
    const { session } = await openWith({
      review: { settings: { writer: OWN_MODEL, ownModel: OWN_MODEL_SETTINGS } },
    });
    await session.start();
    expect(await session.comment('Too long.')).toBe('refused');
    expect(session.getSnapshot().comment).toBe('');
  });

  it('never asks a service to share a review when no feedback is taken', async () => {
    const { service, requests } = hostedService();
    const settings = { writer: 'anthropic', ownModel: null } as const;
    const record = { shareReviews: true, review: null };
    const without = await openWith({
      review: { hosted: service, settings, record },
    });
    await without.session.start();
    // The control: the same choice, for a host that takes feedback.
    const withFeedback = await openWith({
      review: { hosted: service, settings, record, feedback: FEEDBACK },
    });
    await withFeedback.session.start();
    expect(requests.map(({ share }) => share)).toEqual([false, true]);
  });
});

describe('a fix', () => {
  const reviewed = async (
    adaptStorage = (storage: EditorReviewStorage) => storage,
  ) => {
    ownModelAnswers();
    const memory = createMemoryEditorHost({
      protocol: makeProtocol(),
      review: { settings: { writer: OWN_MODEL, ownModel: OWN_MODEL_SETTINGS } },
    });
    const { review } = memory;
    const host = {
      ...memory,
      review: { ...review, storage: adaptStorage(review.storage) },
    };
    const session = await open(host);
    await session.start();
    await fixIsChecked(session);
    return { host, session };
  };

  it('is one operation, which the host’s Undo takes back', async () => {
    const { host, session } = await reviewed();
    expect(await session.decide(problemIn(session), 'fix')).toEqual({
      ok: true,
    });
    expect(labelIn(host)).toBe('Welcome to our study');
    expect(session.getSnapshot().findings[0]).toMatchObject({
      status: 'fixed',
      canUndo: true,
    });
    await host.history.undo();
    expect(labelIn(host)).toBe('Welcome');
    expect(session.getSnapshot().findings[0]?.status).toBe('undecided');
  });

  it('is offered again when the host’s Undo takes it back at once', async () => {
    const { host, session } = await reviewed();
    await session.decide(problemIn(session), 'fix');
    // The check that follows the fix is ending when the protocol changes.
    void host.history.undo();
    await fixIsChecked(session);
    expect(session.getSnapshot().findings[0]?.canFix).toBe(true);
  });

  it('is planned again over a protocol that changed before it was saved, and keeps that change', async () => {
    const { host, session } = await reviewed();
    const { edit } = host;
    const attempts: string[] = [];
    // Somebody's change arrives between the plan and the save, once.
    vi.spyOn(host, 'edit').mockImplementation(async (operation) => {
      if (operation.type === 'replaceProtocol' && attempts.length === 0) {
        await edit({ type: 'setDetails', name: 'Renamed meanwhile' });
      }
      const outcome = await edit(operation);
      attempts.push(outcome.status);
      return outcome;
    });
    expect(await session.decide(problemIn(session), 'fix')).toEqual({
      ok: true,
    });
    expect(attempts).toEqual(['refused', 'saved']);
    expect(host.protocol.getSnapshot().protocol.name).toBe('Renamed meanwhile');
    expect(labelIn(host)).toBe('Welcome to our study');
  });

  it('is not made once the change that arrived is to what it edits', async () => {
    const { host, session } = await reviewed();
    const { edit } = host;
    let changed = false;
    vi.spyOn(host, 'edit').mockImplementation(async (operation) => {
      if (operation.type === 'replaceProtocol' && !changed) {
        changed = true;
        const { protocol, revision } = host.protocol.getSnapshot();
        await edit({
          type: 'replaceProtocol',
          base: revision,
          protocol: {
            ...protocol,
            stages: protocol.stages.map((stage, index) =>
              index === 0 ? { ...stage, label: 'Good morning' } : stage,
            ),
          },
        });
      }
      return await edit(operation);
    });
    expect(await session.decide(problemIn(session), 'fix')).toEqual({
      ok: false,
      reason: 'changed',
    });
    expect(labelIn(host)).toBe('Good morning');
    expect(session.getSnapshot().findings[0]).toMatchObject({
      status: 'undecided',
      availability: 'changed',
    });
  });

  it('can be undone when the host answers with a copy of the protocol', async () => {
    const { host, session } = await reviewed();
    const { edit } = host;
    vi.spyOn(host, 'edit').mockImplementation(async (operation) => {
      const outcome = await edit(operation);
      return outcome.status === 'saved'
        ? { ...outcome, protocol: structuredClone(outcome.protocol) }
        : outcome;
    });
    expect(await session.decide(problemIn(session), 'fix')).toEqual({
      ok: true,
    });
    await vi.waitFor(() =>
      expect(session.getSnapshot().findings[0]).toMatchObject({
        status: 'fixed',
        canUndo: true,
      }),
    );
    expect(await session.undoFix(problemIn(session))).toEqual({ ok: true });
    expect(labelIn(host)).toBe('Welcome');
  });

  it('is kept in the record when the session is disposed of while the host saves it', async () => {
    const { host, session } = await reviewed();
    const { protocolId } = host.protocol.getSnapshot();
    const { edit } = host;
    const reachedHost = Promise.withResolvers<void>();
    const hostSaves = Promise.withResolvers<void>();
    vi.spyOn(host, 'edit').mockImplementation(async (operation) => {
      reachedHost.resolve();
      await hostSaves.promise;
      return await edit(operation);
    });
    const deciding = session.decide(problemIn(session), 'fix');
    await reachedHost.promise;
    session.dispose();
    hostSaves.resolve();
    expect(await deciding).toEqual({ ok: true });

    expect(labelIn(host)).toBe('Welcome to our study');
    const record = await host.review.storage.read(protocolId);
    expect(record.review?.findings[0]?.decision).toBe('fix');
    // Whoever opens the protocol next sees the fix, and can take it back.
    const reopened = await open(host);
    await vi.waitFor(() =>
      expect(reopened.getSnapshot().findings[0]).toMatchObject({
        status: 'fixed',
        canUndo: true,
      }),
    );
  });

  /** Decides on the fix, and does `meanwhile` while the host saves it. */
  const fixedWhile = async (
    { host, session }: Awaited<ReturnType<typeof reviewed>>,
    meanwhile: () => Promise<void> | void,
  ) => {
    const { edit } = host;
    vi.spyOn(host, 'edit').mockImplementation(async (operation) => {
      await meanwhile();
      return await edit(operation);
    });
    return await session.decide(problemIn(session), 'fix');
  };

  it('does not replace the record of a newer review once the session is disposed of', async () => {
    const opened = await reviewed();
    const { host, session } = opened;
    const { storage } = host.review;
    const { protocolId } = host.protocol.getSnapshot();
    const record = await storage.read(protocolId);
    if (record.review === null) throw new Error('There is no review');
    const newer = {
      ...record,
      review: { ...record.review, reviewId: 'a-newer-review' },
    };
    expect(
      await fixedWhile(opened, async () => {
        session.dispose();
        await storage.write(newer);
      }),
    ).toEqual({ ok: true });
    expect(await storage.read(protocolId)).toEqual(newer);
  });

  it('does not bring back a record that was cleared while the host saved it', async () => {
    let clears = 0;
    const opened = await reviewed((storage) => ({
      ...storage,
      clearCount: () => clears,
    }));
    const write = vi.spyOn(opened.host.review.storage, 'write');
    expect(
      await fixedWhile(opened, () => {
        clears += 1;
      }),
    ).toEqual({ ok: true });
    expect(labelIn(opened.host)).toBe('Welcome to our study');
    expect(write).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: 'failed', retryable: true }, 'failed'],
    [{ status: 'readOnly', reason: { kind: 'unavailable' } }, 'not_owned'],
  ] as const)(
    'that the host answers with %o changes nothing',
    async (outcome, reason) => {
      const { host, session } = await reviewed();
      vi.spyOn(host, 'edit').mockResolvedValue(outcome);
      expect(await session.decide(problemIn(session), 'fix')).toEqual({
        ok: false,
        reason,
      });
      expect(labelIn(host)).toBe('Welcome');
      expect(session.getSnapshot().findings[0]?.status).toBe('undecided');
    },
  );
});

describe('losing the right to edit while a review runs', () => {
  it('saves nothing, and says that the review was not kept', async () => {
    const answer = await ownModelAnswers()('');
    const answers = Promise.withResolvers<Response>();
    vi.stubGlobal('fetch', () => answers.promise);
    const memory = createMemoryEditorHost({
      protocol: makeProtocol(),
      review: { settings: { writer: OWN_MODEL, ownModel: OWN_MODEL_SETTINGS } },
    });
    let snapshot = memory.protocol.getSnapshot();
    const session = await open({
      ...memory,
      protocol: { ...memory.protocol, getSnapshot: () => snapshot },
    });
    const write = vi.spyOn(memory.review.storage, 'write');
    const run = session.start();
    await vi.waitFor(() =>
      expect(session.getSnapshot().run.status).toBe('running'),
    );
    snapshot = {
      ...snapshot,
      access: { state: 'readOnly', reason: { kind: 'leaseLost' } },
    };
    answers.resolve(answer);
    expect(await run).toEqual({ status: 'notEditing' });
    expect(write).not.toHaveBeenCalled();
    expect(session.getSnapshot()).toMatchObject({
      run: { status: 'idle' },
      summary: null,
    });
  });
});

describe('disposing of a session', () => {
  it('stops a review that is running, and saves nothing', async () => {
    const { service } = hostedService();
    let signal: AbortSignal | undefined;
    const { host, session } = await openWith({
      review: {
        hosted: {
          ...service,
          request: (_input, given) => {
            signal = given;
            return new Promise((resolve) => {
              given.addEventListener('abort', () =>
                resolve({ kind: 'aborted' }),
              );
            });
          },
        },
        settings: { writer: 'anthropic', ownModel: null },
      },
    });
    const write = vi.spyOn(host.review.storage, 'write');
    const run = session.start();
    await vi.waitFor(() => expect(signal).toBeDefined());
    expect(session.getSnapshot().run.status).toBe('running');
    session.dispose();
    expect(await run).toEqual({ status: 'cancelled' });
    expect(signal?.aborted).toBe(true);
    expect(write).not.toHaveBeenCalled();
  });
});
