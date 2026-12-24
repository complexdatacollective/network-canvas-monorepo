import { Redacted } from 'effect';

import { interfaceTextWithUpdates } from '@codaco/interview/supplied-wording';
import type {
  CodebookSubject,
  Presence,
  ProtocolEvent,
  Revision,
  StageCodebookSection,
} from '@codaco/protocol-builder-core/contract/schemas';
import { retirableAssetsInSections } from '@codaco/protocol-builder-core/retired-assets';
import {
  contentHash,
  type SectionDoc,
} from '@codaco/protocol-builder-core/sections/apply';
import {
  planEdgeTypeDirection,
  type EdgeTypeDirectionChange,
} from '@codaco/protocol-builder-core/sections/edge-type-direction';
import {
  assembledProtocol,
  entityTypeReferences,
  layoutReferences,
  stageReferences,
  sweepReferences,
  variableReferences,
  type SectionReference,
} from '@codaco/protocol-builder-core/sections/references';
import {
  parseSectionId,
  sectionId,
  type ProtocolSectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  sectionShapeIssues,
  type SectionIssue,
} from '@codaco/protocol-builder-core/sections/validation';
import {
  creationIndex,
  type InterfaceTextUpdate,
  withoutRosterLayoutNamesOf,
} from '@codaco/protocol-validation';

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

export type SectionHolder = Readonly<{
  sectionId: ProtocolSectionId;
  holder?: Presence;
}>;

type SentSection = Readonly<{
  document: Redacted.Redacted<SectionDoc>;
  revision: Revision;
}>;

export type AcquireOutcome =
  | Readonly<{ lock: 'held' } & SentSection>
  | Readonly<{ lock: 'readOnly'; holder: Presence } & SentSection>;

export type SubmitOutcome =
  | Readonly<{ status: 'written'; revision: Revision }>
  | Readonly<{ status: 'notLockHolder'; holder?: Presence }>
  | Readonly<{ status: 'blocked'; blocked: SectionHolder[] }>
  | Readonly<{
      status: 'invalidShape';
      /** The section refused, when it is not the one submitted. */
      sectionId?: ProtocolSectionId;
      issues: SectionIssue[];
    }>;

export type CreateOutcome =
  | Readonly<{
      status: 'created';
      sectionId: ProtocolSectionId;
      revision: Revision;
    }>
  | Readonly<{ status: 'exists'; sectionId: ProtocolSectionId }>
  | Readonly<{ status: 'blocked'; blocked: SectionHolder[] }>
  | Readonly<{
      status: 'invalidShape';
      sectionId: ProtocolSectionId;
      issues: SectionIssue[];
    }>;

export type RefactorOutcome =
  | Readonly<{
      status: 'applied';
      revision: Revision;
      changedSections: ProtocolSectionId[];
    }>
  | Readonly<{ status: 'blocked'; blocked: SectionHolder[] }>
  | Readonly<{ status: 'notFound'; sectionId: ProtocolSectionId }>
  | Readonly<{ status: 'referenced'; remaining: SectionReference[] }>;

type SectionWrite = readonly [ProtocolSectionId, SectionDoc | undefined];

const CODEBOOK_CHANGED_MESSAGE =
  'This codebook section changed since you read it, or was created by someone else. Review it and try again.';
const ASSETS = sectionId({ kind: 'assets' });
const SETTINGS = sectionId({ kind: 'settings' });
const STAGE_ORDER = sectionId({ kind: 'stageOrder' });

export type CreatableSectionKind =
  | 'stage'
  | 'codebookNode'
  | 'codebookEdge'
  | 'codebookEgo'
  | 'codebookLayout';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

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
      return { lock: 'readOnly', ...sent(state), holder };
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

  /**
   * Writes the section, and the asset manifest entries handed with it, as one
   * revision.
   *
   * The entries are the submit's promotion: the bytes behind them are already
   * with the host, and this is where they and the section naming them become
   * a single revision. A refusal writes neither. So are the shared words a
   * stage brings in, which are written into the settings, and the deletion of
   * each retired resource that nothing names after the write.
   */
  submit(
    id: ProtocolSectionId,
    document: SectionDoc,
    principal: HostPrincipal,
    assetEntries?: Readonly<Record<string, unknown>>,
    interfaceText?: readonly InterfaceTextUpdate[],
    codebook?: readonly StageCodebookSection[],
    retire?: readonly string[],
  ): SubmitOutcome {
    this.read(id);
    const owner = this.#locks.get(id);
    if (owner === undefined || owner.sessionId !== principal.sessionId) {
      return { status: 'notLockHolder', holder: this.holderOf(id) };
    }
    const issues = sectionShapeIssues(id, document);
    if (issues.length > 0) return { status: 'invalidShape', issues };
    if (assetEntries !== undefined || retire !== undefined) {
      // The manifest is a section like any other and a promotion writes it, so
      // it is taken on the terms every cross-section write uses. An editor
      // holding it would submit its own whole manifest next, over the entry
      // this promotion added, leaving the saved section naming a resource the
      // protocol no longer has. A retirement writes it too.
      const blocked = this.#blockedBy([ASSETS], new Set([id]), principal);
      if (blocked.length > 0) return { status: 'blocked', blocked };
    }
    let settings: SectionDoc | undefined;
    if (interfaceText !== undefined) {
      // Taken on the same terms as the manifest: an editor holding the
      // settings would submit them whole next, without these words.
      const blocked = this.#blockedBy([SETTINGS], new Set([id]), principal);
      if (blocked.length > 0) return { status: 'blocked', blocked };
      settings = this.#settingsWith(interfaceText);
      const refused = sectionShapeIssues(SETTINGS, settings);
      if (refused.length > 0) {
        return { status: 'invalidShape', sectionId: SETTINGS, issues: refused };
      }
    }
    let codebookWrites: (readonly [ProtocolSectionId, SectionDoc])[] = [];
    if (codebook !== undefined) {
      const planned = this.#planCodebook(
        codebook,
        parseSectionId(id).kind === 'stage',
        principal,
      );
      if (planned.status !== 'ok') return planned;
      codebookWrites = planned.writes;
    }
    const writes: SectionWrite[] = [[id, document], ...codebookWrites];
    if (assetEntries !== undefined) {
      writes.push([ASSETS, { ...this.read(ASSETS).document, ...assetEntries }]);
    }
    const manifest = this.#withoutRetired(writes, retire);
    const sequence = this.#advance();
    const revision = this.#write(id, document, sequence);
    if (manifest !== undefined) this.#write(ASSETS, manifest, sequence);
    if (settings !== undefined) this.#write(SETTINGS, settings, sequence);
    for (const [codebookId, codebookDocument] of codebookWrites) {
      this.#write(codebookId, codebookDocument, sequence);
    }
    this.#written();
    return { status: 'written', revision };
  }

  /**
   * The manifest a write leaves: the promotion's entries merged in, less each
   * retired resource that no section names once the write is applied, or
   * `undefined` when the write does not change it.
   */
  #withoutRetired(
    writes: readonly SectionWrite[],
    retire: readonly string[] | undefined,
  ): SectionDoc | undefined {
    const documents = this.#documentsWith(writes);
    const promoted = writes.some(([writtenId]) => writtenId === ASSETS);
    const retired =
      retire === undefined ? [] : retirableAssetsInSections(documents, retire);
    if (retired.length === 0) return promoted ? documents[ASSETS] : undefined;
    const gone = new Set(retired);
    return Object.fromEntries(
      Object.entries(documents[ASSETS] ?? {}).filter(
        ([assetId]) => !gone.has(assetId),
      ),
    );
  }

  /**
   * Creates a section, registers its pointer, and writes the asset manifest
   * entries handed with it, as one revision.
   *
   * The entries are the create's promotion, and the manifest is taken on the
   * same terms as the pointer section: a create holds no lock, so an editor
   * holding the manifest blocks it, whoever they are. The shared words a stage
   * brings in are written into the settings on those terms too, and so is the
   * deletion of each retired resource that nothing names after the write.
   */
  create(
    kind: CreatableSectionKind,
    document: SectionDoc,
    position: number | undefined,
    assetEntries?: Readonly<Record<string, unknown>>,
    interfaceText?: readonly InterfaceTextUpdate[],
    codebook?: readonly StageCodebookSection[],
    principal?: HostPrincipal,
    retire?: readonly string[],
  ): CreateOutcome {
    // The stage order is the created stage's pointer section, and this write
    // registers it there. An editor holding the order has a whole-section
    // draft that does not know about the new stage, and its next submit
    // would take the pointer out while leaving the section behind — a
    // protocol `assembleProtocolSections` refuses. Held by anyone, this
    // session included, is a refusal: a create is not made under a lock, so
    // there is none it could be writing through.
    const touched = [
      ...(kind === 'stage' ? [STAGE_ORDER] : []),
      ...(assetEntries === undefined && retire === undefined ? [] : [ASSETS]),
      ...(interfaceText === undefined ? [] : [SETTINGS]),
    ];
    if (touched.length > 0) {
      const blocked = this.#blockedBy(touched, new Set<ProtocolSectionId>());
      if (blocked.length > 0) return { status: 'blocked', blocked };
    }
    // The ego codebook is the one creatable singleton: a protocol whose
    // researcher has not given the participant any attributes yet has no such
    // section, and adding the first one is what creates it.
    const id = kind === 'codebookEgo' ? undefined : this.#nextId();
    const target = createdSectionId(kind, id);
    if (this.#sections.has(target)) {
      return { status: 'exists', sectionId: target };
    }
    const created: SectionDoc =
      kind === 'stage' && id !== undefined ? { ...document, id } : document;
    const issues = sectionShapeIssues(target, created);
    if (issues.length > 0) {
      return { status: 'invalidShape', sectionId: target, issues };
    }
    const settings =
      interfaceText === undefined
        ? undefined
        : this.#settingsWith(interfaceText);
    if (settings !== undefined) {
      const refused = sectionShapeIssues(SETTINGS, settings);
      if (refused.length > 0) {
        return { status: 'invalidShape', sectionId: SETTINGS, issues: refused };
      }
    }
    let codebookWrites: (readonly [ProtocolSectionId, SectionDoc])[] = [];
    if (codebook !== undefined) {
      const planned = this.#planCodebook(codebook, kind === 'stage', principal);
      if (planned.status === 'blocked') return planned;
      if (planned.status === 'invalidShape') {
        return {
          status: 'invalidShape',
          sectionId: planned.sectionId ?? target,
          issues: planned.issues,
        };
      }
      codebookWrites = planned.writes;
    }
    const order =
      kind === 'stage' && id !== undefined
        ? this.#orderWithStage(id, created, position)
        : undefined;
    const writes: SectionWrite[] = [[target, created], ...codebookWrites];
    if (order !== undefined) writes.push([STAGE_ORDER, order]);
    if (assetEntries !== undefined) {
      writes.push([ASSETS, { ...this.read(ASSETS).document, ...assetEntries }]);
    }
    const manifest = this.#withoutRetired(writes, retire);
    const sequence = this.#advance();
    const revision = this.#write(target, created, sequence);
    if (order !== undefined) this.#write(STAGE_ORDER, order, sequence);
    if (manifest !== undefined) this.#write(ASSETS, manifest, sequence);
    if (settings !== undefined) this.#write(SETTINGS, settings, sequence);
    for (const [codebookId, codebookDocument] of codebookWrites) {
      this.#write(codebookId, codebookDocument, sequence);
    }
    this.#written();
    return { status: 'created', sectionId: target, revision };
  }

  /**
   * Removes a stage and its place in the stage order in one revision.
   *
   * Both writes or neither: a stage section the order does not name, or an
   * order naming a section that is gone, is a protocol `assembleProtocolSections`
   * refuses. Held sections block it on the terms every cross-section change
   * uses, since the deleting caller holds neither.
   *
   * A stage other stages depend on is refused, not swept. The refactors strip
   * the references they remove because a codebook dialog is the researcher
   * deciding a variable is gone; nothing here is a decision about ANOTHER
   * stage, and a sweep would silently rewrite a collaborator's skip logic — or
   * cut a NarrativePedigree from the pedigree it describes — as a side effect
   * of removing something else. So the dependants are named and the deletion
   * is the researcher's to make once they have dealt with them.
   */
  deleteStage(stageId: string, principal: HostPrincipal): RefactorOutcome {
    const target = sectionId({ kind: 'stage', stageId });
    if (!this.has(target)) return { status: 'notFound', sectionId: target };
    if (!this.has(STAGE_ORDER)) {
      return { status: 'notFound', sectionId: STAGE_ORDER };
    }
    const remaining = stageReferences(
      assembledProtocol(this.#documentsWith([])),
      stageId,
    );
    if (remaining.length > 0) return { status: 'referenced', remaining };
    const order = this.read(STAGE_ORDER).document;
    const stages = stageList(order).filter((entry) => entry !== stageId);
    return this.#applyRefactor(
      [
        [target, undefined],
        [STAGE_ORDER, { ...order, stages }],
      ],
      principal,
      new Set<ProtocolSectionId>(),
    );
  }

  /**
   * Removes a codebook layout, with the roster names that node types give it
   * and the filter rules that name it.
   *
   * A stage that stores or shows positions in the layout refuses it: a
   * Sociogram, a Network Composer or a Narrative preset without a layout is
   * not one the researcher would recognise. The refusal is asked first, so a
   * preset is never dropped as a reference the sweep could remove.
   */
  deleteLayout(layoutId: string, principal: HostPrincipal): RefactorOutcome {
    const target = sectionId({ kind: 'codebookLayout', layoutId });
    if (!this.has(target)) return { status: 'notFound', sectionId: target };
    const seed: SectionWrite[] = [[target, undefined]];
    for (const [id, { document }] of this.#sections) {
      if (parseSectionId(id).kind !== 'codebookNode') continue;
      const next = withoutRosterLayoutNamesOf(document, layoutId);
      if (next !== document) seed.push([id, next]);
    }
    const { stages } = layoutReferences(
      assembledProtocol(this.#documentsWith(seed)),
      layoutId,
    );
    if (stages.length > 0) return { status: 'referenced', remaining: stages };
    // A layout is never open in a dialog the way a codebook type is, so even
    // the caller's own lock on it refuses the deletion.
    return this.#refactor(
      seed,
      (documents) =>
        layoutReferences(assembledProtocol(documents), layoutId).rules,
      principal,
      new Set<ProtocolSectionId>(),
    );
  }

  /**
   * Removes a codebook variable, and the references to it that can go with the
   * list entry holding them.
   */
  deleteVariable(
    subject: CodebookSubject,
    variableId: string,
    principal: HostPrincipal,
  ): RefactorOutcome {
    const owner = codebookSectionId(subject);
    if (!this.has(owner)) return { status: 'notFound', sectionId: owner };
    const state = this.read(owner);
    const variables = isRecord(state.document.variables)
      ? state.document.variables
      : {};
    const nextVariables = { ...variables };
    delete nextVariables[variableId];
    return this.#refactor(
      [[owner, { ...state.document, variables: nextVariables }]],
      (documents) =>
        variableReferences(assembledProtocol(documents), subject, variableId),
      principal,
    );
  }

  deleteEntityType(
    entity: 'node' | 'edge',
    typeId: string,
    principal: HostPrincipal,
  ): RefactorOutcome {
    const owner = codebookSectionId(
      entity === 'node'
        ? { entity: 'node', type: typeId }
        : { entity: 'edge', type: typeId },
    );
    if (!this.has(owner)) return { status: 'notFound', sectionId: owner };
    return this.#refactor(
      [[owner, undefined]],
      (documents) =>
        entityTypeReferences(assembledProtocol(documents), entity, typeId),
      principal,
    );
  }

  /**
   * Makes an edge type directed or undirected, with the stage changes that go
   * with it, and the rest of the edge type when the change carries it. The
   * edge type's own section is the caller's to change under its lock; every
   * stage it rewrites has to be free.
   */
  setEdgeTypeDirection(
    change: EdgeTypeDirectionChange,
    principal: HostPrincipal,
  ):
    | RefactorOutcome
    | Readonly<{
        status: 'invalidShape';
        sectionId: ProtocolSectionId;
        issues: SectionIssue[];
      }> {
    const plan = planEdgeTypeDirection(this.#documentsWith([]), change);
    if (plan.status !== 'ok') return plan;
    return this.#applyRefactor(
      plan.writes,
      principal,
      new Set([sectionId({ kind: 'codebookEdge', typeId: change.edgeTypeId })]),
    );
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
    const sequence = this.#advance();
    const revision =
      document === undefined
        ? this.#remove(id, sequence)
        : this.#write(id, document, sequence);
    this.#written();
    return revision;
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
    const sequence = this.#advance();
    for (const [id, document] of changed) this.#write(id, document, sequence);
    for (const id of removed) this.#remove(id, sequence);
    this.#written();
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

  /**
   * What a refactor writes: the codebook change it was asked for, and every
   * section that stops naming what the change removed.
   *
   * The references come from the protocol schema rather than from the two or
   * three paths a host happens to know, so a stage naming a variable from a
   * form field or a filter rule is rewritten like one naming it from a prompt.
   * One reference is removed at a time and the protocol is asked again, since
   * removing a list entry moves every path after it. What the sweep cannot
   * remove — a stage's own subject, a quick-add attribute — is left standing
   * and refuses the whole change: reporting success there would leave the
   * protocol naming something that no longer exists.
   */
  #refactor(
    seed: readonly SectionWrite[],
    referencesTo: (
      documents: Readonly<Record<string, SectionDoc>>,
    ) => SectionReference[],
    principal: HostPrincipal,
    owned: ReadonlySet<ProtocolSectionId> = new Set(seed.map(([id]) => id)),
  ): RefactorOutcome {
    const { rewritten, remaining } = sweepReferences(
      this.#documentsWith(seed),
      referencesTo,
    );
    if (remaining.length > 0) return { status: 'referenced', remaining };
    return this.#applyRefactor([...seed, ...rewritten], principal, owned);
  }

  /** Every section document, with a refactor's own writes folded in. */
  #documentsWith(writes: readonly SectionWrite[]): Record<string, SectionDoc> {
    const documents: Record<string, SectionDoc> = {};
    for (const [id, state] of this.#sections) documents[id] = state.document;
    for (const [id, document] of writes) {
      if (document === undefined) delete documents[id];
      else documents[id] = document;
    }
    return documents;
  }

  /**
   * `owned` names the sections the caller is changing under its own lock — the
   * codebook section a dialog has open and is deleting from. Every other
   * section this change writes has to be free, this session's own included: a
   * stage editor and a codebook dialog in one tab are one session, and the
   * stage's draft lives in its form, so a sweep that rewrote the stage under it
   * would be undone by that editor's next whole-section submit.
   */
  #applyRefactor(
    writes: readonly SectionWrite[],
    principal: HostPrincipal,
    owned: ReadonlySet<ProtocolSectionId>,
  ): RefactorOutcome {
    const blocked = this.#blockedBy(
      writes.map(([id]) => id),
      owned,
      principal,
    );
    if (blocked.length > 0) return { status: 'blocked', blocked };
    const sequence = this.#advance();
    let revision: Revision | undefined;
    const changedSections: ProtocolSectionId[] = [];
    for (const [id, document] of writes) {
      revision =
        document === undefined
          ? this.#remove(id, sequence)
          : this.#write(id, document, sequence);
      changedSections.push(id);
    }
    if (revision === undefined) {
      throw new Error('a refactor must write at least one section');
    }
    this.#written();
    return { status: 'applied', revision, changedSections };
  }

  /**
   * The codebook sections a stage's write carries, shape-checked and free to
   * write, or why not. Sections the protocol lacks are created by the write.
   * The writer's own lock on a section is no obstacle, which is how a client
   * keeps collaborators out between reading a section and writing it.
   *
   * A section that exists when the write is applied is written only by the
   * editor holding its lock, so a section another editor created or changed
   * since this writer read it is never overwritten unseen.
   */
  #planCodebook(
    codebook: readonly StageCodebookSection[],
    isStage: boolean,
    principal: HostPrincipal | undefined,
  ):
    | Readonly<{
        status: 'ok';
        writes: (readonly [ProtocolSectionId, SectionDoc])[];
      }>
    | Readonly<{ status: 'blocked'; blocked: SectionHolder[] }>
    | Readonly<{
        status: 'invalidShape';
        sectionId?: ProtocolSectionId;
        issues: SectionIssue[];
      }> {
    if (!isStage) {
      return {
        status: 'invalidShape',
        issues: [
          {
            path: ['codebook'],
            message: 'only a stage is written with codebook sections',
          },
        ],
      };
    }
    for (const entry of codebook) {
      const issues = sectionShapeIssues(
        entry.sectionId,
        Redacted.value(entry.document),
      );
      if (issues.length > 0) {
        return { status: 'invalidShape', sectionId: entry.sectionId, issues };
      }
    }
    const ids = codebook.map((entry) => entry.sectionId);
    const blocked = this.#blockedBy(ids, new Set(ids), principal);
    if (blocked.length > 0) return { status: 'blocked', blocked };
    for (const id of ids) {
      if (!this.#sections.has(id)) continue;
      const owner = this.#locks.get(id);
      if (owner !== undefined && owner.sessionId === principal?.sessionId) {
        continue;
      }
      return {
        status: 'invalidShape',
        sectionId: id,
        issues: [{ path: ['codebook'], message: CODEBOOK_CHANGED_MESSAGE }],
      };
    }
    return {
      status: 'ok',
      writes: codebook.map((entry) => [
        entry.sectionId,
        Redacted.value(entry.document),
      ]),
    };
  }

  /**
   * The sections of `ids` an editor holds that this write may not write
   * through, with who holds each.
   *
   * `owned` names the sections the caller is changing under its own lock — the
   * section a submit is for, the codebook section a dialog has open and is
   * deleting from. Every other section the write touches has to be free, this
   * session's own included: two editors in one tab are one session, and a
   * draft lives in its form rather than in the store, so a write under one of
   * them is undone by that editor's next whole-section submit.
   */
  #blockedBy(
    ids: readonly ProtocolSectionId[],
    owned: ReadonlySet<ProtocolSectionId>,
    principal?: HostPrincipal,
  ): SectionHolder[] {
    const blocked: SectionHolder[] = [];
    for (const id of ids) {
      const owner = this.#locks.get(id);
      if (owner === undefined) continue;
      if (owner.sessionId === principal?.sessionId && owned.has(id)) continue;
      blocked.push({ sectionId: id, holder: this.holderOf(id) });
    }
    return blocked;
  }

  /**
   * The stage order with a created stage in it, placed as every host places
   * one (`creationIndex`): never where no participant could reach it.
   */
  #orderWithStage(
    stageId: string,
    stage: SectionDoc,
    position: number | undefined,
  ): SectionDoc {
    const order = this.read(STAGE_ORDER).document;
    const stages = stageList(order);
    const types = stages.map((id) => ({
      type: stageTypeOf(
        this.#sections.get(sectionId({ kind: 'stage', stageId: id }))?.document,
      ),
    }));
    stages.splice(
      creationIndex(types, { type: stageTypeOf(stage) }, position),
      0,
      stageId,
    );
    return { ...order, stages };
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

  /** The settings as they stand, holding `updates` over their shared words. */
  #settingsWith(updates: readonly InterfaceTextUpdate[]): SectionDoc {
    const settings = this.read(SETTINGS).document;
    return {
      ...settings,
      interfaceText: interfaceTextWithUpdates(settings.interfaceText, updates),
    };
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

function createdSectionId(
  kind: CreatableSectionKind,
  id: string | undefined,
): ProtocolSectionId {
  if (kind === 'codebookEgo') return sectionId({ kind: 'codebookEgo' });
  if (id === undefined) throw new Error(`a ${kind} section needs an id`);
  if (kind === 'stage') return sectionId({ kind: 'stage', stageId: id });
  if (kind === 'codebookLayout') {
    return sectionId({ kind: 'codebookLayout', layoutId: id });
  }
  return sectionId({ kind, typeId: id });
}

function stageTypeOf(stage: SectionDoc | undefined): string {
  return typeof stage?.type === 'string' ? stage.type : '';
}

function stageList(order: SectionDoc): string[] {
  return Array.isArray(order.stages)
    ? order.stages.filter((entry): entry is string => typeof entry === 'string')
    : [];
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

function codebookSectionId(subject: CodebookSubject): ProtocolSectionId {
  if (subject.entity === 'ego') return sectionId({ kind: 'codebookEgo' });
  if (subject.entity === 'node') {
    return sectionId({ kind: 'codebookNode', typeId: subject.type });
  }
  return sectionId({ kind: 'codebookEdge', typeId: subject.type });
}
