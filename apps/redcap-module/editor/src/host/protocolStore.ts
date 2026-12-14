import { Redacted } from 'effect';

import type {
  Presence,
  ProtocolEvent,
  Revision,
} from '@codaco/protocol-builder-core/contract/schemas';
import { contentHash, type SectionDoc } from '@codaco/studio-sync/apply';
import {
  sectionId,
  type ProtocolSectionId,
} from '@codaco/studio-sync/taxonomy';

export type SectionAtRevision = Readonly<{
  document: SectionDoc;
  revision: Revision;
}>;

export type LoggedEvent = Readonly<{ cursor: string; event: ProtocolEvent }>;

export type SectionWrite = readonly [ProtocolSectionId, SectionDoc | undefined];

export type CommitOutcome<R, T> =
  | Readonly<{
      status: 'written';
      result: T;
      changed: ReadonlyMap<ProtocolSectionId, Revision>;
    }>
  | Readonly<{ status: 'refused'; refusal: R }>;

export type WritePlan<R> =
  | Readonly<{ status: 'write'; writes: readonly SectionWrite[] }>
  | Readonly<{ status: 'refuse'; refusal: R }>;

export type Persist<R> = (
  documents: Readonly<Record<string, SectionDoc>>,
) => Promise<
  | Readonly<{ status: 'stored'; sequence: bigint }>
  | Readonly<{ status: 'refused'; refusal: R }>
>;

class EventQueue {
  #buffer: LoggedEvent[] = [];
  #wake: (() => void) | undefined;
  #closed = false;

  push(value: LoggedEvent): void {
    if (this.#closed) return;
    this.#buffer.push(value);
    this.#wake?.();
    this.#wake = undefined;
  }

  close(): void {
    this.#closed = true;
    this.#wake?.();
    this.#wake = undefined;
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<LoggedEvent> {
    while (true) {
      const next = this.#buffer.shift();
      if (next !== undefined) {
        yield next;
        continue;
      }
      if (this.#closed) return;
      await new Promise<void>((resolve) => {
        this.#wake = resolve;
      });
    }
  }
}

export class RedcapProtocolStore {
  readonly #sections = new Map<ProtocolSectionId, SectionAtRevision>();
  readonly #locks = new Set<ProtocolSectionId>();
  readonly #log: LoggedEvent[] = [];
  readonly #watchers = new Set<EventQueue>();
  #presence: Presence;
  #cursor = 0;
  #writes: Promise<unknown> = Promise.resolve();

  constructor(
    sections: ReadonlyMap<ProtocolSectionId, SectionDoc>,
    sequence: bigint,
    presence: Presence,
  ) {
    this.#presence = presence;
    for (const [id, document] of sections) {
      const stored = structuredClone(document);
      this.#sections.set(id, {
        document: stored,
        revision: { sequence, contentHash: contentHash(stored) },
      });
    }
  }

  sectionIds(): ProtocolSectionId[] {
    return [...this.#sections.keys()];
  }

  has(id: ProtocolSectionId): boolean {
    return this.#sections.has(id);
  }

  /** A copy: an in-process caller must not be able to change the protocol. */
  read(id: ProtocolSectionId): SectionAtRevision | undefined {
    const state = this.#sections.get(id);
    if (state === undefined) return undefined;
    return {
      document: structuredClone(state.document),
      revision: state.revision,
    };
  }

  documents(writes: readonly SectionWrite[] = []): Record<string, SectionDoc> {
    const documents: Record<string, SectionDoc> = {};
    for (const [id, state] of this.#sections)
      documents[id] = structuredClone(state.document);
    for (const [id, document] of writes) {
      if (document === undefined) delete documents[id];
      else documents[id] = document;
    }
    return documents;
  }

  isHeld(id: ProtocolSectionId): boolean {
    return this.#locks.has(id);
  }

  holderOf(id: ProtocolSectionId): Presence | undefined {
    return this.#locks.has(id) ? this.#presence : undefined;
  }

  acquire(id: ProtocolSectionId): void {
    this.#locks.add(id);
    this.#presence = { ...this.#presence, mode: 'editing', sectionId: id };
    this.#publish({ type: 'lock', sectionId: id, holder: this.#presence });
    this.#publishPresence();
  }

  release(id: ProtocolSectionId): void {
    if (!this.#locks.delete(id)) return;
    const { sectionId: _released, ...rest } = this.#presence;
    const [held] = this.#locks;
    this.#presence =
      held === undefined
        ? { ...rest, mode: 'viewing' }
        : { ...rest, mode: 'editing', sectionId: held };
    this.#publish({ type: 'lock', sectionId: id });
    this.#publishPresence();
  }

  write<R, T>(
    plan: () => WritePlan<R>,
    persist: Persist<R>,
    written: (changed: ReadonlyMap<ProtocolSectionId, Revision>) => T,
  ): Promise<CommitOutcome<R, T>> {
    const attempt = this.#writes.then(
      async (): Promise<CommitOutcome<R, T>> => {
        const planned = plan();
        if (planned.status === 'refuse')
          return { status: 'refused', refusal: planned.refusal };
        const stored = await persist(this.documents(planned.writes));
        if (stored.status === 'refused')
          return { status: 'refused', refusal: stored.refusal };
        const changed = this.#apply(planned.writes, stored.sequence);
        return { status: 'written', result: written(changed), changed };
      },
    );
    // Keeps the queue going after a failed write without an unhandled rejection.
    this.#writes = attempt.catch(() => undefined);
    return attempt;
  }

  async settled(): Promise<void> {
    let tail: Promise<unknown>;
    do {
      tail = this.#writes;
      await tail;
    } while (tail !== this.#writes);
  }

  async *watch(
    since: string | undefined,
    signal?: AbortSignal,
  ): AsyncGenerator<LoggedEvent> {
    const queue = new EventQueue();
    const stop = () => queue.close();
    signal?.addEventListener('abort', stop, { once: true });
    // Subscribe before taking the backlog so no event is lost; the cursor check drops the overlap.
    this.#watchers.add(queue);
    const backlog = this.#eventsAfter(since);
    let last = backlog.at(-1)?.cursor ?? since;
    this.#publishPresence();
    try {
      for (const entry of backlog) yield entry;
      for await (const entry of queue) {
        if (last !== undefined && Number(entry.cursor) <= Number(last))
          continue;
        last = entry.cursor;
        yield entry;
      }
    } finally {
      signal?.removeEventListener('abort', stop);
      this.#watchers.delete(queue);
      queue.close();
    }
  }

  #apply(
    writes: readonly SectionWrite[],
    sequence: bigint,
  ): ReadonlyMap<ProtocolSectionId, Revision> {
    const changed = new Map<ProtocolSectionId, Revision>();
    for (const [id, document] of writes) {
      if (document === undefined) {
        const previous = this.#sections.get(id);
        if (previous === undefined) continue;
        const revision: Revision = {
          sequence,
          contentHash: previous.revision.contentHash,
        };
        this.#sections.delete(id);
        if (this.#locks.has(id)) this.release(id);
        changed.set(id, revision);
        this.#publish({ type: 'revision', sectionId: id, revision });
        continue;
      }
      const stored = structuredClone(document);
      const revision: Revision = { sequence, contentHash: contentHash(stored) };
      this.#sections.set(id, { document: stored, revision });
      changed.set(id, revision);
      this.#publish({
        type: 'revision',
        sectionId: id,
        revision,
        document: Redacted.make(structuredClone(stored)),
      });
    }
    return changed;
  }

  #publish(event: ProtocolEvent): void {
    this.#cursor += 1;
    const cursor = String(this.#cursor);
    const entry: LoggedEvent = {
      cursor,
      event: event.type === 'presence' ? event : { ...event, cursor },
    };
    this.#log.push(entry);
    for (const watcher of this.#watchers) watcher.push(entry);
  }

  #publishPresence(): void {
    this.#publish({ type: 'presence', present: [this.#presence] });
  }

  #eventsAfter(since: string | undefined): LoggedEvent[] {
    if (since === undefined) return [...this.#log];
    const after = Number(since);
    return this.#log.filter((entry) => Number(entry.cursor) > after);
  }
}

export function stageList(order: SectionDoc | undefined): string[] {
  return Array.isArray(order?.stages)
    ? order.stages.filter((entry): entry is string => typeof entry === 'string')
    : [];
}

export function codebookSectionId(
  subject: Readonly<
    { entity: 'node' | 'edge'; type: string } | { entity: 'ego' }
  >,
): ProtocolSectionId {
  if (subject.entity === 'ego') return sectionId({ kind: 'codebookEgo' });
  return sectionId({
    kind: subject.entity === 'node' ? 'codebookNode' : 'codebookEdge',
    typeId: subject.type,
  });
}
