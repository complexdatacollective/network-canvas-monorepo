import { Cause, Deferred, Effect, Exit, Redacted, Schedule } from 'effect';

import {
  type ProtocolError,
  ProtocolNotFound,
} from '@codaco/protocol-builder-core/contract/errors';
import type {
  Presence,
  ProtocolEvent,
  Revision,
} from '@codaco/protocol-builder-core/contract/schemas';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { SETTINGS_SECTION } from '@codaco/protocol-builder-core/sections/protocol-sections';
import type { ProtocolSectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

type FeedSection = Readonly<{ document: SectionDoc; revision: Revision }>;

type DraftFeedOptions = Readonly<{
  /** Everything after `since`, or the whole draft without it. */
  watch: (
    since: string | undefined,
  ) => Effect.Effect<readonly ProtocolEvent[], typeof ProtocolError.Type>;
  listSections: Effect.Effect<
    readonly ProtocolSectionId[],
    typeof ProtocolError.Type
  >;
  /**
   * Runs when a draft that was loaded is no longer stored. The feed asks for
   * the draft again if this returns false.
   */
  onMissing: Effect.Effect<boolean>;
  /** Whether an error is more than a lost connection or a missing sign-in. */
  isDefect: (error: unknown) => boolean;
  /** Called once when the server fails several times one after another. */
  onDefect: (error: unknown) => void;
  intervalMs: number;
}>;

// `isEqual` cannot compare these: every redacted name is equal to every other.
const presenceKey = (present: readonly Presence[]) =>
  JSON.stringify(
    present.map((one) => [
      one.sessionId,
      one.userId,
      Redacted.value(one.displayName),
      one.mode,
      one.sectionId,
    ]),
  );

/** How often the server may fail in succession before the feed reports it. */
const MAX_DEFECTS = 5;

/**
 * The stored draft, as this page knows it. It asks the server for changes once
 * in every interval, and applies an answer only when all of it has arrived.
 */
export function createDraftFeed({
  watch,
  listSections,
  onMissing,
  isDefect,
  onDefect,
  intervalMs,
}: DraftFeedOptions) {
  const listeners = new Set<(events: readonly ProtocolEvent[]) => void>();
  const sections = new Map<ProtocolSectionId, FeedSection>();
  const removed = new Map<ProtocolSectionId, Revision>();
  let present: Extract<ProtocolEvent, { type: 'presence' }> | undefined;
  let cursor: string | undefined;
  let ended = false;
  let defects = 0;
  let running: Deferred.Deferred<boolean> | undefined;
  /** When the last call was over, on a clock that is never set back. */
  let lastCallAt = 0;
  const loaded = Deferred.makeUnsafe<void, unknown>();

  const apply = (events: readonly ProtocolEvent[]) => {
    const news = events.filter((event) => {
      if (event.type === 'lock') return false;
      if (event.type === 'revision') return true;
      const changed =
        present === undefined ||
        presenceKey(present.present) !== presenceKey(event.present);
      if (changed) present = event;
      return changed;
    });
    for (const event of news) {
      if (event.type !== 'revision') continue;
      if (event.document === undefined) {
        sections.delete(event.sectionId);
        removed.set(event.sectionId, event.revision);
      } else {
        removed.delete(event.sectionId);
        sections.set(event.sectionId, {
          document: Redacted.value(event.document),
          revision: event.revision,
        });
      }
      cursor = event.cursor ?? cursor;
    }
    if (news.length === 0) return;
    for (const listener of Array.from(listeners)) listener(news);
  };

  /** The sections that a complete answer leaves out without saying so. */
  const removedInGap = Effect.fnUntraced(function* (
    events: readonly ProtocolEvent[],
  ) {
    const mayBeComplete = events.some(
      (event) =>
        event.type === 'revision' && event.sectionId === SETTINGS_SECTION,
    );
    if (cursor === undefined || !mayBeComplete) return [];
    const stored = new Set(yield* listSections);
    const answered = new Set(
      events.map((event) => event.type === 'revision' && event.sectionId),
    );
    return Array.from(sections)
      .filter(([id]) => !stored.has(id) && !answered.has(id))
      .map(([id, { revision }]): ProtocolEvent => ({
        type: 'revision',
        sectionId: id,
        revision,
      }));
  });

  const end = (error: unknown) => {
    ended = true;
    Deferred.doneUnsafe(loaded, Exit.fail(error));
  };

  const failed = Effect.fnUntraced(function* (error: unknown) {
    if (error instanceof ProtocolNotFound) {
      if (cursor === undefined || (yield* onMissing)) end(error);
      return;
    }
    if (!isDefect(error)) return;
    defects += 1;
    if (defects !== MAX_DEFECTS) return;
    onDefect(error);
    if (cursor === undefined) end(error);
  });

  const ask = Effect.gen(function* () {
    const events = yield* watch(cursor);
    apply([...(yield* removedInGap(events)), ...events]);
    Deferred.doneUnsafe(loaded, Exit.void);
    defects = 0;
    return true;
  }).pipe(
    Effect.catchCause((cause) => Effect.as(failed(Cause.squash(cause)), false)),
  );

  /**
   * Whether the server answered. A call that runs already is not repeated, and
   * a call goes on when whoever waits for it stops waiting.
   */
  const poll = Effect.suspend(() => {
    if (ended) return Effect.succeed(false);
    if (running !== undefined) return Deferred.await(running);
    const answer = Deferred.makeUnsafe<boolean>();
    running = answer;
    return ask.pipe(
      Effect.onExit((exit) =>
        Effect.sync(() => {
          running = undefined;
          lastCallAt = performance.now();
          Deferred.doneUnsafe(answer, exit);
        }),
      ),
      Effect.forkDetach({ startImmediately: true }),
      Effect.andThen(Deferred.await(answer)),
    );
  });

  /** Ends when the page has everything that is stored now. */
  const refresh = Effect.suspend(() =>
    running === undefined ? Effect.void : Deferred.await(running),
  ).pipe(
    Effect.andThen(poll),
    Effect.repeat({
      schedule: Schedule.spaced(intervalMs),
      until: (isAnswered) => isAnswered || ended,
    }),
    Effect.asVoid,
  );

  /** Whether the feed no longer asks for changes, because the draft is gone. */
  const hasEnded = () => ended;

  /**
   * Asks for changes until it is interrupted. The interval begins again after
   * every call, whoever made it.
   */
  const follow = Effect.gen(function* () {
    yield* poll;
    while (!hasEnded()) {
      const wait = lastCallAt + intervalMs - performance.now();
      yield* wait > 0 ? Effect.sleep(wait) : poll;
    }
  });

  /** Everything that the page knows, for a reader that begins to follow. */
  const replay = (): ProtocolEvent[] => [
    ...Array.from(removed, ([id, revision]) => ({
      type: 'revision' as const,
      sectionId: id,
      revision,
    })),
    ...Array.from(sections, ([id, { document, revision }]) => ({
      type: 'revision' as const,
      sectionId: id,
      revision,
      document: Redacted.make(document),
    })),
    ...(present === undefined ? [] : [present]),
  ];

  return {
    /** Ends when the page has the whole draft, or fails when it cannot. */
    ready: Deferred.await(loaded),
    sections: (): ReadonlyMap<ProtocolSectionId, FeedSection> => sections,
    /** Who is editing, as the server said it last. */
    presence: () => present?.present ?? [],
    replay,
    cursor: () => cursor ?? '0',
    subscribe: (listener: (events: readonly ProtocolEvent[]) => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    poll,
    refresh,
    hasEnded,
    follow,
  };
}

export type DraftFeed = ReturnType<typeof createDraftFeed>;
