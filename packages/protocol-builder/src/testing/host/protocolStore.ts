import { Redacted } from 'effect';

import type {
  AttributeSubject,
  Presence,
  ProtocolEvent,
  ReadOnlyReason,
  Revision,
} from '@codaco/protocol-builder-core/contract/schemas';
import type { ProtocolOperation } from '@codaco/protocol-builder-core/operations/types';
import {
  planDeleteEntityType,
  planDeleteLayout,
  planDeleteVariable,
  planSetEdgeTypeDirection,
} from '@codaco/protocol-builder-core/planning/codebookPlans';
import {
  planCommitResources,
  planOperation,
} from '@codaco/protocol-builder-core/planning/operationPlans';
import {
  planCreate,
  planDeleteStage,
  planSubmit,
  type CreateRequest,
  type SubmitRequest,
} from '@codaco/protocol-builder-core/planning/sectionPlans';
import type {
  Blocked,
  InvalidSection,
  NotFound,
  PlanContext,
  PlannedWrites,
  Referenced,
  SectionWrite,
} from '@codaco/protocol-builder-core/planning/types';
import { unlessBlocked } from '@codaco/protocol-builder-core/planning/unlessBlocked';
import {
  contentHash,
  type SectionDoc,
} from '@codaco/protocol-builder-core/sections/apply';
import type { EdgeTypeDirectionChange } from '@codaco/protocol-builder-core/sections/edge-type-direction';
import { SETTINGS_SECTION } from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  parseSectionId,
  sectionId,
  type ProtocolSectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';

import { EventQueue } from './eventQueue.ts';

export type HostPrincipal = Readonly<{
  sessionId: string;
  userId: string;
  displayName: string;
}>;

export type SectionAtRevision = Readonly<{
  document: SectionDoc;
  revision: Revision;
}>;

export type LoggedEvent = Readonly<{ cursor: string; event: ProtocolEvent }>;

type StoredEvent =
  | Exclude<ProtocolEvent, Readonly<{ type: 'revision' }>>
  | (Omit<Extract<ProtocolEvent, Readonly<{ type: 'revision' }>>, 'document'> &
      Readonly<{ document?: SectionDoc }>);

type StoredEntry = Readonly<{ cursor: string; event: StoredEvent }>;

type SentSection = Readonly<{
  document: Redacted.Redacted<SectionDoc>;
  revision: Revision;
}>;

export type AcquireOutcome =
  | Readonly<{ lock: 'held' } & SentSection>
  | Readonly<
      {
        lock: 'readOnly';
        holder: Presence;
        reason: ReadOnlyReason;
      } & SentSection
    >;

type SubmitOutcome =
  | Readonly<{ status: 'written'; revision: Revision }>
  | Readonly<{ status: 'notLockHolder'; holder?: Presence }>
  | NotFound
  | Blocked
  | InvalidSection;

type CreateOutcome =
  | Readonly<{
      status: 'created';
      sectionId: ProtocolSectionId;
      revision: Revision;
    }>
  | Readonly<{ status: 'exists'; sectionId: ProtocolSectionId }>
  | Blocked
  | InvalidSection;

type Applied = Readonly<{
  status: 'applied';
  revision: Revision;
  changedSections: ProtocolSectionId[];
}>;

export type RefactorOutcome = Applied | Blocked | NotFound | Referenced;

type HistoryState = Readonly<{ canUndo: boolean; canRedo: boolean }>;

type HistoryOutcome =
  | (HistoryState &
      Readonly<{
        status: 'done';
        applied: boolean;
        changedSections: ProtocolSectionId[];
      }>)
  | Blocked;

/** One write, as the sections it changed read before it and after it. */
type Step = Readonly<{
  before: readonly SectionWrite[];
  after: readonly SectionWrite[];
}>;

type History = Readonly<{
  userId: string | undefined;
  undo: readonly Step[];
  redo: readonly Step[];
}>;

const NO_HISTORY: History = { userId: undefined, undo: [], redo: [] };

class SectionNotFoundError extends Error {
  readonly sectionId: ProtocolSectionId;
  constructor(id: ProtocolSectionId) {
    super(`no such section: ${id}`);
    this.sectionId = id;
  }
}

/**
 * The whole host, in memory: sections at revisions, one lock per section, the
 * presence of everyone in the protocol, and one event log every watcher reads
 * from a cursor.
 */
export class InMemoryProtocolStore {
  readonly #sections = new Map<ProtocolSectionId, SectionAtRevision>();
  readonly #locks = new Map<ProtocolSectionId, HostPrincipal>();
  readonly #presence = new Map<string, Presence>();
  readonly #log: StoredEntry[] = [];
  readonly #watchers = new Set<EventQueue<StoredEntry>>();
  readonly #writeListeners = new Set<() => void>();
  readonly #nextId: () => string;
  /** The writes of one person since anybody else last wrote. */
  #history: History = NO_HISTORY;
  #sequence = 0n;
  #cursor = 0;

  constructor(
    sections: Readonly<Record<string, SectionDoc>>,
    nextId: () => string,
  ) {
    this.#nextId = nextId;
    for (const [id, document] of Object.entries(sections)) {
      // Copied for the reason `read` gives: the seed is the caller's object,
      // and a caller that kept it and changed it would otherwise change the
      // protocol with no lock check, no revision and no event.
      const stored = structuredClone(document);
      this.#sections.set(sectionId(parseSectionId(id)), {
        document: stored,
        revision: { sequence: 0n, contentHash: contentHash(stored) },
      });
    }
  }

  /**
   * Calls `listener` after every write, once all the sections of the write are
   * stored, so that a listener never reads half of one.
   */
  subscribe(listener: () => void): () => void {
    this.#writeListeners.add(listener);
    return () => {
      this.#writeListeners.delete(listener);
    };
  }

  sectionIds(): ProtocolSectionId[] {
    return [...this.#sections.keys()];
  }

  has(id: ProtocolSectionId): boolean {
    return this.#sections.has(id);
  }

  /**
   * A section, at the revision it currently holds.
   *
   * The document is a copy: an in-process client shares this process's memory
   * with the store, and a caller that kept a document and changed it would
   * otherwise change the protocol itself — with no lock check, no revision,
   * no event and a content hash that no longer describes it. A host over a
   * wire gets that isolation from serialising; this one has to make it.
   */
  read(id: ProtocolSectionId): SectionAtRevision {
    const state = this.#sections.get(id);
    if (state === undefined) throw new SectionNotFoundError(id);
    return {
      document: structuredClone(state.document),
      revision: state.revision,
    };
  }

  /**
   * Who holds this section, whether or not they are watching the protocol.
   *
   * A lock outlives the stream that reported it, so the presence map can have
   * nothing for its owner; the lock itself still names the session that took
   * it, and a read-only editor has to be told who has it either way.
   */
  holderOf(id: ProtocolSectionId): Presence | undefined {
    const owner = this.#locks.get(id);
    if (owner === undefined) return undefined;
    return (
      this.#presence.get(owner.sessionId) ??
      this.#presenceOf(owner, 'editing', id)
    );
  }

  acquire(id: ProtocolSectionId, principal: HostPrincipal): AcquireOutcome {
    const state = this.read(id);
    const owner = this.#locks.get(id);
    if (owner !== undefined && owner.sessionId !== principal.sessionId) {
      const holder = this.holderOf(id);
      if (holder === undefined) throw new Error(`no holder for locked ${id}`);
      return {
        lock: 'readOnly',
        ...sent(state),
        holder,
        reason:
          owner.userId === principal.userId
            ? { kind: 'ownOtherTab' }
            : { kind: 'person', displayName: Redacted.make(owner.displayName) },
      };
    }
    this.#locks.set(id, principal);
    this.#setPresence(principal, 'editing', id);
    this.#publish({
      type: 'lock',
      sectionId: id,
      holder: this.#presence.get(principal.sessionId),
    });
    this.#publishPresence();
    return { lock: 'held', ...sent(state) };
  }

  release(id: ProtocolSectionId, principal: HostPrincipal): void {
    const owner = this.#locks.get(id);
    if (owner === undefined || owner.sessionId !== principal.sessionId) return;
    this.#locks.delete(id);
    this.#presenceFollowsLocks(principal);
    this.#publish({ type: 'lock', sectionId: id });
    this.#publishPresence();
  }

  /** Writes a section, and all that comes with it, as one revision. */
  submit(request: SubmitRequest, principal: HostPrincipal): SubmitOutcome {
    const plan = planSubmit(this.#planFor(principal), request);
    if (plan.status === 'notLockHolder') {
      return { ...plan, holder: this.holderOf(request.sectionId) };
    }
    if (plan.status !== 'ok') return plan;
    const previous = this.read(request.sectionId).revision;
    const { sequence } = this.#commit(plan.writes, principal);
    return {
      status: 'written',
      // The interview's section is removed by a write that leaves it empty
      // (see `Submit`).
      revision: this.#sections.get(request.sectionId)?.revision ?? {
        ...previous,
        sequence,
      },
    };
  }

  /** Creates a section, and all that comes with it, as one revision. */
  create(
    request: Omit<CreateRequest, 'nextId'>,
    principal: HostPrincipal,
  ): CreateOutcome {
    const plan = planCreate(this.#planFor(principal), {
      ...request,
      nextId: this.#nextId,
    });
    if (plan.status !== 'ok') return plan;
    this.#commit(plan.writes, principal);
    return {
      status: 'created',
      sectionId: plan.sectionId,
      revision: this.read(plan.sectionId).revision,
    };
  }

  deleteStage(stageId: string, principal: HostPrincipal): RefactorOutcome {
    return this.#applied(
      planDeleteStage(this.#planFor(principal), stageId),
      principal,
    );
  }

  deleteLayout(layoutId: string, principal: HostPrincipal): RefactorOutcome {
    return this.#applied(
      planDeleteLayout(this.#planFor(principal), layoutId),
      principal,
    );
  }

  deleteVariable(
    subject: AttributeSubject,
    variableId: string,
    principal: HostPrincipal,
  ): RefactorOutcome {
    return this.#applied(
      planDeleteVariable(this.#planFor(principal), subject, variableId),
      principal,
    );
  }

  deleteEntityType(
    entity: 'node' | 'edge',
    typeId: string,
    principal: HostPrincipal,
  ): RefactorOutcome {
    return this.#applied(
      planDeleteEntityType(this.#planFor(principal), entity, typeId),
      principal,
    );
  }

  setEdgeTypeDirection(
    change: EdgeTypeDirectionChange,
    principal: HostPrincipal,
  ) {
    return this.#applied(
      planSetEdgeTypeDirection(this.#planFor(principal), change),
      principal,
    );
  }

  /** The state of the protocol that `replaceProtocol` names as its base. */
  revision(): string {
    return String(this.#sequence);
  }

  applyOperation(operation: ProtocolOperation, principal: HostPrincipal) {
    return this.#applied(
      planOperation(this.#planFor(principal), operation, this.revision()),
      principal,
    );
  }

  commitResources(
    assetEntries: Readonly<Record<string, unknown>>,
    principal: HostPrincipal,
  ) {
    return this.#applied(
      planCommitResources(this.#planFor(principal), assetEntries),
      principal,
    );
  }

  /**
   * What this person can undo and redo: their own writes, and only those made
   * since anybody else wrote.
   */
  historyState(principal: HostPrincipal): HistoryState {
    const { userId, undo, redo } = this.#history;
    const own = userId === principal.userId;
    return {
      canUndo: own && undo.length > 0,
      canRedo: own && redo.length > 0,
    };
  }

  undo(principal: HostPrincipal): HistoryOutcome {
    const step = this.historyState(principal).canUndo
      ? this.#history.undo.at(-1)
      : undefined;
    return this.#move(principal, step?.before, () => {
      const { userId, undo, redo } = this.#history;
      this.#history = {
        userId,
        undo: undo.slice(0, -1),
        redo: [...redo, ...undo.slice(-1)],
      };
    });
  }

  redo(principal: HostPrincipal): HistoryOutcome {
    const step = this.historyState(principal).canRedo
      ? this.#history.redo.at(-1)
      : undefined;
    return this.#move(principal, step?.after, () => {
      const { userId, undo, redo } = this.#history;
      this.#history = {
        userId,
        undo: [...undo, ...redo.slice(-1)],
        redo: redo.slice(0, -1),
      };
    });
  }

  /**
   * Writes a section as another editor's revision, without going through a
   * lock.
   *
   * The collaborator-edit seam a test needs and the contract deliberately does
   * not offer: `submit` requires the lock, and a test setting up "somebody else
   * has already changed the codebook" is describing a write that happened
   * before this editor opened rather than one it is racing. A section the
   * protocol does not hold yet is added; `undefined` removes one.
   */
  applyAsCollaborator(
    id: ProtocolSectionId,
    document: SectionDoc | undefined,
  ): Revision {
    return this.#writeAll([[id, document]]);
  }

  /**
   * Replaces the whole protocol in one revision, writing only the sections
   * that differ. Locks are not asked, as Architect does not ask them for a
   * change to the whole protocol.
   */
  replaceSections(next: ReadonlyMap<ProtocolSectionId, SectionDoc>): void {
    const changed = [...next].filter(
      ([id, document]) =>
        this.#sections.get(id)?.revision.contentHash !== contentHash(document),
    );
    const removed = this.sectionIds().filter((id) => !next.has(id));
    if (changed.length === 0 && removed.length === 0) return;
    this.#writeAll([
      ...changed,
      ...removed.map((id) => [id, undefined] as const),
    ]);
  }

  /**
   * Takes a lease back without telling anybody, as an expiry does.
   *
   * The one way a section stops being held that publishes no lock event.
   * A host that renews a lease for as long as the tab is open treats a renewal
   * that the storage answers "no such row" to as a lease that ran out: an
   * acquire that TOOK it publishes its own event, and an expiry nobody took has
   * none to publish.
   * The holder learns of it from the refusal its next save comes back with.
   */
  expireLease(id: ProtocolSectionId): void {
    const owner = this.#locks.get(id);
    if (owner === undefined) return;
    this.#locks.delete(id);
    this.#presenceFollowsLocks(owner);
  }

  /**
   * Ends every open `watchProtocol` stream, as a dropped connection does.
   *
   * Events published after this reach nobody, so a test can write a revision
   * into the gap and see whether resuming from a cursor delivers it.
   */
  disconnectWatchers(): void {
    for (const watcher of this.#watchers) watcher.close();
  }

  async *watch(
    principal: HostPrincipal,
    since: string | undefined,
    signal?: AbortSignal,
  ): AsyncGenerator<LoggedEvent> {
    const queue = new EventQueue<StoredEntry>();
    const stop = () => queue.close();
    signal?.addEventListener('abort', stop, { once: true });
    // Subscribed before the backlog is taken, so an event published between
    // the two is queued rather than lost; the cursor check below drops the
    // overlap.
    this.#watchers.add(queue);
    const backlog = this.#eventsAfter(since);
    let last = backlog.at(-1)?.cursor ?? since;
    // A lock outlives the stream that reported it, so a principal rejoining
    // after a drop is still editing what it holds: saying "viewing" here would
    // tell every read-only editor of that section that nobody is in it.
    this.#presenceFollowsLocks(principal);
    this.#publishPresence();
    try {
      // Every reader gets its own copy of an event, for the reason `read`
      // gives: in process, the document on it is the store's own.
      for (const entry of backlog) yield copyOf(entry);
      for await (const entry of queue) {
        if (last !== undefined && Number(entry.cursor) <= Number(last))
          continue;
        last = entry.cursor;
        yield copyOf(entry);
      }
    } finally {
      signal?.removeEventListener('abort', stop);
      this.#watchers.delete(queue);
      queue.close();
      this.#departed(principal);
    }
  }

  /** The stored documents and this caller's locks, for core's planning. */
  #planFor(principal: HostPrincipal): PlanContext {
    return {
      documents: Object.fromEntries(
        [...this.#sections].map(([id, { document }]) => [id, document]),
      ),
      access: {
        callerHolds: (id) =>
          this.#locks.get(id)?.sessionId === principal.sessionId,
        blockedBy: (ids, owned) =>
          ids.flatMap((id) => {
            const owner = this.#locks.get(id);
            return owner === undefined ||
              (owner.sessionId === principal.sessionId && owned.has(id))
              ? []
              : [{ sectionId: id, holder: this.holderOf(id) }];
          }),
      },
    };
  }

  /** Makes a plan's writes, or answers with why there are none. */
  #applied<Refusal extends Readonly<{ status: string }>>(
    plan: PlannedWrites | Refusal,
    principal: HostPrincipal,
  ): Applied | Refusal {
    if (!isPlanned(plan)) return plan;
    return {
      status: 'applied',
      revision:
        plan.writes.length === 0
          ? {
              ...this.read(SETTINGS_SECTION).revision,
              sequence: this.#sequence,
            }
          : this.#commit(plan.writes, principal),
      changedSections: plan.writes.map(([id]) => id),
    };
  }

  /** One revision that this person can undo. */
  #commit(writes: readonly SectionWrite[], principal: HostPrincipal): Revision {
    const before = new Map(
      writes.map(([id]) => [id, this.#sections.get(id)?.document] as const),
    );
    const own = this.#history.userId === principal.userId;
    const undo = own ? this.#history.undo : [];
    return this.#writeAll(writes, {
      userId: principal.userId,
      undo: [...undo, { before: [...before], after: [...new Map(writes)] }],
      redo: [],
    });
  }

  #move(
    principal: HostPrincipal,
    writes: readonly SectionWrite[] | undefined,
    moveHistory: () => void,
  ): HistoryOutcome {
    if (writes === undefined) {
      return {
        status: 'done',
        applied: false,
        changedSections: [],
        ...this.historyState(principal),
      };
    }
    const planned = unlessBlocked(this.#planFor(principal).access, writes);
    if (planned.status === 'blocked') return planned;
    moveHistory();
    this.#writeAll(writes, this.#history);
    return {
      status: 'done',
      applied: true,
      changedSections: writes.map(([id]) => id),
      ...this.historyState(principal),
    };
  }

  /** `history` is what can be undone after the write, or nothing at all. */
  #writeAll(
    writes: readonly SectionWrite[],
    history: History = NO_HISTORY,
  ): Revision {
    const sequence = this.#advance();
    let revision: Revision | undefined;
    for (const [id, document] of writes) {
      revision =
        document === undefined
          ? this.#remove(id, sequence)
          : this.#write(id, document, sequence);
    }
    if (revision === undefined) {
      throw new Error('a write must change at least one section');
    }
    this.#history = history;
    this.#written();
    return revision;
  }

  #write(
    id: ProtocolSectionId,
    document: SectionDoc,
    sequence: bigint,
  ): Revision {
    const revision: Revision = {
      sequence,
      contentHash: contentHash(document),
    };
    // The submitter's document and this store's copy are two objects, and
    // `watch` hands every reader a third: see `read`.
    const stored = structuredClone(document);
    this.#sections.set(id, { document: stored, revision });
    this.#publish({
      type: 'revision',
      sectionId: id,
      revision,
      document: stored,
    });
    return revision;
  }

  #remove(id: ProtocolSectionId, sequence: bigint): Revision {
    const previous = this.read(id);
    const revision: Revision = {
      sequence,
      contentHash: previous.revision.contentHash,
    };
    const owner = this.#locks.get(id);
    this.#sections.delete(id);
    this.#locks.delete(id);
    this.#publish({ type: 'revision', sectionId: id, revision });
    // The lock went with the section, so its holder is no longer editing it.
    if (owner !== undefined && this.#presence.has(owner.sessionId)) {
      this.#presenceFollowsLocks(owner);
      this.#publishPresence();
    }
    return revision;
  }

  #written(): void {
    for (const listener of Array.from(this.#writeListeners)) listener();
  }

  #advance(): bigint {
    this.#sequence += 1n;
    return this.#sequence;
  }

  #publish(event: StoredEvent): void {
    this.#cursor += 1;
    const entry: StoredEntry = { cursor: String(this.#cursor), event };
    this.#log.push(entry);
    for (const watcher of this.#watchers) watcher.push(entry);
  }

  #publishPresence(): void {
    this.#publish({ type: 'presence', present: [...this.#presence.values()] });
  }

  #eventsAfter(since: string | undefined): StoredEntry[] {
    if (since === undefined) return [...this.#log];
    const after = Number(since);
    return this.#log.filter((entry) => Number(entry.cursor) > after);
  }

  #presenceOf(
    principal: HostPrincipal,
    mode: Presence['mode'],
    id: ProtocolSectionId | undefined,
  ): Presence {
    return {
      sessionId: principal.sessionId,
      userId: principal.userId,
      displayName: Redacted.make(principal.displayName),
      mode,
      ...(id === undefined ? {} : { sectionId: id }),
    };
  }

  #setPresence(
    principal: HostPrincipal,
    mode: Presence['mode'],
    id: ProtocolSectionId | undefined,
  ): void {
    this.#presence.set(
      principal.sessionId,
      this.#presenceOf(principal, mode, id),
    );
  }

  /**
   * Sets the principal's presence from the locks it holds rather than from
   * whatever it was doing last: editing a section it holds, viewing when it
   * holds none.
   *
   * Presence and locks come apart wherever one outlives the other — a watch
   * stream ends and starts again, a section is deleted under its holder, one
   * of several locks is given back — and `holderOf` answers a read-only editor
   * from this map.
   */
  #presenceFollowsLocks(principal: HostPrincipal): void {
    const held = this.#heldBy(principal);
    this.#setPresence(
      principal,
      held === undefined ? 'viewing' : 'editing',
      held,
    );
  }

  /** A section this session holds, if it holds any. */
  #heldBy(principal: HostPrincipal): ProtocolSectionId | undefined {
    for (const [id, owner] of this.#locks) {
      if (owner.sessionId === principal.sessionId) return id;
    }
    return undefined;
  }

  /**
   * The principal's stream ended, so they are no longer present.
   *
   * Their locks are not touched. A dropped socket ends the stream and the
   * channel resumes on a new one, while the editor behind it never stopped
   * holding its draft: releasing here would refuse that editor's next save
   * for a reconnect it never saw. A lock ends with `releaseLock` or with the
   * session, which a host that has sessions ends itself.
   */
  #departed(principal: HostPrincipal): void {
    this.#presence.delete(principal.sessionId);
    this.#publishPresence();
  }
}

function isPlanned(plan: Readonly<{ status: string }>): plan is PlannedWrites {
  return plan.status === 'ok';
}

function sent(state: SectionAtRevision): SentSection {
  return { document: Redacted.make(state.document), revision: state.revision };
}

function copyOf(entry: StoredEntry): LoggedEvent {
  const { cursor, event } = entry;
  if (event.type === 'presence') {
    return { cursor, event: { ...event, present: [...event.present] } };
  }
  if (event.type === 'lock') return { cursor, event: { ...event } };
  const { document, ...rest } = event;
  return {
    cursor,
    event:
      document === undefined
        ? rest
        : { ...rest, document: Redacted.make(structuredClone(document)) },
  };
}
