import { Schema } from 'effect';
import * as Rpc from 'effect/rpc/Rpc';
import type * as RpcClient from 'effect/rpc/RpcClient';
import type { RpcClientError } from 'effect/rpc/RpcClientError';
import * as RpcGroup from 'effect/rpc/RpcGroup';

import {
  InvalidShape,
  ProtocolError,
  ProtocolNotFound,
  PromotionFailed,
  RefactorError,
  ReferencesRemain,
  SectionExists,
  SectionNotFound,
  SectionsLocked,
  SetEdgeTypeDirectionError,
  WriteError,
} from './errors.ts';
import {
  AcquireLockInputSchema,
  AcquireLockResultSchema,
  CreateInputSchema,
  CreateResultSchema,
  DeleteEntityTypeInputSchema,
  DeleteSectionInputSchema,
  DeleteVariableInputSchema,
  ProtocolEventSchema,
  ProtocolScopedInputSchema,
  ResourceDiscardInputSchema,
  ResourceDiscardResultSchema,
  ResourceInspectionSchema,
  ResourceListInputSchema,
  ResourceListSchema,
  ResourcePreviewSchema,
  ResourceScopedInputSchema,
  SectionAtRevisionSchema,
  SectionChangeResultSchema,
  SectionListSchema,
  SetEdgeTypeDirectionInputSchema,
  StageResourceInputSchema,
  StagedResourceSchema,
  SubmitInputSchema,
  SubmitResultSchema,
  WatchProtocolInputSchema,
  resourceResult,
} from './schemas.ts';
import { HostSession } from './session.ts';

/**
 * The host contract `@codaco/protocol-builder` is written against.
 *
 * One editor owns a section while it holds that section's lock, so nothing
 * here describes an edit as a command sequence, carries an epoch, or offers a
 * way back after a lock is lost: a host refuses the submit and the draft goes.
 * Architect serves this in-process, a remote host can serve it over its own
 * transport, and the in-memory host serves it for tests.
 */
export class ProtocolBuilderGroup extends RpcGroup.make(
  /**
   * Takes the section for editing and returns it. `readOnly` says why
   * the section cannot be edited, and names whoever holds it, if anybody
   * does. There is no renewal, takeover, or re-acquire.
   */
  Rpc.make('AcquireLock', {
    payload: AcquireLockInputSchema,
    success: AcquireLockResultSchema,
    error: ProtocolError,
  }),

  Rpc.make('ReleaseLock', {
    payload: AcquireLockInputSchema,
    error: ProtocolError,
  }),

  Rpc.make('GetSection', {
    payload: AcquireLockInputSchema,
    success: SectionAtRevisionSchema,
    error: ProtocolError,
  }),

  /**
   * Which sections the protocol has. A component that reads a family of them —
   * every node type, say — needs their ids before it can observe any of them,
   * and the taxonomy has no index section to read them from. `WatchProtocol`
   * keeps the answer current: a revision for an unknown section adds it, and a
   * removal drops it.
   */
  Rpc.make('ListSections', {
    payload: ProtocolScopedInputSchema,
    success: SectionListSchema,
    error: ProtocolError,
  }),

  /**
   * Every section revision, lock change, and presence change for one open
   * protocol, in the protocol's own revision order, from `since` onwards.
   *
   * One channel per open protocol rather than one per section: a per-section
   * subscription leaves a gap between reading a section and its stream going
   * live, which every subscriber would then have to close by revision number.
   */
  Rpc.make('WatchProtocol', {
    payload: WatchProtocolInputSchema,
    success: ProtocolEventSchema,
    error: ProtocolError,
    stream: true,
  }),

  /**
   * Writes the whole section as one revision, with the staged resources it
   * names promoted into the same one.
   *
   * Four refusals: the caller does not hold the lock, the document is not
   * shaped like this section, the resources it asked to promote cannot be
   * committed, and — for a submit that promotes — an editor holds the asset
   * manifest the promotion writes. None of them writes anything: a section and
   * the bytes it points at are committed together or not at all. A draft that
   * is invalid across sections — a stage naming a variable a collaborator has
   * just deleted — is written, because drafts tolerate transient invalidity
   * and validity is enforced at publication.
   *
   * An empty document for `codebookInterview`, on its own or among the codebook
   * sections of a stage, removes the section: the protocol contains it only
   * while the interview has definitions (`isEmptyInterviewSection`). For the
   * same reason `Create` refuses an empty one.
   *
   * The write is made once for its `requestId`: a retry after a lost answer is
   * told what that attempt wrote — the revision and what it promoted — rather
   * than writing again.
   *
   * A stage editor checks the whole protocol that a stage write would leave
   * before it sends one (`checkStageDraft`, which validates with
   * `validateProtocol(protocol, { draft: true })`). So a host's own verdict on
   * a stage write, on this call and on `Create`, must not be stricter than
   * that draft validation, or a write the editor accepted is refused after it
   * is sent. The editor judges the protocol the host would store: a new stage
   * placed by `creationIndex`, an API key whose value the host withholds
   * given the shared placeholder (`withPlaceholderAssetKeyEntries`), and, for
   * a write that deletes an option from the codebook, the versions that the
   * text of the whole protocol writes for that option taken out
   * (`withoutVersionsForRemovedOptions`). A host takes them out in the same
   * revision, here and on `Create`: `planSubmit` and `planCreate` plan those
   * writes to the other sections, and refuse the call while somebody edits one
   * of them.
   */
  Rpc.make('Submit', {
    payload: SubmitInputSchema,
    success: SubmitResultSchema,
    error: WriteError,
  }),

  /**
   * Creates a section and registers its pointer — a stage's place in the stage
   * order — in the same revision. The host mints the id and serialises the
   * call, so it needs no lock of its own, and refuses while an editor holds
   * the pointer section, whose whole-section draft would take the new pointer
   * straight back out. A singleton the protocol already has — `codebookEgo`
   * or `codebookInterview` — is refused rather than overwritten.
   *
   * It takes `promote` on the same terms as `Submit`, and for the reason a
   * submit cannot cover: a stage being ADDED can carry a file the researcher
   * imported while composing it, and there is no earlier revision of that
   * stage to have promoted it with. The section, its pointer and the manifest
   * entries are one revision, so a promotion that cannot be committed refuses
   * the create outright and writes nothing.
   *
   * A create is made once for its `requestId`, whether or not it promotes
   * anything: it mints an id, so a retry that was not recognised would leave
   * the protocol holding the stage twice and tell the client about only one.
   */
  Rpc.make('Create', {
    payload: CreateInputSchema,
    success: CreateResultSchema,
    error: Schema.Union([
      ProtocolNotFound,
      SectionNotFound,
      InvalidShape,
      SectionExists,
      SectionsLocked,
      PromotionFailed,
    ]),
  }),

  /**
   * Removes a stage and its place in the stage order in one revision.
   *
   * Server-mediated like the refactors below and for the same reason: the two
   * writes cannot be made under one lock, and a stage left out of the order —
   * or an order naming a stage that is gone — is a protocol that cannot be
   * assembled. It takes no lock of its own and refuses while any editor holds
   * either section, including one in this session whose draft would put the
   * stage back.
   *
   * A stage other stages depend on is refused naming them, not swept: a skip
   * destination is a decision made about
   * that other stage, and the refactors strip references only where a codebook
   * dialog is the researcher deciding the thing is gone. The order pointer is
   * not such a dependency — it is how the protocol holds the stage, and this
   * call rewrites it.
   *
   * It also removes a codebook layout, refusing while an editor holds the
   * layout's section.
   */
  Rpc.make('Delete', {
    payload: DeleteSectionInputSchema,
    success: SectionChangeResultSchema,
    error: Schema.Union([
      ProtocolNotFound,
      SectionNotFound,
      SectionsLocked,
      ReferencesRemain,
    ]),
  }),

  Rpc.make('RefactorDeleteVariable', {
    payload: DeleteVariableInputSchema,
    success: SectionChangeResultSchema,
    error: RefactorError,
  }),

  Rpc.make('RefactorDeleteEntityType', {
    payload: DeleteEntityTypeInputSchema,
    success: SectionChangeResultSchema,
    error: RefactorError,
  }),

  /**
   * Makes an edge type directed or undirected, with the stage changes that
   * go with it, as one write. Making it undirected merges the endpoint rules
   * that then name the same pair of node types, keeping the first, and
   * removes the focal role from the One-to-Many census prompts that create
   * it. Making the edge type of a Family Pedigree directed is refused with
   * `ReferencesRemain`, naming the stages. The edge type's other properties,
   * given, are written in the same change, and an edge type they leave
   * misshapen is refused with `InvalidShape`.
   */
  Rpc.make('RefactorSetEdgeTypeDirection', {
    payload: SetEdgeTypeDirectionInputSchema,
    success: SectionChangeResultSchema,
    error: SetEdgeTypeDirectionError,
  }),

  /**
   * The `Resources…` procedures: the asset manifest's entries and their bytes.
   *
   * An imported file is staged for the life of the stage edit, promoted by
   * the stage's `Submit`, and discarded with its cancel. There is no promotion
   * of its own: bytes committed without the section naming them, or a section
   * naming bytes that were never committed, are the two half-written states a
   * separate procedure would make reachable. Secret material never comes back
   * out: staging one yields the asset id a field references and an opaque
   * handle the submit's promotion resolves.
   *
   * Every one of them names the edit it is made for, and reaches no other
   * edit's staging — a session with a codebook dialog open over a stage editor
   * is two edits, and either cancel would otherwise discard what the other was
   * about to submit.
   */
  Rpc.make('ResourcesList', {
    payload: ResourceListInputSchema,
    success: resourceResult(ResourceListSchema),
    error: ProtocolError,
  }),

  Rpc.make('ResourcesStage', {
    payload: StageResourceInputSchema,
    success: resourceResult(StagedResourceSchema),
    error: ProtocolError,
  }),

  Rpc.make('ResourcesDiscard', {
    payload: ResourceDiscardInputSchema,
    success: ResourceDiscardResultSchema,
    error: ProtocolError,
  }),

  Rpc.make('ResourcesInspect', {
    payload: ResourceScopedInputSchema,
    success: resourceResult(ResourceInspectionSchema),
    error: ProtocolError,
  }),

  Rpc.make('ResourcesPreview', {
    payload: ResourceScopedInputSchema,
    success: resourceResult(ResourcePreviewSchema),
    error: ProtocolError,
  }),
).middleware(HostSession) {}

export type ProtocolBuilderRpcs = RpcGroup.Rpcs<typeof ProtocolBuilderGroup>;

export type ProtocolBuilderTag = ProtocolBuilderRpcs['_tag'];

/** What a host hands `<ProtocolBuilder>`, wire-backed or in-process. */
export type ProtocolBuilderClient = RpcClient.RpcClient.Flat<
  ProtocolBuilderRpcs,
  RpcClientError
>;
