import { Effect, Redacted } from 'effect';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ProtocolNotFound } from '@codaco/protocol-builder-core/contract/errors';
import type {
  Presence,
  ProtocolEvent,
} from '@codaco/protocol-builder-core/contract/schemas';
import {
  parseSectionId,
  sectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';

import { createDraftFeed } from '../draftFeed';

const id = (value: string) => sectionId(parseSectionId(value));

const revision = (
  section: string,
  sequence: number,
  label: string | null,
  cursor?: string,
): ProtocolEvent => ({
  type: 'revision',
  sectionId: id(section),
  revision: { sequence: BigInt(sequence), contentHash: `${label}` },
  ...(label === null ? {} : { document: Redacted.make({ label }) }),
  ...(cursor === undefined ? {} : { cursor }),
});

const presence = (
  sessionId: string,
  displayName: string,
  section?: string,
): ProtocolEvent => ({
  type: 'presence',
  present: [
    {
      sessionId,
      userId: 'ada',
      displayName: Redacted.make(displayName),
      mode: 'editing',
      ...(section === undefined ? {} : { sectionId: id(section) }),
    } satisfies Presence,
  ],
});

const START = [
  revision('settings', 0, 'settings'),
  revision('stage:a', 1, 'A', '4'),
];

describe('createDraftFeed', () => {
  const watch =
    vi.fn<(since: string | undefined) => Promise<readonly ProtocolEvent[]>>();
  const listSections = vi.fn(() => Promise.resolve([id('settings')]));
  const onMissing = vi.fn(() => Promise.resolve(true));
  const onDefect = vi.fn();
  const offline = new Error('offline');
  let received: ProtocolEvent[];

  const start = () => {
    const feed = createDraftFeed({
      watch: (since) =>
        Effect.tryPromise({
          try: () => watch(since),
          catch: (error) => {
            if (error instanceof ProtocolNotFound) return error;
            throw error;
          },
        }),
      listSections: Effect.promise(listSections),
      onMissing: Effect.promise(onMissing),
      isDefect: (error) => error !== offline,
      onDefect,
      intervalMs: 3000,
    });
    feed.subscribe((events) => received.push(...events));
    return {
      ...feed,
      ready: Effect.runPromise(feed.ready),
      refresh: () => Effect.runPromise(feed.refresh),
      connect: () => {
        const following = Effect.runFork(feed.follow);
        return () => following.interruptUnsafe();
      },
    };
  };
  const labels = (feed: ReturnType<typeof start>) =>
    Array.from(feed.sections().values(), ({ document }) => document.label);

  beforeEach(() => {
    vi.useFakeTimers();
    received = [];
    watch.mockReset().mockResolvedValue([presence('ada:1', 'ada')]);
    listSections.mockClear();
    onMissing.mockClear();
    onDefect.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks at most 21 times in a minute in which nothing changes', async () => {
    const feed = start();
    const disconnect = feed.connect();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(watch.mock.calls.length).toBeLessThanOrEqual(21);
    expect(watch.mock.calls.length).toBeGreaterThan(18);
    disconnect();
  });

  it('delivers who is editing only when that changes', async () => {
    const feed = start();
    feed.connect();
    await vi.advanceTimersByTimeAsync(9_000);
    expect(received).toHaveLength(1);

    // The name is redacted, so that two names look equal to a deep comparison.
    watch.mockResolvedValue([presence('ada:1', 'countess')]);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(received).toHaveLength(2);

    watch.mockResolvedValue([presence('ada:1', 'countess', 'stage:a')]);
    await vi.advanceTimersByTimeAsync(6_000);
    expect(received).toHaveLength(3);
  });

  it('continues from the last cursor after a call that failed', async () => {
    const feed = start();
    watch.mockResolvedValueOnce(START);
    feed.connect();
    await feed.ready;
    expect(feed.cursor()).toBe('4');

    watch.mockRejectedValueOnce(new Error('offline'));
    await vi.advanceTimersByTimeAsync(3_000);
    watch.mockResolvedValueOnce([revision('stage:a', 5, 'A2', '5')]);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(watch.mock.calls.slice(0, 4)).toEqual([[undefined], ['4'], ['4']]);
    expect(labels(feed)).toEqual(['settings', 'A2']);
  });

  it('loads the draft again on its own when the first call fails', async () => {
    watch.mockRejectedValueOnce(new Error('offline'));
    const feed = start();
    feed.connect();
    watch.mockResolvedValueOnce(START);
    await vi.advanceTimersByTimeAsync(3_000);
    await feed.ready;
    expect(labels(feed)).toEqual(['settings', 'A']);
  });

  it('gives up the first load when the server keeps failing, and reports it once', async () => {
    const defect = new Error('The answer is malformed');
    watch.mockRejectedValue(defect);
    const feed = start();
    feed.connect();
    const ready = expect(feed.ready).rejects.toBe(defect);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(onDefect).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(12_000);
    await ready;
    expect(onDefect).toHaveBeenCalledExactlyOnceWith(defect);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(watch).toHaveBeenCalledTimes(5);
  });

  it('keeps loading while the server cannot be reached', async () => {
    watch.mockRejectedValue(offline);
    const feed = start();
    feed.connect();
    await vi.advanceTimersByTimeAsync(60_000);
    watch.mockResolvedValueOnce(START);
    await vi.advanceTimersByTimeAsync(3_000);
    await feed.ready;
    expect(onDefect).not.toHaveBeenCalled();
  });

  it('has one loop after a page connected twice, and none after it left', async () => {
    const feed = start();
    const first = feed.connect();
    first();
    const second = feed.connect();
    await vi.advanceTimersByTimeAsync(12_000);
    expect(watch).toHaveBeenCalledTimes(5);
    second();
    await vi.advanceTimersByTimeAsync(12_000);
    expect(watch).toHaveBeenCalledTimes(5);
  });

  it('begins the interval again after a call that something else made', async () => {
    const feed = start();
    feed.connect();
    await vi.advanceTimersByTimeAsync(2_000);
    await Effect.runPromise(feed.poll);
    expect(watch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2_900);
    expect(watch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(200);
    expect(watch).toHaveBeenCalledTimes(3);
  });

  it('makes each call once for two pages, and finishes it after they left', async () => {
    let answer: (events: ProtocolEvent[]) => void = () => undefined;
    watch.mockImplementationOnce(
      () => new Promise((resolve) => (answer = resolve)),
    );
    const feed = start();
    const first = feed.connect();
    const second = feed.connect();
    first();
    second();
    answer(START);
    await feed.ready;
    expect(labels(feed)).toEqual(['settings', 'A']);

    const leaveFirst = feed.connect();
    const leaveSecond = feed.connect();
    await vi.advanceTimersByTimeAsync(6_100);
    expect(watch).toHaveBeenCalledTimes(4);
    leaveFirst();
    await vi.advanceTimersByTimeAsync(6_000);
    expect(watch).toHaveBeenCalledTimes(6);
    leaveSecond();
    await vi.advanceTimersByTimeAsync(12_000);
    expect(watch).toHaveBeenCalledTimes(6);
  });

  it('removes what an answer after a gap no longer has', async () => {
    const feed = start();
    watch.mockResolvedValueOnce(START);
    feed.connect();
    await feed.ready;
    expect(listSections).not.toHaveBeenCalled();

    received = [];
    watch.mockResolvedValueOnce([revision('settings', 9, 'new', '900')]);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(labels(feed)).toEqual(['new']);
    expect(received).toContainEqual(
      expect.objectContaining({ type: 'revision', sectionId: 'stage:a' }),
    );
  });

  it('refreshes with a call that began after the refresh was asked for', async () => {
    const feed = start();
    watch.mockResolvedValueOnce(START);
    feed.connect();
    await feed.ready;

    let answerOld: (events: ProtocolEvent[]) => void = () => undefined;
    watch.mockImplementationOnce(
      () => new Promise((resolve) => (answerOld = resolve)),
    );
    await vi.advanceTimersByTimeAsync(3_000);
    const refreshed = feed.refresh();
    watch.mockResolvedValueOnce([revision('stage:a', 5, 'A2', '5')]);
    answerOld([]);
    await refreshed;
    expect(labels(feed)).toEqual(['settings', 'A2']);
  });

  it('stops when the protocol has no draft any more', async () => {
    const feed = start();
    watch.mockResolvedValueOnce(START);
    feed.connect();
    await feed.ready;
    watch.mockRejectedValue(new ProtocolNotFound({ protocolId: 'study' }));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(watch).toHaveBeenCalledTimes(2);
    expect(onMissing).toHaveBeenCalledOnce();
    await feed.refresh();
    expect(watch).toHaveBeenCalledTimes(2);
  });

  it('asks again while nobody could be told that the draft is gone', async () => {
    const feed = start();
    watch.mockResolvedValueOnce(START);
    feed.connect();
    await feed.ready;
    watch.mockRejectedValue(new ProtocolNotFound({ protocolId: 'study' }));
    onMissing.mockResolvedValueOnce(false);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(onMissing).toHaveBeenCalledTimes(2);
    expect(watch).toHaveBeenCalledTimes(3);
  });

  it('says that a protocol without a draft cannot be opened', async () => {
    watch.mockRejectedValue(new ProtocolNotFound({ protocolId: 'study' }));
    const feed = start();
    const opened = expect(feed.ready).rejects.toThrow('no such protocol');
    feed.connect();
    await opened;
    expect(onMissing).not.toHaveBeenCalled();
  });
});
