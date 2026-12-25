import { Redacted } from 'effect';

import { ProtocolNotFound } from '@codaco/protocol-builder-core/contract/errors';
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
  watch: (since: string | undefined) => Promise<readonly ProtocolEvent[]>;
  listSections: () => Promise<readonly ProtocolSectionId[]>;
  /**
   * Called when a draft that was loaded is no longer stored. The feed asks for
   * the draft again if this fails.
   */
  onMissing: () => Promise<void>;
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
  let connections = 0;
  let ended = false;
  let defects = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<boolean> | undefined;
  const loaded = Promise.withResolvers<void>();
  // Whoever opens the page reports it. Until then it is not unhandled.
  loaded.promise.catch(() => undefined);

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
  const removedInGap = async (
    events: readonly ProtocolEvent[],
  ): Promise<ProtocolEvent[]> => {
    const mayBeComplete = events.some(
      (event) =>
        event.type === 'revision' && event.sectionId === SETTINGS_SECTION,
    );
    if (cursor === undefined || !mayBeComplete) return [];
    const stored = new Set(await listSections());
    const answered = new Set(
      events.map((event) => event.type === 'revision' && event.sectionId),
    );
    return Array.from(sections)
      .filter(([id]) => !stored.has(id) && !answered.has(id))
      .map(([id, { revision }]) => ({
        type: 'revision',
        sectionId: id,
        revision,
      }));
  };

  const ask = async () => {
    try {
      const events = await watch(cursor);
      apply([...(await removedInGap(events)), ...events]);
      loaded.resolve();
      defects = 0;
      return true;
    } catch (error) {
      if (!(error instanceof ProtocolNotFound)) {
        if (!isDefect(error)) return false;
        defects += 1;
        if (defects !== MAX_DEFECTS) return false;
        onDefect(error);
        if (cursor === undefined) {
          ended = true;
          loaded.reject(error);
        }
        return false;
      }
      if (cursor !== undefined) {
        try {
          await onMissing();
        } catch {
          return false;
        }
      }
      ended = true;
      loaded.reject(error);
      return false;
    }
  };

  const schedule = () => {
    clearTimeout(timer);
    if (connections > 0 && !ended) {
      timer = setTimeout(() => void poll(), intervalMs);
    }
  };

  /** Whether the server answered. A call that runs already is not repeated. */
  const poll = (): Promise<boolean> => {
    if (ended) return Promise.resolve(false);
    running ??= ask().finally(() => {
      running = undefined;
      schedule();
    });
    return running;
  };

  /** Resolves when the page has everything that is stored now. */
  const refresh = async (): Promise<void> => {
    await running;
    if ((await poll()) || ended) return;
    await new Promise((resolve) => {
      setTimeout(resolve, intervalMs);
    });
    await refresh();
  };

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
    /** Resolves when the page has the whole draft. */
    ready: loaded.promise,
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
    /** Whether the feed no longer asks for changes, because the draft is gone. */
    hasEnded: () => ended,
    /** Follows the draft until the returned function is called. */
    connect: () => {
      connections += 1;
      void poll();
      return () => {
        connections -= 1;
        schedule();
      };
    },
  };
}

export type DraftFeed = ReturnType<typeof createDraftFeed>;
