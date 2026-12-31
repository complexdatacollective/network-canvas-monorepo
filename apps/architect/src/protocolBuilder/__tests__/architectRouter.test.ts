import { createHash } from 'node:crypto';

import { configureStore } from '@reduxjs/toolkit';
import {
  Cause,
  Context,
  Effect,
  Exit,
  Fiber,
  Layer,
  ManagedRuntime,
  Option,
  Predicate,
  Redacted,
  Schema,
  Stream,
} from 'effect';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { makeRpcAdapter } from '@codaco/effect-query/adapter';
import type { RpcAdapter } from '@codaco/effect-query/types';
import {
  ProtocolBuilderGroup,
  type ProtocolBuilderClient,
  type ProtocolBuilderRpcs,
} from '@codaco/protocol-builder-core/contract';
import {
  InvalidShape,
  NotLockHolder,
  PromotionFailed,
  ProtocolNotFound,
  ReferencesRemain,
  SectionExists,
  SectionNotFound,
  SectionsLocked,
} from '@codaco/protocol-builder-core/contract/errors';
import {
  ResourceDescriptorSchema,
  type ProtocolEvent,
} from '@codaco/protocol-builder-core/contract/schemas';
import { planEdgeTypeDirection } from '@codaco/protocol-builder-core/sections/edge-type-direction';
import {
  ASSETS_SECTION,
  STAGE_ORDER_SECTION,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  parseSectionId,
  sectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  InProcessHostClient,
  makeInProcessClient,
} from '@codaco/protocol-builder/host/inProcess';
import { createInMemoryHost } from '@codaco/protocol-builder/testing/host/createInMemoryHost';
import { sectionsFromProtocol } from '@codaco/protocol-builder/testing/host/sectionsFromProtocol';
import {
  fixtureLayoutId,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '@codaco/protocol-builder/testing/protocolFixture';
import {
  createProtocolObjectId,
  CurrentProtocolSchema,
  EdgeColorSequence,
  type Experiments,
  type ExtractedAsset,
  isVariableId,
  validateProtocol,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';
import { timelineActions } from '~/ducks/middleware/timeline';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId, setProtocolLockState } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { getAssetManifest, getProtocol } from '~/selectors/protocol';

import type { ArchitectStore } from '../architectStore.ts';
import { ArchitectHostSession, createArchitectClient } from '../client.ts';
import { ArchitectHandlers } from '../handlers.ts';
import { ProtocolRevisions } from '../protocolRevisions.ts';
import { ResourceBridge } from '../resourceBridge.ts';

/**
 * The bytes an import wrote, standing in for Architect's IndexedDB asset
 * store: the store itself is out of this host's reach, and what the resource
 * lifecycle has to be shown doing is what it leaves in the protocol.
 */
const storedAssets = new Map<string, ExtractedAsset>();

vi.mock('~/utils/assetUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/utils/assetUtils')>()),
  saveAssetWithFallback: (asset: ExtractedAsset) => {
    storedAssets.set(asset.id, asset);
    return Promise.resolve({ persisted: true });
  },
}));

const INFORMATION_STAGE_ID = fixtureStageId('information-1');
const EGO_FORM_STAGE_ID = fixtureStageId('ego-form-1');
const NAME_GENERATOR_STAGE_ID = fixtureStageId('name-generator-1');
const FAMILY_PEDIGREE_STAGE_ID = fixtureStageId('family-pedigree-1');
const NARRATIVE_PEDIGREE_STAGE_ID = fixtureStageId('narrative-pedigree-1');
const GEOSPATIAL_STAGE_ID = fixtureStageId('geospatial-1');
const FINISH_STAGE_ID = fixtureStageId('finish');

const PROTOCOL_ID = 'library-row-1';

const encodeDescriptor = Schema.encodeSync(ResourceDescriptorSchema);

/** What an editor calls the tab holding the saved copy, when it is not this one. */
const OTHER_TAB = 'Another tab';

/**
 * The edit these calls are made from: one stage editor or codebook dialog,
 * open from the moment it starts until its submit or its cancel.
 */
const EDIT = 'edit-1';

/** A second edit open beside it — a codebook dialog over a stage editor. */
const OTHER_EDIT = 'edit-2';

/** A fresh idempotency key: every write below is its own intent. */
let writes = 0;
const nextRequestId = (): string => `write-${++writes}`;
const INFORMATION = sectionId({ kind: 'stage', stageId: INFORMATION_STAGE_ID });
const EGO_FORM = sectionId({ kind: 'stage', stageId: EGO_FORM_STAGE_ID });
const PERSON_TYPE = fixtureTypeId('node', 'person');
/** The layouts the fixture's own stages store positions in. */
const FIXTURE_LAYOUTS = { [fixtureLayoutId('layout')]: { name: 'layout' } };
const PERSON = sectionId({ kind: 'codebookNode', typeId: PERSON_TYPE });
const NAME_VARIABLE = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'name',
);
const SPARE = testVariableId('spare');
const INVENTED_TYPE = testTypeId('invented-type');
const KEPT_RULE = testVariableId('kept rule');
const SETTINGS = sectionId({ kind: 'settings' });

/** The language the all-interfaces protocol is written in. */
const FIXTURE_LANGUAGE = 'en-US';

type TestClient = Readonly<{
  call: RpcAdapter<ProtocolBuilderRpcs>['rpcCall'];
  runtime: ManagedRuntime.ManagedRuntime<InProcessHostClient, never>;
}>;

type OpenProtocol = Readonly<{
  store: ArchitectStore;
  client: TestClient;
}>;

const runtimes: { dispose: () => Promise<void> }[] = [];

const clientOf = (store: ArchitectStore): TestClient => {
  const { adapter, runtime } = createArchitectClient(store, OTHER_TAB);
  runtimes.push(runtime);
  return { call: adapter.rpcCall, runtime };
};

async function safe(
  promise: Promise<unknown>,
): Promise<Readonly<{ error: unknown; isSuccess: boolean }>> {
  try {
    await promise;
    return { error: undefined, isSuccess: true };
  } catch (error) {
    return { error, isSuccess: false };
  }
}

const openProtocol = (
  options: Readonly<{ withEgo?: boolean; experiments?: Experiments }> = {},
): OpenProtocol => {
  const store = configureStore({ reducer: rootReducer });
  store.dispatch(setActiveProtocolId(PROTOCOL_ID));
  // Parsed rather than cast: a fixture that stopped being a schema-8 protocol
  // would otherwise reach the router as one and fail somewhere less obvious.
  const parsed = CurrentProtocolSchema.parse(allInterfaces);
  const protocol =
    options.experiments === undefined
      ? parsed
      : { ...parsed, experiments: options.experiments };
  const { ego: _ego, ...codebook } = protocol.codebook;
  store.dispatch(
    setActiveProtocol(
      options.withEgo === false ? { ...protocol, codebook } : protocol,
    ),
  );
  return { store, client: clientOf(store) };
};

/** A file imported through the resource lifecycle, as an open edit's own. */
async function importResource(
  client: TestClient,
  editId: string = EDIT,
): Promise<string> {
  const staged = await client.call('ResourcesStage', {
    protocolId: PROTOCOL_ID,
    editId,
    requestId: 'import-1',
    request: {
      kind: 'content',
      contentKind: 'image',
      name: Redacted.make('A photograph'),
      source: Redacted.make('photo.png'),
      contentType: 'image/png',
      bytes: Redacted.make(new Uint8Array([1, 2, 3])),
    },
  });
  if (staged.status !== 'ok') throw new Error('staging failed');
  return staged.data.descriptor.id;
}

const stageLabel = (store: ArchitectStore, stageId: string): string =>
  getProtocol(store.getState())?.stages.find((stage) => stage.id === stageId)
    ?.label ?? '';

const stageIds = (store: ArchitectStore): string[] =>
  (getProtocol(store.getState())?.stages ?? []).map((stage) => stage.id);

const personVariables = (store: ArchitectStore): Record<string, unknown> =>
  getProtocol(store.getState())?.codebook.node?.[PERSON_TYPE]?.variables ?? {};

const undoDepth = (store: ArchitectStore): number =>
  store.getState().activeProtocol.past.length;

async function waitFor(
  condition: () => boolean,
  description: string,
): Promise<void> {
  const deadline = Date.now() + 5_000;
  while (!condition()) {
    if (Date.now() > deadline)
      throw new Error(`timed out waiting: ${description}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

type Seen = Readonly<{ event: ProtocolEvent; cursor: string | undefined }>;

/**
 * A live `WatchProtocol` consumer.
 *
 * Waits for the presence event the host publishes when a stream attaches, so
 * a write made after `open` resolves cannot land in the gap before the
 * generator has subscribed.
 */
async function open(
  client: TestClient,
  since?: string,
): Promise<Readonly<{ seen: Seen[]; close: () => Promise<void> }>> {
  const seen: Seen[] = [];
  const fiber = client.runtime.runFork(
    Effect.flatMap(InProcessHostClient, (host) =>
      Stream.runForEach(
        host('WatchProtocol', {
          protocolId: PROTOCOL_ID,
          ...(since === undefined ? {} : { since }),
        }),
        (event) =>
          Effect.sync(() => {
            seen.push({
              event,
              cursor: event.type === 'presence' ? undefined : event.cursor,
            });
          }),
      ),
    ),
  );
  await waitFor(
    () => seen.some((entry) => entry.event.type === 'presence'),
    'the stream to attach',
  );
  return {
    seen,
    close: () => Effect.runPromise(Fiber.interrupt(fiber)),
  };
}

const revisionsOf = (seen: readonly Seen[]) =>
  seen.filter(
    (
      entry,
    ): entry is Seen & {
      event: Extract<ProtocolEvent, { type: 'revision' }>;
    } => entry.event.type === 'revision',
  );

const streams: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const close of streams.splice(0)) await close();
  for (const runtime of runtimes.splice(0)) await runtime.dispose();
});

const openStream = async (client: TestClient, since?: string) => {
  const stream = await open(client, since);
  streams.push(stream.close);
  return stream;
};

describe("Architect's in-process protocol-builder host", () => {
  it('writes the submitted stage and streams exactly that revision', async () => {
    const { store, client } = openProtocol();
    const stream = await openStream(client);

    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const { revision } = await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Renamed by the editor',
      }),
      revision: held.revision,
    });

    expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe(
      'Renamed by the editor',
    );
    await waitFor(
      () => revisionsOf(stream.seen).length > 0,
      'the revision to reach the stream',
    );
    const revisions = revisionsOf(stream.seen);
    expect(revisions).toHaveLength(1);
    expect(revisions[0]?.event.sectionId).toBe(INFORMATION);
    expect(revisions[0]?.event.revision).toEqual(revision);
    const written = revisions[0]?.event.document;
    expect(written && Redacted.value(written).label).toBe(
      'Renamed by the editor',
    );
  });

  it('refuses a submit from an editor that never took the lock', async () => {
    const { store, client } = openProtocol();
    const before = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });

    const { error, isSuccess } = await safe(
      client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: INFORMATION,
        document: Redacted.make({
          ...Redacted.value(before.document),
          label: 'Renamed without the lock',
        }),
        revision: before.revision,
      }),
    );

    expect(isSuccess).toBe(false);
    expect(error).toBeInstanceOf(NotLockHolder);
    expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe('Information');
    const after = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    expect(after.revision).toEqual(before.revision);
  });

  it('names the row inside a refused new stage that the issue is about', async () => {
    const { client } = openProtocol();
    const template = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: sectionId({
        kind: 'stage',
        stageId: fixtureStageId('sociogram-1'),
      }),
    });
    const { id: _id, ...withoutId } = Redacted.value(template.document);
    const prompts: unknown = withoutId.prompts;
    if (!Array.isArray(prompts) || !Predicate.isObject(prompts[0])) {
      throw new Error('the fixture sociogram has no prompt');
    }
    const sortRule = createProtocolObjectId();

    const { error } = await safe(
      client.call('Create', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        kind: 'stage',
        document: Redacted.make({
          ...withoutId,
          prompts: [
            {
              ...prompts[0],
              sortOrder: [
                {
                  id: sortRule,
                  property: createProtocolObjectId(),
                  direction: 'sideways',
                },
              ],
            },
            ...prompts.slice(1),
          ],
        }),
      }),
    );

    expect(error).toBeInstanceOf(InvalidShape);
    expect(error).toMatchObject({
      issues: [
        expect.objectContaining({
          path: ['prompts', 0, 'sortOrder', 0],
          objectId: sortRule,
        }),
      ],
    });
  });

  it('registers a created stage in the stage index at the same revision', async () => {
    const { store, client } = openProtocol();
    const template = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const { id: _id, ...withoutId } = Redacted.value(template.document);

    const created = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make({
        ...withoutId,
        label: 'A created stage',
      }),
      position: 0,
    });

    const ref = parseSectionId(created.sectionId);
    expect(ref.kind).toBe('stage');
    const stageId = ref.kind === 'stage' ? ref.stageId : '';
    const order = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: STAGE_ORDER_SECTION,
    });
    const stage = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: created.sectionId,
    });

    expect(Redacted.value(order.document).stages).toEqual(stageIds(store));
    expect(stageIds(store)[0]).toBe(stageId);
    // The stage and the pointer to it move together: a pointer registered by a
    // second dispatch would carry a later sequence, and one never registered
    // would leave the created stage out of the order entirely.
    expect(order.revision.sequence).toBe(created.revision.sequence);
    expect(stage.revision.sequence).toBe(created.revision.sequence);
  });

  it('replays only what followed the cursor a stream was resumed from', async () => {
    const { client } = openProtocol();
    const first = await openStream(client);

    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Before the drop',
      }),
      revision: held.revision,
    });
    await waitFor(
      () => revisionsOf(first.seen).length > 0,
      'the first revision to reach the stream',
    );
    const cursor = revisionsOf(first.seen)[0]?.cursor;
    expect(cursor).toBeDefined();
    await first.close();

    const second = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: EGO_FORM,
    });
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: EGO_FORM,
      document: Redacted.make({
        ...Redacted.value(second.document),
        label: 'After the drop',
      }),
      revision: second.revision,
    });

    const resumed = await openStream(client, cursor);
    await waitFor(
      () => revisionsOf(resumed.seen).length > 0,
      'the resumed stream to replay',
    );
    const replayed = revisionsOf(resumed.seen);
    expect(replayed.map((entry) => entry.event.sectionId)).toEqual([EGO_FORM]);
    const replayedDocument = replayed[0]?.event.document;
    expect(replayedDocument && Redacted.value(replayedDocument).label).toBe(
      'After the drop',
    );

    const reached = replayed[0]?.cursor;
    expect(reached).toBeDefined();
    const again = await openStream(client, reached);
    expect(revisionsOf(again.seen)).toEqual([]);
  });

  it('records a submit and a create as one undoable step each', async () => {
    const { store, client } = openProtocol();
    expect(undoDepth(store)).toBe(0);

    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'One step',
      }),
      revision: held.revision,
    });
    expect(undoDepth(store)).toBe(1);

    const { id: _id, ...withoutId } = Redacted.value(held.document);
    await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make({
        ...withoutId,
        label: 'Also one step',
      }),
      position: 0,
    });
    expect(undoDepth(store)).toBe(2);

    store.dispatch(timelineActions.undo());
    expect(stageIds(store)).not.toContain('');
    expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe('One step');
    store.dispatch(timelineActions.undo());
    expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe('Information');
    expect(undoDepth(store)).toBe(0);
  });

  it('records no undo step for a save without changes, whatever empty parts the protocol has', async () => {
    const { store, client } = openProtocol();
    const opened = getProtocol(store.getState());
    if (!opened) throw new Error('No protocol is open');
    store.dispatch(
      setActiveProtocol({
        ...opened,
        stages: opened.stages.filter(({ id }) =>
          [INFORMATION_STAGE_ID, FINISH_STAGE_ID].includes(id),
        ),
        codebook: { node: {}, edge: {}, ego: {}, layouts: {} },
        assetManifest: {},
      }),
    );
    const before = getProtocol(store.getState());
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });

    const { revision } = await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: held.document,
      revision: held.revision,
    });

    expect(revision).toEqual(held.revision);
    expect(getProtocol(store.getState())).toBe(before);
    expect(undoDepth(store)).toBe(0);
  });

  it('writes a codebook entity type whole, and refactors an unused variable out of it', async () => {
    const { store, client } = openProtocol();
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: PERSON,
    });
    const committed = getProtocol(store.getState())?.codebook.node?.[
      PERSON_TYPE
    ];
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: PERSON,
      document: Redacted.make({
        ...committed,
        variables: {
          ...committed?.variables,
          [SPARE]: {
            name: 'spare',
            type: 'text',
            component: 'Text',
          },
        },
      }),
      revision: held.revision,
    });
    expect(personVariables(store)[SPARE]).toBeDefined();

    const result = await client.call('RefactorDeleteVariable', {
      protocolId: PROTOCOL_ID,
      subject: { entity: 'node', type: PERSON_TYPE },
      variableId: SPARE,
    });

    expect(result.changedSections).toEqual([PERSON]);
    expect(personVariables(store)[SPARE]).toBeUndefined();
    expect(personVariables(store)[NAME_VARIABLE]).toBeDefined();
  });

  it('keeps the experiments setting through a settings write, and clears it when the write leaves it out', async () => {
    const { store, client } = openProtocol({ experiments: {} });
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: SETTINGS,
    });
    expect(Redacted.value(held.document)).toHaveProperty('experiments', {});

    const renamed = await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: SETTINGS,
      document: Redacted.make({
        ...Redacted.value(held.document),
        name: 'Renamed',
      }),
      revision: held.revision,
    });
    expect(getProtocol(store.getState())).toMatchObject({
      name: 'Renamed',
      experiments: {},
    });

    // The section is written whole, so a write without the setting clears it.
    const { experiments: _cleared, ...withoutExperiments } = Redacted.value(
      held.document,
    );
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: SETTINGS,
      document: Redacted.make({ ...withoutExperiments, name: 'Renamed' }),
      revision: renamed.revision,
    });
    expect(getProtocol(store.getState())?.experiments).toBeUndefined();
  });

  /**
   * A variable goes with the references that can be removed, such as a filter
   * rule. The only field of a form cannot be, so it refuses the deletion, and
   * the refusal names it in the section coordinates that a codebook dialog
   * shows the researcher.
   */
  it('refuses to delete a referenced codebook variable, naming what still uses it', async () => {
    const { store, client } = openProtocol();

    const { error } = await safe(
      client.call('RefactorDeleteVariable', {
        protocolId: PROTOCOL_ID,
        subject: { entity: 'node', type: PERSON_TYPE },
        variableId: NAME_VARIABLE,
      }),
    );

    expect(error).toBeInstanceOf(ReferencesRemain);
    if (!(error instanceof ReferencesRemain)) return;
    const { remaining } = error;
    expect(remaining.map((entry) => entry.sectionId)).toContain(
      sectionId({ kind: 'stage', stageId: NAME_GENERATOR_STAGE_ID }),
    );
    // A section and a path inside it: "somewhere in this stage" is not
    // something a dialog can point at.
    expect(remaining.every((entry) => entry.path.length > 0)).toBe(true);
    expect(personVariables(store)[NAME_VARIABLE]).toBeDefined();
  });

  it('makes an edge type undirected with the focal roles it removes, as one undo step', async () => {
    const { store, client } = openProtocol();
    const knows = fixtureTypeId('edge', 'knows');
    const oneToMany = (state: ReturnType<ArchitectStore['getState']>) =>
      getProtocol(state)?.stages.find(
        (stage) => stage.type === 'OneToManyDyadCensus',
      );
    await client.call('RefactorSetEdgeTypeDirection', {
      protocolId: PROTOCOL_ID,
      edgeTypeId: knows,
      directed: true,
    });
    expect(getProtocol(store.getState())?.codebook.edge?.[knows]).toMatchObject(
      { directed: true },
    );
    const census = oneToMany(store.getState());
    if (census?.type !== 'OneToManyDyadCensus') {
      throw new Error('the fixture has no One-to-Many census');
    }
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: sectionId({ kind: 'stage', stageId: census.id }),
    });
    const document = Redacted.value(held.document);
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: sectionId({ kind: 'stage', stageId: census.id }),
      document: Redacted.make({
        ...document,
        prompts: census.prompts.map((prompt) => ({
          ...prompt,
          focalRole: 'target',
        })),
      }),
      revision: held.revision,
    });
    await client.call('ReleaseLock', {
      protocolId: PROTOCOL_ID,
      sectionId: sectionId({ kind: 'stage', stageId: census.id }),
    });
    const withRole = oneToMany(store.getState());
    expect(
      withRole?.type === 'OneToManyDyadCensus' &&
        withRole.prompts.every((prompt) => prompt.focalRole === 'target'),
    ).toBe(true);

    const result = await client.call('RefactorSetEdgeTypeDirection', {
      protocolId: PROTOCOL_ID,
      edgeTypeId: knows,
      directed: false,
    });

    expect(result.changedSections).toEqual(
      expect.arrayContaining([
        sectionId({ kind: 'codebookEdge', typeId: knows }),
        sectionId({ kind: 'stage', stageId: census.id }),
      ]),
    );
    expect(
      Object.hasOwn(
        getProtocol(store.getState())?.codebook.edge?.[knows] ?? {},
        'directed',
      ),
    ).toBe(false);
    const after = oneToMany(store.getState());
    if (after?.type !== 'OneToManyDyadCensus') {
      throw new Error('the One-to-Many census is gone');
    }
    const onKnows = after.prompts.filter(
      (prompt) => prompt.createEdge === knows,
    );
    const onOtherTypes = after.prompts.filter(
      (prompt) => prompt.createEdge !== knows,
    );
    expect(onKnows.length > 0 && onOtherTypes.length > 0).toBe(true);
    expect(onKnows.every((prompt) => prompt.focalRole === undefined)).toBe(
      true,
    );
    // A prompt on another directed type keeps its focal role.
    expect(onOtherTypes.every((prompt) => prompt.focalRole === 'target')).toBe(
      true,
    );

    store.dispatch(timelineActions.undo());
    expect(getProtocol(store.getState())?.codebook.edge?.[knows]).toMatchObject(
      { directed: true },
    );
    const undone = oneToMany(store.getState());
    expect(
      undone?.type === 'OneToManyDyadCensus' &&
        undone.prompts.every((prompt) => prompt.focalRole === 'target'),
    ).toBe(true);
  });

  /** Sets the focal role `target` on every prompt of the One-to-Many census. */
  async function setFocalRoles(store: ArchitectStore, client: TestClient) {
    const census = getProtocol(store.getState())?.stages.find(
      (stage) => stage.type === 'OneToManyDyadCensus',
    );
    if (census?.type !== 'OneToManyDyadCensus') {
      throw new Error('the fixture has no One-to-Many census');
    }
    const section = sectionId({ kind: 'stage', stageId: census.id });
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: section,
    });
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: section,
      document: Redacted.make({
        ...Redacted.value(held.document),
        prompts: census.prompts.map((prompt) => ({
          ...prompt,
          focalRole: 'target',
        })),
      }),
      revision: held.revision,
    });
    await client.call('ReleaseLock', {
      protocolId: PROTOCOL_ID,
      sectionId: section,
    });
    return section;
  }

  it('writes the edge type the editor saved with its direction, merging same-pair rules, as one undo step', async () => {
    const { store, client } = openProtocol();
    const knows = fixtureTypeId('edge', 'knows');
    const person = fixtureTypeId('node', 'person');
    const relative = fixtureTypeId('node', 'family member');
    const edgeType = () =>
      getProtocol(store.getState())?.codebook.edge?.[knows];
    const stored = edgeType();
    if (stored === undefined) throw new Error('the fixture has no knows type');
    const { variables: _variables, ...properties } = stored;
    const rules = [
      { sourceType: person, targetType: person },
      { sourceType: person, targetType: relative },
      { sourceType: relative, targetType: person },
    ];
    await client.call('RefactorSetEdgeTypeDirection', {
      protocolId: PROTOCOL_ID,
      edgeTypeId: knows,
      directed: true,
      properties: Redacted.make({ ...properties, endpointRules: rules }),
    });

    await client.call('RefactorSetEdgeTypeDirection', {
      protocolId: PROTOCOL_ID,
      edgeTypeId: knows,
      directed: false,
      properties: Redacted.make({
        ...properties,
        name: 'Acquainted',
        endpointRules: rules,
      }),
    });

    expect(edgeType()).toMatchObject({
      name: 'Acquainted',
      endpointRules: [
        { sourceType: person, targetType: person },
        { sourceType: person, targetType: relative },
      ],
    });
    expect(Object.hasOwn(edgeType() ?? {}, 'directed')).toBe(false);
    const result = await validateProtocol(getProtocol(store.getState()));
    expect(
      result.success
        ? []
        : result.error.issues.map(
            ({ path, message }) => `${path.join('.')}: ${message}`,
          ),
    ).toEqual([]);

    store.dispatch(timelineActions.undo());
    expect(edgeType()).toMatchObject({ name: stored.name, directed: true });
    expect(edgeType()?.endpointRules).toHaveLength(3);
  });

  it('refuses making an edge type undirected while an editor holds a stage it rewrites', async () => {
    const { store, client } = openProtocol();
    const knows = fixtureTypeId('edge', 'knows');
    await client.call('RefactorSetEdgeTypeDirection', {
      protocolId: PROTOCOL_ID,
      edgeTypeId: knows,
      directed: true,
    });
    const census = await setFocalRoles(store, client);
    await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: census,
    });

    const { error } = await safe(
      client.call('RefactorSetEdgeTypeDirection', {
        protocolId: PROTOCOL_ID,
        edgeTypeId: knows,
        directed: false,
      }),
    );

    expect(error).toBeInstanceOf(SectionsLocked);
    expect(error).toMatchObject({ blocked: [{ sectionId: census }] });
    expect(getProtocol(store.getState())?.codebook.edge?.[knows]).toMatchObject(
      { directed: true },
    );
  });

  it('refuses making the edge type of a Family Pedigree directed', async () => {
    const { store, client } = openProtocol();
    const family = fixtureTypeId('edge', 'family_edge');

    const { error } = await safe(
      client.call('RefactorSetEdgeTypeDirection', {
        protocolId: PROTOCOL_ID,
        edgeTypeId: family,
        directed: true,
      }),
    );

    expect(error).toBeInstanceOf(ReferencesRemain);
    if (!(error instanceof ReferencesRemain)) return;
    const pedigree = getProtocol(store.getState())?.stages.find(
      (stage) => stage.type === 'FamilyPedigree',
    );
    expect(error.remaining).toEqual([
      {
        sectionId: sectionId({ kind: 'stage', stageId: pedigree?.id ?? '' }),
        path: ['edgeConfiguration', 'type'],
      },
    ]);
    expect(
      Object.hasOwn(
        getProtocol(store.getState())?.codebook.edge?.[family] ?? {},
        'directed',
      ),
    ).toBe(false);
  });

  it('answers a direction change refused for a pedigree and for its shape as the other hosts do', async () => {
    const { store, client } = openProtocol();
    const family = fixtureTypeId('edge', 'family_edge');
    const request = {
      edgeTypeId: family,
      directed: true,
      properties: { name: 42 },
    };
    const pedigree = getProtocol(store.getState())?.stages.find(
      (stage) => stage.type === 'FamilyPedigree',
    );
    const expected = {
      _tag: 'ReferencesRemain',
      remaining: [
        {
          sectionId: sectionId({ kind: 'stage', stageId: pedigree?.id ?? '' }),
          path: ['edgeConfiguration', 'type'],
        },
      ],
    };

    const architect = await safe(
      client.call('RefactorSetEdgeTypeDirection', {
        protocolId: PROTOCOL_ID,
        ...request,
        properties: Redacted.make(request.properties),
      }),
    );
    const inMemory = createInMemoryHost({
      sections: sectionsFromProtocol(allInterfaces),
    });
    const inMemoryAnswer = await safe(
      inMemory.adapter.rpcCall('RefactorSetEdgeTypeDirection', {
        protocolId: inMemory.protocolId,
        ...request,
        properties: Redacted.make(request.properties),
      }),
    );
    const plan = planEdgeTypeDirection(
      sectionsFromProtocol(allInterfaces),
      request,
    );

    expect(architect.error).toMatchObject(expected);
    expect(inMemoryAnswer.error).toMatchObject(expected);
    expect(plan).toEqual({
      status: 'referenced',
      remaining: expected.remaining,
    });
  });

  it('holds the lock table on the handlers rather than on a client', async () => {
    const store = configureStore({ reducer: rootReducer });
    store.dispatch(setActiveProtocolId(PROTOCOL_ID));
    store.dispatch(
      setActiveProtocol(CurrentProtocolSchema.parse(allInterfaces)),
    );
    class Reader extends Context.Service<Reader, ProtocolBuilderClient>()(
      'test/Reader',
    ) {}
    class Writer extends Context.Service<Writer, ProtocolBuilderClient>()(
      'test/Writer',
    ) {}
    const runtime = ManagedRuntime.make(
      Layer.mergeAll(
        Layer.effect(Reader)(makeInProcessClient(ProtocolBuilderGroup)),
        Layer.effect(Writer)(makeInProcessClient(ProtocolBuilderGroup)),
      ).pipe(
        Layer.provide(
          Layer.mergeAll(
            ArchitectHandlers(
              store,
              () => OTHER_TAB,
              new ResourceBridge(store),
            ),
            ArchitectHostSession,
          ),
        ),
      ),
    );
    runtimes.push(runtime);
    const reading: RpcAdapter<ProtocolBuilderRpcs> = makeRpcAdapter({
      runtime,
      client: Reader,
    });
    const writing: RpcAdapter<ProtocolBuilderRpcs> = makeRpcAdapter({
      runtime,
      client: Writer,
    });
    const reader = { call: reading.rpcCall };
    const writer = { call: writing.rpcCall };

    const held = await reader.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    await writer.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Written by the second client',
      }),
      revision: held.revision,
    });

    expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe(
      'Written by the second client',
    );
    const separate = clientOf(store);
    const { error } = await safe(
      separate.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: EGO_FORM,
        document: Redacted.make({
          id: EGO_FORM_STAGE_ID,
          type: 'EgoForm',
          label: 'No lock here',
        }),
        revision: held.revision,
      }),
    );
    expect(error).toBeInstanceOf(NotLockHolder);
  });

  /**
   * Architect has no staging area: `stage` imports and commits, and the
   * lifecycle's promise — that a cancelled edit leaves nothing behind — is kept
   * by `discard` taking back exactly what the edit brought in.
   */
  it('takes an imported resource back out when the edit is discarded', async () => {
    const { store, client } = openProtocol();
    const before = { ...getAssetManifest(store.getState()) };

    const staged = await client.call('ResourcesStage', {
      protocolId: PROTOCOL_ID,
      editId: EDIT,
      requestId: 'import-1',
      request: {
        kind: 'content',
        contentKind: 'image',
        name: Redacted.make('A photograph'),
        source: Redacted.make('photo.png'),
        contentType: 'image/png',
        bytes: Redacted.make(new Uint8Array([1, 2, 3])),
      },
    });

    expect(staged.status).toBe('ok');
    if (staged.status !== 'ok') return;
    const { id } = staged.data.descriptor;
    // Staged, not committed: the edit can still take it back, and a picker
    // asking which resources are the edit's own is asking about that.
    expect(staged.data.descriptor.status).toBe('staged');
    expect(getAssetManifest(store.getState())[id]).toBeDefined();
    expect(storedAssets.has(id)).toBe(true);

    const discarded = await client.call('ResourcesDiscard', {
      protocolId: PROTOCOL_ID,
      editId: EDIT,
    });

    // The whole answer is the status: a `data` key whose only value is
    // `undefined` is one a transport may drop and a schema then rejects.
    expect(discarded).toStrictEqual({ status: 'ok' });
    expect(getAssetManifest(store.getState())).toEqual(before);
    // Nothing in the protocol names the bytes any more, which is the condition
    // Architect's own orphan sweep collects them on.
    expect(Object.keys(getAssetManifest(store.getState()))).not.toContain(id);
  });

  /**
   * One researcher, one store — and still two edits: a codebook dialog over a
   * stage editor, or a second tab of the same protocol. Neither one's cancel
   * may take away the file the other is about to submit, so staging is scoped
   * to the edit here as it is on a multi-editor host.
   */
  it('keeps one edit’s imported resource out of the edit open beside it', async () => {
    const { store, client } = openProtocol();
    const id = await importResource(client);

    const listed = await client.call('ResourcesList', {
      protocolId: PROTOCOL_ID,
      editId: OTHER_EDIT,
    });
    const inspected = await client.call('ResourcesInspect', {
      protocolId: PROTOCOL_ID,
      editId: OTHER_EDIT,
      resourceId: id,
    });
    const discarded = await client.call('ResourcesDiscard', {
      protocolId: PROTOCOL_ID,
      editId: OTHER_EDIT,
      resourceId: id,
    });
    // The other edit's own cancel, which drops everything IT imported.
    await client.call('ResourcesDiscard', {
      protocolId: PROTOCOL_ID,
      editId: OTHER_EDIT,
    });

    if (listed.status !== 'ok') throw new Error('listing failed');
    expect(listed.data.resources.map((entry) => entry.id)).not.toContain(id);
    expect(inspected).toMatchObject({
      status: 'failed',
      failure: { reason: 'not-found' },
    });
    expect(discarded).toMatchObject({ status: 'failed' });
    // Still in the protocol, and still the importing edit's to take back.
    expect(getAssetManifest(store.getState())[id]).toBeDefined();
    const mine = await client.call('ResourcesList', {
      protocolId: PROTOCOL_ID,
      editId: EDIT,
      status: 'staged',
    });
    if (mine.status !== 'ok') throw new Error('listing failed');
    expect(mine.data.resources.map((entry) => entry.id)).toContain(id);
  });

  it('refuses a promotion naming a resource another edit imported', async () => {
    const { store, client } = openProtocol();
    const id = await importResource(client);
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });

    const { error, isSuccess } = await safe(
      client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: INFORMATION,
        document: Redacted.make({
          ...Redacted.value(held.document),
          label: 'Promotes another edit’s file',
        }),
        revision: held.revision,
        promote: { editId: OTHER_EDIT, resourceIds: [id] },
      }),
    );

    // A promotion takes the naming edit's own imports and no others: a dialog
    // saving over a stage editor must not commit what the editor imported and
    // has not saved.
    expect(isSuccess).toBe(false);
    expect(error).toBeInstanceOf(PromotionFailed);
    expect(error).toMatchObject({
      failure: { reason: 'not-found', resourceId: id },
    });
    expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe('Information');
    // And the file is still the importing edit's to take back.
    await client.call('ResourcesDiscard', {
      protocolId: PROTOCOL_ID,
      editId: EDIT,
    });
    expect(getAssetManifest(store.getState())[id]).toBeUndefined();
  });

  it('lists only what the protocol has committed when no edit is named', async () => {
    const { client } = openProtocol();
    const id = await importResource(client);

    const listed = await client.call('ResourcesList', {
      protocolId: PROTOCOL_ID,
    });

    // A caller that names no edit is asking what the protocol holds, and an
    // import nobody has saved yet is not part of it — however committed the
    // manifest underneath it happens to be.
    if (listed.status !== 'ok') throw new Error('listing failed');
    expect(listed.data.resources.map((entry) => entry.id)).not.toContain(id);
    expect(listed.data.resources.map((entry) => entry.status)).not.toContain(
      'staged',
    );
  });

  /**
   * Architect has one protocol open at a time, and a resource call names the
   * protocol it belongs to. A stage editor that closed with the protocol
   * behind it can still have an import or a cancel in flight, and the store it
   * would reach is whichever protocol the researcher opened next — so the call
   * is refused rather than served against the wrong protocol. Every other
   * procedure here refuses it already, and the contract declares the same
   * error on these five.
   */
  it('refuses a resource call naming a protocol that is no longer open', async () => {
    const { store, client } = openProtocol();
    const id = await importResource(client);
    const before = getAssetManifest(store.getState());

    store.dispatch(setActiveProtocolId('another-protocol'));

    const refused = await Promise.all([
      safe(
        client.call('ResourcesList', { protocolId: PROTOCOL_ID, editId: EDIT }),
      ),
      safe(
        client.call('ResourcesStage', {
          protocolId: PROTOCOL_ID,
          editId: EDIT,
          requestId: 'import-after-switch',
          request: {
            kind: 'content',
            contentKind: 'image',
            name: Redacted.make('A second photograph'),
            source: Redacted.make('other.png'),
            contentType: 'image/png',
            bytes: Redacted.make(new Uint8Array([4, 5, 6])),
          },
        }),
      ),
      safe(
        client.call('ResourcesDiscard', {
          protocolId: PROTOCOL_ID,
          editId: EDIT,
        }),
      ),
      safe(
        client.call('ResourcesInspect', {
          protocolId: PROTOCOL_ID,
          editId: EDIT,
          resourceId: id,
        }),
      ),
      safe(
        client.call('ResourcesPreview', {
          protocolId: PROTOCOL_ID,
          editId: EDIT,
          resourceId: id,
        }),
      ),
    ]);

    expect(
      refused.map((outcome) => outcome.error instanceof ProtocolNotFound),
    ).toEqual([true, true, true, true, true]);
    // Neither the import nor the discard reached the protocol that is open
    // now: the manifest is exactly what the refused calls found.
    expect(getAssetManifest(store.getState())).toEqual(before);
  });

  /**
   * Committed bytes are named by their content, not by the file the
   * researcher picked: two imports called `photo.png` are two assets, and a
   * protocol that carried both under one name could only export one of them.
   */
  it('records an imported file under its content hash, keeping the display name', async () => {
    const { store, client } = openProtocol();
    const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

    const staged = await client.call('ResourcesStage', {
      protocolId: PROTOCOL_ID,
      editId: EDIT,
      requestId: 'hashed-import',
      request: {
        kind: 'content',
        contentKind: 'image',
        name: Redacted.make('Nook'),
        source: Redacted.make('nook.png'),
        contentType: 'image/png',
        bytes: Redacted.make(bytes),
      },
    });

    // Worked out from the bytes here rather than read back off the host: a
    // host still recording the caller's filename fails this instead of
    // agreeing with itself.
    const source = `${createHash('sha256').update(bytes).digest('hex')}.png`;
    if (staged.status !== 'ok') throw new Error('staging failed');
    const id = staged.data.descriptor.id;
    expect(getAssetManifest(store.getState())[id]).toMatchObject({
      type: 'image',
      name: 'Nook',
      source,
    });
    const listed = await client.call('ResourcesList', {
      protocolId: PROTOCOL_ID,
      editId: EDIT,
      status: 'staged',
    });
    if (listed.status !== 'ok') throw new Error('listing failed');
    const stagedSource = staged.data.descriptor.source;
    expect(stagedSource && Redacted.value(stagedSource)).toBe('nook.png');
    expect(
      listed.data.resources.map((entry) => encodeDescriptor(entry)),
    ).toContainEqual(
      expect.objectContaining({ id, name: 'Nook', source: 'nook.png' }),
    );

    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const written = await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: held.document,
      revision: held.revision,
      promote: { editId: EDIT, resourceIds: [id] },
    });
    expect(written.promoted?.map((entry) => encodeDescriptor(entry))).toEqual([
      expect.objectContaining({ id, status: 'committed', source }),
    ]);
    const committed = await client.call('ResourcesList', {
      protocolId: PROTOCOL_ID,
      status: 'committed',
    });
    if (committed.status !== 'ok') throw new Error('listing failed');
    expect(
      committed.data.resources.map((entry) => encodeDescriptor(entry)),
    ).toContainEqual(expect.objectContaining({ id, source }));
  });

  /**
   * The retry a promotion-keyed record never covered: a write that promotes
   * nothing carried no key at all, so a second attempt wrote a second time.
   */
  it('replays a retried submit and a retried create that promote nothing', async () => {
    const { store, client } = openProtocol();
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const submitted = {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Saved without a promotion',
      }),
      revision: held.revision,
    };
    const written = await client.call('Submit', submitted);
    // The editor closed on the answer it never received, giving the lock back.
    await client.call('ReleaseLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const creating = {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'stage' as const,
      document: Redacted.make({
        type: 'Information',
        label: 'Made without a promotion',
        content: { [FIXTURE_LANGUAGE]: '# Made without a promotion' },
      }),
    };
    const created = await client.call('Create', creating);
    const afterFirst = stageIds(store);
    const stepsAfterFirst = undoDepth(store);

    const retriedSubmit = await client.call('Submit', submitted);
    const retriedCreate = await client.call('Create', creating);

    // A second submit would make a revision nothing changed in — and, with the
    // lock given back, be refused outright; a second create would leave the
    // protocol holding the stage twice.
    expect(retriedSubmit.revision).toEqual(written.revision);
    expect(retriedCreate.sectionId).toBe(created.sectionId);
    expect(retriedCreate.revision).toEqual(created.revision);
    expect(stageIds(store)).toEqual(afterFirst);
    // Nor is a replay an undoable step: nothing happened to undo.
    expect(undoDepth(store)).toBe(stepsAfterFirst);
  });

  it('keeps an imported resource the submit that names it promoted', async () => {
    const { store, client } = openProtocol();
    const id = await importResource(client);

    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const written = await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Names the photograph',
      }),
      revision: held.revision,
      promote: { editId: EDIT, resourceIds: [id] },
    });

    // The edit that brought the file in has ended in a save, so cancelling a
    // later edit must not take the saved protocol's resource away with it.
    expect(written.promoted?.map((entry) => entry.status)).toEqual([
      'committed',
    ]);
    await client.call('ResourcesDiscard', {
      protocolId: PROTOCOL_ID,
      editId: EDIT,
    });
    expect(getAssetManifest(store.getState())[id]).toBeDefined();
  });

  it('writes neither the stage nor the promotion when a promotion fails', async () => {
    const { store, client } = openProtocol();
    const id = await importResource(client);
    const manifest = { ...getAssetManifest(store.getState()) };

    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const { error, isSuccess } = await safe(
      client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: INFORMATION,
        document: Redacted.make({
          ...Redacted.value(held.document),
          label: 'Renamed beside a bad promotion',
        }),
        revision: held.revision,
        promote: { editId: EDIT, resourceIds: ['never-staged'] },
      }),
    );

    // The section and the resources it names are one revision or nothing.
    expect(isSuccess).toBe(false);
    expect(error).toBeInstanceOf(PromotionFailed);
    expect(error).toMatchObject({
      sectionId: INFORMATION,
      failure: { reason: 'not-found', resourceId: 'never-staged' },
    });
    expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe('Information');
    expect(getAssetManifest(store.getState())).toEqual(manifest);
    // The resource this edit imported is still the edit's to take back.
    await client.call('ResourcesDiscard', {
      protocolId: PROTOCOL_ID,
      editId: EDIT,
    });
    expect(getAssetManifest(store.getState())[id]).toBeUndefined();
  });

  it('replays what a retried promoting submit already wrote', async () => {
    const { store, client } = openProtocol();
    const id = await importResource(client);
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const promote = { editId: EDIT, resourceIds: [id] as const };
    // The id the retry repeats: one intent, asked twice, because the answer to
    // the first attempt can be lost on its way back.
    const requestId = nextRequestId();
    const written = await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId,
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Saved once',
      }),
      revision: held.revision,
      promote,
    });
    // The editor closed on the answer it never received, giving the lock back.
    await client.call('ReleaseLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });

    const retried = await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId,
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Saved once',
      }),
      revision: held.revision,
      promote,
    });

    // Refusing here would turn a save that succeeded into one the researcher
    // is told to discard a draft over.
    expect(retried.revision).toEqual(written.revision);
    expect(retried.promoted?.map((entry) => entry.id)).toEqual([id]);
    expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe('Saved once');
  });

  it('refuses a create while an editor holds the stage index', async () => {
    const { store, client } = openProtocol();
    const before = stageIds(store);
    await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: STAGE_ORDER_SECTION,
    });

    const { error, isSuccess } = await safe(
      client.call('Create', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        kind: 'stage',
        document: Redacted.make({
          type: 'Information',
          label: 'Refused',
          content: { [FIXTURE_LANGUAGE]: '# Refused' },
        }),
      }),
    );

    // The editor holding the index has a whole-section draft that does not
    // know about the new stage, and its next submit would take the pointer out
    // while leaving the stage behind — a protocol that cannot be assembled.
    expect(isSuccess).toBe(false);
    expect(error).toBeInstanceOf(SectionsLocked);
    expect(error).toMatchObject({
      blocked: [{ sectionId: STAGE_ORDER_SECTION }],
    });
    expect(stageIds(store)).toEqual(before);
  });

  it('deletes a retired resource with the submit, as one undoable step', async () => {
    const { store, client } = openProtocol();
    const id = await importResource(client);
    const promoting = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: promoting.document,
      revision: promoting.revision,
      promote: { editId: EDIT, resourceIds: [id] },
    });
    const depth = undoDepth(store);

    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    // The document is unchanged: the retirement alone is the write.
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: held.document,
      revision: held.revision,
      retire: [id, 'geo_data'],
    });

    const manifest = getAssetManifest(store.getState());
    expect(manifest[id]).toBeUndefined();
    expect(manifest.geo_data).toBeDefined();
    expect(undoDepth(store)).toBe(depth + 1);
    store.dispatch(timelineActions.undo());
    expect(getAssetManifest(store.getState())[id]).toBeDefined();
  });

  it('deletes a retired resource in the same undoable step as the edit', async () => {
    const { store, client } = openProtocol();
    const id = await importResource(client);
    const promoting = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: promoting.document,
      revision: promoting.revision,
      promote: { editId: EDIT, resourceIds: [id] },
    });
    const depth = undoDepth(store);
    const label = stageLabel(store, INFORMATION_STAGE_ID);

    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Edited',
      }),
      revision: held.revision,
      retire: [id],
    });

    expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe('Edited');
    expect(getAssetManifest(store.getState())[id]).toBeUndefined();
    expect(undoDepth(store)).toBe(depth + 1);
    store.dispatch(timelineActions.undo());
    expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe(label);
    expect(getAssetManifest(store.getState())[id]).toBeDefined();
  });

  it('discards an import the save left out in the same undoable step as the save', async () => {
    const { store, client } = openProtocol();
    const id = await importResource(client);
    const label = stageLabel(store, INFORMATION_STAGE_ID);
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Edited',
      }),
      revision: held.revision,
    });
    const depth = undoDepth(store);

    await client.call('ResourcesDiscard', {
      protocolId: PROTOCOL_ID,
      editId: EDIT,
      resourceId: id,
    });

    expect(getAssetManifest(store.getState())[id]).toBeUndefined();
    expect(undoDepth(store)).toBe(depth);
    store.dispatch(timelineActions.undo());
    expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe(label);
  });

  it('keeps a retired resource that an open edit has imported', async () => {
    const { store, client } = openProtocol();
    const id = await importResource(client, OTHER_EDIT);
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });

    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: held.document,
      revision: held.revision,
      retire: [id],
    });

    expect(getAssetManifest(store.getState())[id]).toBeDefined();
  });

  it('refuses a promoting submit while an editor holds the asset manifest', async () => {
    const { store, client } = openProtocol();
    const id = await importResource(client);
    await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: ASSETS_SECTION,
    });
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });

    const { error, isSuccess } = await safe(
      client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: INFORMATION,
        document: Redacted.make({
          ...Redacted.value(held.document),
          label: 'Renamed beside a promotion',
        }),
        revision: held.revision,
        promote: { editId: EDIT, resourceIds: [id] },
      }),
    );

    expect(isSuccess).toBe(false);
    expect(error).toBeInstanceOf(SectionsLocked);
    expect(error).toMatchObject({
      blocked: [{ sectionId: ASSETS_SECTION }],
    });
    expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe('Information');
    // Nothing was promoted, so the resource is still the edit's to take back.
    await client.call('ResourcesDiscard', {
      protocolId: PROTOCOL_ID,
      editId: EDIT,
    });
    expect(getAssetManifest(store.getState())[id]).toBeUndefined();
  });

  /**
   * A stage being ADDED has no revision to submit, so the create is the only
   * place a file imported while composing it can become the protocol's.
   */
  it('promotes an imported resource with the stage being created', async () => {
    const { store, client } = openProtocol();
    const id = await importResource(client);
    const template = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const { id: _id, ...withoutId } = Redacted.value(template.document);

    const created = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make({
        ...withoutId,
        label: 'Carries the photograph',
      }),
      promote: { editId: EDIT, resourceIds: [id] },
    });

    expect(created.promoted?.map((entry) => entry.status)).toEqual([
      'committed',
    ]);
    const stage = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: created.sectionId,
    });
    expect(stage.revision.sequence).toBe(created.revision.sequence);
    // The edit that brought the file in has ended in a create, so a later
    // cancel must not take the saved protocol's resource away with it.
    await client.call('ResourcesDiscard', {
      protocolId: PROTOCOL_ID,
      editId: EDIT,
    });
    expect(getAssetManifest(store.getState())[id]).toBeDefined();
  });

  it('replays the stage a retried create already made, rather than a second one', async () => {
    const { store, client } = openProtocol();
    const id = await importResource(client);
    const promote = { editId: EDIT, resourceIds: [id] as const };
    const document = Redacted.make({
      type: 'Information',
      label: 'Made once',
      content: { [FIXTURE_LANGUAGE]: '# Made once' },
    });
    const requestId = nextRequestId();
    const created = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId,
      kind: 'stage',
      document,
      promote,
    });
    const afterFirst = stageIds(store);

    const retried = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId,
      kind: 'stage',
      document,
      promote,
    });

    // A second create would mint a second stage id, and the retry would be
    // told about a stage its first attempt never made.
    expect(retried.sectionId).toBe(created.sectionId);
    expect(retried.revision).toEqual(created.revision);
    expect(stageIds(store)).toEqual(afterFirst);
  });

  it('creates no stage when the promotion it carries cannot be committed', async () => {
    const { store, client } = openProtocol();
    const before = stageIds(store);

    const { error, isSuccess } = await safe(
      client.call('Create', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        kind: 'stage',
        document: Redacted.make({
          type: 'Information',
          label: 'Never made',
          content: { [FIXTURE_LANGUAGE]: '# Never made' },
        }),
        promote: { editId: EDIT, resourceIds: ['never-staged'] },
      }),
    );

    expect(isSuccess).toBe(false);
    expect(error).toBeInstanceOf(PromotionFailed);
    // No section id: the host mints one only for a section it will write.
    expect(error).toEqual(
      new PromotionFailed({
        failure: {
          reason: 'not-found',
          message: 'no such staged resource',
          retryable: false,
          resourceId: 'never-staged',
        },
      }),
    );
    expect(stageIds(store)).toEqual(before);
  });

  it('removes a stage and its place in the stage index in one revision', async () => {
    const { store, client } = openProtocol();

    const deleted = await client.call('Delete', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });

    expect(stageIds(store)).not.toContain(INFORMATION_STAGE_ID);
    expect(deleted.changedSections).toEqual([INFORMATION, STAGE_ORDER_SECTION]);
    const order = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: STAGE_ORDER_SECTION,
    });
    // A pointer left behind, or a stage left out of the order, is a protocol
    // that cannot be assembled at all.
    expect(Redacted.value(order.document).stages).toEqual(stageIds(store));
    expect(order.revision.sequence).toBe(deleted.revision.sequence);
    const { error } = await safe(
      client.call('GetSection', {
        protocolId: PROTOCOL_ID,
        sectionId: INFORMATION,
      }),
    );
    expect(error).toBeInstanceOf(SectionNotFound);
  });

  it('refuses to delete a stage an editor still holds', async () => {
    const { store, client } = openProtocol();
    await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });

    const { error, isSuccess } = await safe(
      client.call('Delete', {
        protocolId: PROTOCOL_ID,
        sectionId: INFORMATION,
      }),
    );

    // The editor holding the stage would put it back with its next submit, so
    // its own session is no more allowed to delete it than anybody else is.
    expect(isSuccess).toBe(false);
    expect(error).toBeInstanceOf(SectionsLocked);
    expect(error).toMatchObject({
      blocked: [{ sectionId: INFORMATION }],
    });
    expect(stageIds(store)).toContain(INFORMATION_STAGE_ID);
  });

  it('refuses to delete a stage another stage is built on, naming where', async () => {
    const { store, client } = openProtocol();

    const { error, isSuccess } = await safe(
      client.call('Delete', {
        protocolId: PROTOCOL_ID,
        sectionId: sectionId({
          kind: 'stage',
          stageId: FAMILY_PEDIGREE_STAGE_ID,
        }),
      }),
    );

    // Naming the section is not enough: the dialog telling the researcher what
    // is in the way points at the field, so the path is part of the refusal.
    expect(isSuccess).toBe(false);
    expect(error).toBeInstanceOf(ReferencesRemain);
    expect(error).toEqual(
      new ReferencesRemain({
        remaining: [
          {
            sectionId: sectionId({
              kind: 'stage',
              stageId: NARRATIVE_PEDIGREE_STAGE_ID,
            }),
            path: ['sourceStageId'],
          },
        ],
      }),
    );
    expect(stageIds(store)).toContain(FAMILY_PEDIGREE_STAGE_ID);
  });

  /**
   * The dependants come from the schema's stage-reference tags rather than
   * from the two the map happens to guard, so a reference reached from a
   * path this host never enumerated refuses the deletion just the same.
   */
  it('refuses to delete a stage a skip destination points at', async () => {
    const { store, client } = openProtocol();
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        skipLogic: {
          action: 'SKIP',
          filter: {
            rules: [
              {
                type: 'node',
                id: createProtocolObjectId(),
                options: { operator: 'EXISTS' },
              },
            ],
          },
          destination: { type: 'stage', stageId: GEOSPATIAL_STAGE_ID },
        },
      }),
      revision: held.revision,
    });
    await client.call('ReleaseLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });

    const { error, isSuccess } = await safe(
      client.call('Delete', {
        protocolId: PROTOCOL_ID,
        sectionId: sectionId({ kind: 'stage', stageId: GEOSPATIAL_STAGE_ID }),
      }),
    );

    expect(isSuccess).toBe(false);
    expect(error).toBeInstanceOf(ReferencesRemain);
    expect(error).toEqual(
      new ReferencesRemain({
        remaining: [
          {
            sectionId: INFORMATION,
            path: ['skipLogic', 'destination', 'stageId'],
          },
        ],
      }),
    );
    expect(stageIds(store)).toContain(GEOSPATIAL_STAGE_ID);
  });

  // The interview has to end at a finish stage, so its only one stays; the
  // refusal names the stage order, the reference that is not taken out.
  it('refuses to delete the stage that ends the interview', async () => {
    const { store, client } = openProtocol();
    const finishIndex = stageIds(store).indexOf(FINISH_STAGE_ID);
    expect(finishIndex).toBe(stageIds(store).length - 1);

    const { error, isSuccess } = await safe(
      client.call('Delete', {
        protocolId: PROTOCOL_ID,
        sectionId: sectionId({ kind: 'stage', stageId: FINISH_STAGE_ID }),
      }),
    );

    expect(isSuccess).toBe(false);
    expect(error).toEqual(
      new ReferencesRemain({
        remaining: [
          {
            sectionId: sectionId({ kind: 'stageOrder' }),
            path: ['stages', finishIndex],
          },
        ],
      }),
    );
    expect(stageIds(store)).toContain(FINISH_STAGE_ID);
  });

  // A protocol always ends at its finish stages, which sit together at the
  // end, so a submit never turns a stage into one or a finish stage into
  // something else. A create may add another finish stage (see below).
  it.each([
    {
      direction: 'the finish stage into another kind of stage',
      stageId: FINISH_STAGE_ID,
      rewrite: (document: Readonly<Record<string, unknown>>) => ({
        id: document.id,
        type: 'Information',
        label: 'No longer the end',
        content: { [FIXTURE_LANGUAGE]: '# No longer the end' },
      }),
    },
    {
      direction: 'another stage into a second finish stage',
      stageId: INFORMATION_STAGE_ID,
      rewrite: (document: Readonly<Record<string, unknown>>) => ({
        id: document.id,
        type: 'FinishSession',
        label: 'A second end',
        mode: 'confirmation',
        content: { [FIXTURE_LANGUAGE]: '# # A second end\n\nThank you.' },
        finishedContent: {
          [FIXTURE_LANGUAGE]: 'This interview is finished.',
        },
        finishLabel: { [FIXTURE_LANGUAGE]: 'Finish' },
        finishConfirmation: { [FIXTURE_LANGUAGE]: 'Finish this interview?' },
        finishFailed: {
          [FIXTURE_LANGUAGE]: 'The interview could not be finished.',
        },
        outcome: 'completed',
      }),
    },
  ])(
    'refuses a submit that changes $direction',
    async ({ stageId, rewrite }) => {
      const { store, client } = openProtocol();
      const target = sectionId({ kind: 'stage', stageId });
      const before = getProtocol(store.getState())?.stages;
      const held = await client.call('AcquireLock', {
        protocolId: PROTOCOL_ID,
        sectionId: target,
      });

      const { error, isSuccess } = await safe(
        client.call('Submit', {
          protocolId: PROTOCOL_ID,
          requestId: nextRequestId(),
          sectionId: target,
          document: Redacted.make(rewrite(Redacted.value(held.document))),
          revision: held.revision,
        }),
      );

      expect(isSuccess).toBe(false);
      expect(error).toEqual(
        new InvalidShape({
          sectionId: target,
          issues: [
            {
              path: ['type'],
              message:
                'A stage cannot be changed into the finish stage, or the finish stage into another kind of stage.',
            },
          ],
        }),
      );
      expect(getProtocol(store.getState())?.stages).toEqual(before);
    },
  );

  it('creates a second finish stage at the end', async () => {
    const { store, client } = openProtocol();
    const before = stageIds(store);

    const created = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make({
        type: 'FinishSession',
        label: 'A second end',
        mode: 'automatic',
        content: {},
        finishedContent: {
          [FIXTURE_LANGUAGE]: 'This interview is finished.',
        },
        finishLabel: { [FIXTURE_LANGUAGE]: 'Finish' },
        finishConfirmation: { [FIXTURE_LANGUAGE]: 'Finish this interview?' },
        finishFailed: {
          [FIXTURE_LANGUAGE]: 'The interview could not be finished.',
        },
        outcome: 'ineligible',
      }),
    });

    const ref = parseSectionId(created.sectionId);
    const stageId = ref.kind === 'stage' ? ref.stageId : '';
    const stages = getProtocol(store.getState())?.stages ?? [];

    // Finish stages sit together at the end: the new one follows every stage
    // that was there, the existing finish stage included.
    expect(stageIds(store)).toEqual([...before, stageId]);
    expect(
      stages.filter(({ type }) => type === 'FinishSession').map(({ id }) => id),
    ).toEqual([FINISH_STAGE_ID, stageId]);
    expect(stages.at(-1)).toMatchObject({
      type: 'FinishSession',
      mode: 'automatic',
      outcome: 'ineligible',
    });
  });

  it('creates the ego codebook a protocol does not have yet', async () => {
    const { store, client } = openProtocol({ withEgo: false });
    expect(getProtocol(store.getState())?.codebook.ego).toBeUndefined();

    const created = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'codebookEgo',
      document: Redacted.make({
        variables: {
          [testVariableId('ego_age')]: {
            name: 'ego_age',
            type: 'number',
            component: 'Number',
          },
        },
      }),
    });

    // Adding the first ego attribute is what creates the section, and there is
    // no other way to bring one into being.
    expect(created.sectionId).toBe(sectionId({ kind: 'codebookEgo' }));
    expect(
      getProtocol(store.getState())?.codebook.ego?.variables,
    ).toMatchObject({ [testVariableId('ego_age')]: { name: 'ego_age' } });
  });

  it('writes an attribute onto a connection type created moments earlier, and names a list of values too short to hold', async () => {
    const { store, client } = openProtocol();
    const created = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'codebookEdge',
      document: Redacted.make({
        name: 'Edge',
        color: 'edge-color-seq-2',
        variables: {},
      }),
    });
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: created.sectionId,
    });
    const withScale = (options: readonly unknown[]) =>
      Redacted.make({
        ...Redacted.value(held.document),
        variables: {
          [testVariableId('f')]: {
            name: 'f',
            type: 'ordinal',
            options,
          },
        },
      });

    const refused = await safe(
      client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: created.sectionId,
        document: withScale([]),
        revision: held.revision,
      }),
    );
    expect(refused.isSuccess).toBe(false);
    expect(refused.error).toBeInstanceOf(InvalidShape);

    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: created.sectionId,
      document: withScale([
        {
          id: testOptionId(testVariableId('f'), 1),
          label: { [FIXTURE_LANGUAGE]: 'Some' },
          value: 1,
        },
        {
          id: testOptionId(testVariableId('f'), 2),
          label: { [FIXTURE_LANGUAGE]: 'Lots' },
          value: 2,
        },
      ]),
      revision: held.revision,
    });
    expect(
      Object.values(getProtocol(store.getState())?.codebook.edge ?? {}).find(
        (definition) => definition.name === 'Edge',
      )?.variables,
    ).toMatchObject({
      [testVariableId('f')]: { name: 'f', type: 'ordinal' },
    });
  });

  it('creates a layout under an id of its own, and renames it under its lock', async () => {
    const { store, client } = openProtocol();
    const layouts = () => getProtocol(store.getState())?.codebook.layouts;

    const created = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'codebookLayout',
      document: Redacted.make({ name: 'seating' }),
    });
    const ref = parseSectionId(created.sectionId);
    if (ref.kind !== 'codebookLayout') throw new Error('Not a layout section');
    expect(isVariableId(ref.layoutId)).toBe(true);
    expect(layouts()).toEqual({
      ...FIXTURE_LAYOUTS,
      [ref.layoutId]: { name: 'seating' },
    });

    const other = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'codebookLayout',
      document: Redacted.make({ name: 'stage' }),
    });
    const otherRef = parseSectionId(other.sectionId);
    if (otherRef.kind !== 'codebookLayout') {
      throw new Error('Not a layout section');
    }
    expect(otherRef.layoutId).not.toBe(ref.layoutId);
    expect(layouts()).toEqual({
      ...FIXTURE_LAYOUTS,
      [ref.layoutId]: { name: 'seating' },
      [otherRef.layoutId]: { name: 'stage' },
    });

    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: created.sectionId,
    });
    expect(Redacted.value(held.document)).toEqual({ name: 'seating' });
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: created.sectionId,
      document: Redacted.make({ name: 'tables' }),
      revision: held.revision,
    });
    expect(layouts()).toEqual({
      ...FIXTURE_LAYOUTS,
      [ref.layoutId]: { name: 'tables' },
      [otherRef.layoutId]: { name: 'stage' },
    });
  });

  it('deletes a layout as one undo step', async () => {
    const { store, client } = openProtocol();
    const created = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'codebookLayout',
      document: Redacted.make({ name: 'seating' }),
    });
    const depth = undoDepth(store);

    const deleted = await client.call('Delete', {
      protocolId: PROTOCOL_ID,
      sectionId: created.sectionId,
    });

    expect(deleted.changedSections).toEqual([created.sectionId]);
    expect(getProtocol(store.getState())?.codebook.layouts).toEqual(
      FIXTURE_LAYOUTS,
    );
    const { error } = await safe(
      client.call('GetSection', {
        protocolId: PROTOCOL_ID,
        sectionId: created.sectionId,
      }),
    );
    expect(error).toBeInstanceOf(SectionNotFound);
    expect(undoDepth(store)).toBe(depth + 1);
    store.dispatch(timelineActions.undo());
    expect(
      Object.values(getProtocol(store.getState())?.codebook.layouts ?? {}),
    ).toEqual([{ name: 'layout' }, { name: 'seating' }]);
  });

  it('refuses deleting a layout a stage names', async () => {
    const { store, client } = openProtocol();
    const layoutId = fixtureLayoutId('layout');
    const layout = sectionId({ kind: 'codebookLayout', layoutId });

    const { error } = await safe(
      client.call('Delete', { protocolId: PROTOCOL_ID, sectionId: layout }),
    );

    expect(error).toBeInstanceOf(ReferencesRemain);
    if (!(error instanceof ReferencesRemain)) return;
    expect(error.remaining).toEqual(
      expect.arrayContaining([
        {
          sectionId: sectionId({
            kind: 'stage',
            stageId: fixtureStageId('sociogram-1'),
          }),
          path: ['layout'],
        },
      ]),
    );
    expect(getProtocol(store.getState())?.codebook.layouts).toHaveProperty(
      layoutId,
    );
  });

  it('deletes a layout with the filter rule that names it, as one undo step', async () => {
    const { store, client } = openProtocol();
    const created = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'codebookLayout',
      document: Redacted.make({ name: 'seating' }),
    });
    const ref = parseSectionId(created.sectionId);
    if (ref.kind !== 'codebookLayout') throw new Error('Not a layout section');
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        skipLogic: {
          action: 'SKIP',
          filter: {
            join: 'OR',
            rules: [
              {
                id: testVariableId('placed rule'),
                type: 'node',
                options: {
                  type: PERSON_TYPE,
                  attribute: ref.layoutId,
                  operator: 'EXISTS',
                },
              },
              {
                id: KEPT_RULE,
                type: 'node',
                options: { type: PERSON_TYPE, operator: 'EXISTS' },
              },
            ],
          },
        },
      }),
      revision: held.revision,
    });
    await client.call('ReleaseLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });

    const layouts = () => getProtocol(store.getState())?.codebook.layouts;
    const skipLogic = () =>
      getProtocol(store.getState())?.stages.find(
        ({ id }) => id === INFORMATION_STAGE_ID,
      )?.skipLogic;
    const before = skipLogic();
    expect(before?.filter?.rules).toHaveLength(2);
    const depth = undoDepth(store);

    const deleted = await client.call('Delete', {
      protocolId: PROTOCOL_ID,
      sectionId: created.sectionId,
    });

    expect(deleted.changedSections).toEqual([created.sectionId, INFORMATION]);
    expect(layouts()).toEqual(FIXTURE_LAYOUTS);
    expect(skipLogic()?.filter?.rules.map(({ id }) => id)).toEqual([KEPT_RULE]);
    expect(undoDepth(store)).toBe(depth + 1);

    store.dispatch(timelineActions.undo());
    expect(layouts()).toHaveProperty(ref.layoutId, { name: 'seating' });
    expect(skipLogic()).toEqual(before);
  });

  it('deletes one layout of two, keeping the other', async () => {
    const { store, client } = openProtocol();
    const layouts = () => getProtocol(store.getState())?.codebook.layouts;
    const create = (name: string) =>
      client.call('Create', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        kind: 'codebookLayout',
        document: Redacted.make({ name }),
      });
    const layoutIdOf = (id: string) => {
      const ref = parseSectionId(id);
      if (ref.kind !== 'codebookLayout')
        throw new Error('Not a layout section');
      return ref.layoutId;
    };
    const deleting = await create('seating');
    const kept = await create('stage');
    const both = {
      ...FIXTURE_LAYOUTS,
      [layoutIdOf(deleting.sectionId)]: { name: 'seating' },
      [layoutIdOf(kept.sectionId)]: { name: 'stage' },
    };
    expect(layouts()).toEqual(both);

    const deleted = await client.call('Delete', {
      protocolId: PROTOCOL_ID,
      sectionId: deleting.sectionId,
    });

    expect(deleted.changedSections).toEqual([deleting.sectionId]);
    expect(layouts()).toEqual({
      ...FIXTURE_LAYOUTS,
      [layoutIdOf(kept.sectionId)]: { name: 'stage' },
    });
    const survivor = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: kept.sectionId,
    });
    expect(Redacted.value(survivor.document)).toEqual({ name: 'stage' });

    store.dispatch(timelineActions.undo());
    expect(layouts()).toEqual(both);
  });

  it('deletes a layout while an editor holds the stage order, which the delete does not write', async () => {
    const { store, client } = openProtocol();
    const created = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'codebookLayout',
      document: Redacted.make({ name: 'seating' }),
    });
    await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: STAGE_ORDER_SECTION,
    });

    const deleted = await client.call('Delete', {
      protocolId: PROTOCOL_ID,
      sectionId: created.sectionId,
    });

    expect(deleted.changedSections).toEqual([created.sectionId]);
    expect(getProtocol(store.getState())?.codebook.layouts).toEqual(
      FIXTURE_LAYOUTS,
    );
  });

  it('refuses to delete a layout an editor holds', async () => {
    const { store, client } = openProtocol();
    const created = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'codebookLayout',
      document: Redacted.make({ name: 'seating' }),
    });
    await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: created.sectionId,
    });

    const { error, isSuccess } = await safe(
      client.call('Delete', {
        protocolId: PROTOCOL_ID,
        sectionId: created.sectionId,
      }),
    );

    expect(isSuccess).toBe(false);
    expect(error).toBeInstanceOf(SectionsLocked);
    expect(error).toMatchObject({
      blocked: [{ sectionId: created.sectionId }],
    });
    expect(
      Object.values(getProtocol(store.getState())?.codebook.layouts ?? {}),
    ).toEqual([{ name: 'layout' }, { name: 'seating' }]);
  });

  it('refuses to delete a layout the protocol does not have', async () => {
    const { client } = openProtocol();

    const { error } = await safe(
      client.call('Delete', {
        protocolId: PROTOCOL_ID,
        sectionId: sectionId({
          kind: 'codebookLayout',
          layoutId: testVariableId('missing layout'),
        }),
      }),
    );

    expect(error).toBeInstanceOf(SectionNotFound);
  });

  it('refuses to create a layout whose document is not shaped like one', async () => {
    const { store, client } = openProtocol();

    const { error, isSuccess } = await safe(
      client.call('Create', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        kind: 'codebookLayout',
        document: Redacted.make({ name: 'seating', type: 'layout' }),
      }),
    );

    expect(isSuccess).toBe(false);
    expect(error).toBeInstanceOf(InvalidShape);
    expect(getProtocol(store.getState())?.codebook.layouts).toEqual(
      FIXTURE_LAYOUTS,
    );
  });

  describe('the section of the interview', () => {
    const INTERVIEW = sectionId({ kind: 'codebookInterview' });
    const SIZE = testVariableId('network size');
    const definition = {
      dynamicAttributes: {
        [SIZE]: { name: 'Network size', type: 'number', value: { number: 1 } },
      },
    };
    const interviewOf = (store: ArchitectStore) =>
      getProtocol(store.getState())?.codebook.interview;
    const created = async ({ client }: OpenProtocol) =>
      client.call('Create', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        kind: 'codebookInterview',
        document: Redacted.make(definition),
      });

    it('is created with the first dynamic attribute, and only once', async () => {
      const opened = openProtocol();
      expect(interviewOf(opened.store)).toBeUndefined();

      expect((await created(opened)).sectionId).toBe(INTERVIEW);
      expect(interviewOf(opened.store)).toEqual(definition);

      const { error } = await safe(created(opened));
      expect(error).toBeInstanceOf(SectionExists);
    });

    it('is removed by a write that leaves it empty, which Undo takes back', async () => {
      const opened = openProtocol();
      await created(opened);
      const held = await opened.client.call('AcquireLock', {
        protocolId: PROTOCOL_ID,
        sectionId: INTERVIEW,
      });
      const requestId = nextRequestId();
      const empty = {
        protocolId: PROTOCOL_ID,
        requestId,
        sectionId: INTERVIEW,
        document: Redacted.make({ dynamicAttributes: {} }),
        revision: held.revision,
      };

      const { revision } = await opened.client.call('Submit', empty);

      const codebook = getProtocol(opened.store.getState())?.codebook;
      expect(codebook).not.toHaveProperty('interview');
      expect(revision.sequence).toBeGreaterThan(held.revision.sequence);
      const { error } = await safe(
        opened.client.call('GetSection', {
          protocolId: PROTOCOL_ID,
          sectionId: INTERVIEW,
        }),
      );
      expect(error).toBeInstanceOf(SectionNotFound);

      opened.store.dispatch(timelineActions.undo());
      expect(interviewOf(opened.store)).toEqual(definition);
    });

    it('is created and removed with a stage that is saved', async () => {
      const { store, client } = openProtocol();
      const submitWith = async (document: Record<string, unknown>) => {
        const held = await client.call('AcquireLock', {
          protocolId: PROTOCOL_ID,
          sectionId: INFORMATION,
        });
        if (interviewOf(store) !== undefined) {
          await client.call('AcquireLock', {
            protocolId: PROTOCOL_ID,
            sectionId: INTERVIEW,
          });
        }
        await client.call('Submit', {
          protocolId: PROTOCOL_ID,
          requestId: nextRequestId(),
          sectionId: INFORMATION,
          document: held.document,
          revision: held.revision,
          codebook: [
            { sectionId: INTERVIEW, document: Redacted.make(document) },
          ],
        });
      };

      await submitWith(definition);
      expect(interviewOf(store)).toEqual(definition);

      await submitWith({});
      expect(getProtocol(store.getState())?.codebook).not.toHaveProperty(
        'interview',
      );
    });

    it('is refused when it is not shaped like one', async () => {
      const { store, client } = openProtocol();
      const { error } = await safe(
        client.call('Create', {
          protocolId: PROTOCOL_ID,
          requestId: nextRequestId(),
          kind: 'codebookInterview',
          document: Redacted.make({ variables: {} }),
        }),
      );
      expect(error).toBeInstanceOf(InvalidShape);
      expect(interviewOf(store)).toBeUndefined();
    });
  });

  it('refuses to create an ego codebook the protocol already has', async () => {
    const { store, client } = openProtocol();
    const before = getProtocol(store.getState())?.codebook.ego;

    const { error, isSuccess } = await safe(
      client.call('Create', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        kind: 'codebookEgo',
        document: Redacted.make({ variables: {} }),
      }),
    );

    expect(isSuccess).toBe(false);
    expect(error).toBeInstanceOf(SectionExists);
    expect(error).toMatchObject({
      sectionId: sectionId({ kind: 'codebookEgo' }),
    });
    expect(getProtocol(store.getState())?.codebook.ego).toEqual(before);
  });

  it('keeps a lock when the stream that reported it ends', async () => {
    const { store, client } = openProtocol();
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const stream = await open(client);

    // The stream ends, as a dropped socket ends it; the channel resumes on a
    // new one, and the editor behind it never stopped holding its draft.
    await stream.close();

    const written = await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Saved after the stream ended',
      }),
      revision: held.revision,
    });
    expect(written.revision.sequence).toBeGreaterThan(held.revision.sequence);
    expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe(
      'Saved after the stream ended',
    );
  });

  it('frees a released lock, and tells the stream it is free', async () => {
    const { store, client } = openProtocol();
    const stream = await openStream(client);
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    await client.call('ReleaseLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });

    await waitFor(
      () =>
        stream.seen.some(
          ({ event }) =>
            event.type === 'lock' &&
            event.sectionId === INFORMATION &&
            event.holder === undefined,
        ),
      'the release to reach the stream',
    );
    const { error, isSuccess } = await safe(
      client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: INFORMATION,
        document: Redacted.make({
          ...Redacted.value(held.document),
          label: 'Saved after the release',
        }),
        revision: held.revision,
      }),
    );
    expect(isSuccess).toBe(false);
    expect(error).toBeInstanceOf(NotLockHolder);
    expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe('Information');

    await client.call('Delete', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    expect(stageIds(store)).not.toContain(INFORMATION_STAGE_ID);
  });

  it('lists the committed asset manifest as resources', async () => {
    const { client } = openProtocol();

    const listed = await client.call('ResourcesList', {
      protocolId: PROTOCOL_ID,
    });

    expect(listed.status).toBe('ok');
    if (listed.status !== 'ok') return;
    expect(
      listed.data.resources.map(({ id, kind, status }) => ({
        id,
        kind,
        status,
      })),
    ).toEqual([
      { id: 'mapbox_token', kind: 'apikey', status: 'committed' },
      { id: 'geo_data', kind: 'geojson', status: 'committed' },
      { id: 'roster_data', kind: 'network', status: 'committed' },
    ]);
  });

  /**
   * `resourceIds` is the whole of what a write promotes, so a second secret
   * staged in the same edit and not named is still that edit's to take back —
   * which is what stops a cancelled edit leaving a credential behind.
   */
  it('promotes a staged secret once, and only what the write names', async () => {
    const { store, client } = openProtocol();
    const named = await client.call('ResourcesStage', {
      protocolId: PROTOCOL_ID,
      editId: EDIT,
      requestId: 'named-secret',
      request: {
        kind: 'secret',
        name: Redacted.make('Mapbox token'),
        value: Redacted.make('pk.named'),
      },
    });
    const unnamed = await client.call('ResourcesStage', {
      protocolId: PROTOCOL_ID,
      editId: EDIT,
      requestId: 'unnamed-secret',
      request: {
        kind: 'secret',
        name: Redacted.make('Another token'),
        value: Redacted.make('pk.unnamed'),
      },
    });
    if (named.status !== 'ok' || unnamed.status !== 'ok') {
      throw new Error('staging failed');
    }

    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const written = await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Names one of two secrets',
      }),
      revision: held.revision,
      promote: { editId: EDIT, resourceIds: [named.data.descriptor.id] },
    });

    expect(written.promoted?.map((entry) => entry.id)).toEqual([
      named.data.descriptor.id,
    ]);
    // The secret the write did not name is still this edit's to take back,
    // which is what stops a cancelled edit leaving a credential behind.
    expect(
      await client.call('ResourcesDiscard', {
        protocolId: PROTOCOL_ID,
        editId: EDIT,
        resourceId: unnamed.data.descriptor.id,
      }),
    ).toEqual({ status: 'ok' });
    const manifest = getAssetManifest(store.getState());
    expect(manifest[unnamed.data.descriptor.id]).toBeUndefined();
    expect(manifest[named.data.descriptor.id]).toMatchObject({
      type: 'apikey',
      name: 'Mapbox token',
      value: 'pk.named',
    });

    // And the editor can read the promoted key back, which is how the map
    // preview draws the map the participant will see.
    const inspected = await client.call('ResourcesInspect', {
      protocolId: PROTOCOL_ID,
      editId: EDIT,
      resourceId: named.data.descriptor.id,
    });
    const inspectedValue = inspected.status === 'ok' && inspected.data.value;
    expect(inspectedValue && Redacted.value(inspectedValue)).toBe('pk.named');
  });

  it('takes nothing from the last protocol into the next one opened', async () => {
    const { store, client } = openProtocol();
    // Held when the researcher goes back to the library — the release names
    // the protocol it was taken in, so once that protocol is closed there is
    // no call left that could give it back.
    await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: STAGE_ORDER_SECTION,
    });
    const stream = await openStream(client);
    const before = revisionsOf(stream.seen).length;

    const next = 'library-row-2';
    store.dispatch(setActiveProtocolId(next));
    store.dispatch(
      setActiveProtocol(CurrentProtocolSchema.parse(allInterfaces)),
    );

    const template = await client.call('GetSection', {
      protocolId: next,
      sectionId: INFORMATION,
    });
    const { id: _id, ...withoutId } = Redacted.value(template.document);
    const created = await client.call('Create', {
      protocolId: next,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make({
        ...withoutId,
        label: 'Added in the protocol opened next',
      }),
    });

    const ref = parseSectionId(created.sectionId);
    expect(stageIds(store)).toContain(ref.kind === 'stage' ? ref.stageId : '');
    // The watcher of the protocol before this one was ended rather than
    // handed this one's revisions.
    expect(revisionsOf(stream.seen)).toHaveLength(before);
  });

  it('refuses an import whose protocol was closed while its bytes were read', async () => {
    const { store, client } = openProtocol();
    const before = getAssetManifest(store.getState());
    const digest = globalThis.crypto.subtle.digest.bind(
      globalThis.crypto.subtle,
    );
    // The researcher closes the protocol while the file is being hashed,
    // which is the one part of an import long enough for them to. Pinned to
    // that moment rather than raced for it.
    const hashing = vi
      .spyOn(globalThis.crypto.subtle, 'digest')
      .mockImplementation((algorithm, data) => {
        store.dispatch(setActiveProtocolId('another-protocol'));
        return digest(algorithm as AlgorithmIdentifier, data as BufferSource);
      });

    try {
      const staged = await client.call('ResourcesStage', {
        protocolId: PROTOCOL_ID,
        editId: EDIT,
        requestId: 'import-across-a-switch',
        request: {
          kind: 'content',
          contentKind: 'image',
          name: Redacted.make('A photograph'),
          source: Redacted.make('photo.png'),
          contentType: 'image/png',
          bytes: Redacted.make(new Uint8Array([7, 7, 7])),
        },
      });
      expect(staged).toMatchObject({
        status: 'failed',
        failure: { reason: 'invalid-request' },
      });
    } finally {
      hashing.mockRestore();
    }

    // Nothing reached the protocol that is open now.
    expect(getAssetManifest(store.getState())).toEqual(before);
  });
  /**
   * Architect's saved copy is a library row one tab holds at a time. A tab that
   * has been demoted may read the protocol and may not write it: a write taken
   * here would look saved and be dropped, and — while a reclaim is blocked —
   * would additionally replace the codebook from a snapshot taken before the
   * other tab's edits.
   *
   * The lock table cannot answer for this on its own. It records the editors of
   * THIS tab, and every one of these calls is made by an editor that either
   * holds its own section or needs no lock at all, so each refusal below is
   * about the protocol rather than about the section.
   */
  describe('a tab that no longer holds the saved copy', () => {
    it('opens a stage read-only, naming the tab that has it', async () => {
      const { store, client } = openProtocol();
      store.dispatch(setProtocolLockState('open-elsewhere'));

      const opened = await client.call('AcquireLock', {
        protocolId: PROTOCOL_ID,
        sectionId: INFORMATION,
      });

      expect(opened.lock).toBe('readOnly');
      if (opened.lock !== 'readOnly') return;
      expect(
        opened.holder !== undefined &&
          Redacted.value(opened.holder.displayName),
      ).toBe(OTHER_TAB);
      expect(opened.reason).toEqual({ kind: 'ownOtherTab' });
      // The document still arrives: a demoted tab shows the researcher the
      // stage, it just cannot write it.
      expect(Redacted.value(opened.document).id).toBe(INFORMATION_STAGE_ID);
    });

    it('refuses a submit raised by an editor opened before the demotion', async () => {
      const { store, client } = openProtocol();
      const held = await client.call('AcquireLock', {
        protocolId: PROTOCOL_ID,
        sectionId: INFORMATION,
      });
      store.dispatch(setProtocolLockState('open-elsewhere'));

      const { error, isSuccess } = await safe(
        client.call('Submit', {
          protocolId: PROTOCOL_ID,
          requestId: nextRequestId(),
          sectionId: INFORMATION,
          document: Redacted.make({
            ...Redacted.value(held.document),
            label: 'Saved by a demoted tab',
          }),
          revision: held.revision,
        }),
      );

      expect(isSuccess).toBe(false);
      expect(error).toBeInstanceOf(NotLockHolder);
      const holder = error instanceof NotLockHolder ? error.holder : undefined;
      expect(holder && Redacted.value(holder.displayName)).toBe(OTHER_TAB);
      expect(stageLabel(store, INFORMATION_STAGE_ID)).not.toBe(
        'Saved by a demoted tab',
      );
    });

    it('refuses a create, so no stage is added the other tab would never see', async () => {
      const { store, client } = openProtocol();
      const before = stageIds(store);
      const template = await client.call('GetSection', {
        protocolId: PROTOCOL_ID,
        sectionId: INFORMATION,
      });
      const { id: _id, ...withoutId } = Redacted.value(template.document);
      store.dispatch(setProtocolLockState('reclaim-blocked'));

      const { error, isSuccess } = await safe(
        client.call('Create', {
          protocolId: PROTOCOL_ID,
          requestId: nextRequestId(),
          kind: 'stage',
          document: Redacted.make({
            ...withoutId,
            label: 'Added by a demoted tab',
          }),
          position: 0,
        }),
      );

      expect(isSuccess).toBe(false);
      expect(error).toBeInstanceOf(SectionsLocked);
      expect(
        error instanceof SectionsLocked
          ? error.blocked.map(
              ({ holder }) => holder && Redacted.value(holder.displayName),
            )
          : [],
      ).toEqual([OTHER_TAB]);
      expect(stageIds(store)).toEqual(before);
    });

    it('refuses a delete, so no stage is removed from a copy it cannot write', async () => {
      const { store, client } = openProtocol();
      store.dispatch(setProtocolLockState('open-elsewhere'));

      const { error, isSuccess } = await safe(
        client.call('Delete', {
          protocolId: PROTOCOL_ID,
          sectionId: INFORMATION,
        }),
      );

      expect(isSuccess).toBe(false);
      expect(error).toBeInstanceOf(SectionsLocked);
      expect(stageIds(store)).toContain(INFORMATION_STAGE_ID);
    });

    it('refuses a refactor, so the codebook keeps what it had', async () => {
      const { store, client } = openProtocol();
      store.dispatch(setProtocolLockState('open-elsewhere'));

      const { error, isSuccess } = await safe(
        client.call('RefactorDeleteVariable', {
          protocolId: PROTOCOL_ID,
          subject: { entity: 'node', type: PERSON_TYPE },
          variableId: testVariableId('unused-by-any-stage'),
        }),
      );

      expect(isSuccess).toBe(false);
      expect(error).toBeInstanceOf(SectionsLocked);
      expect(personVariables(store)[NAME_VARIABLE]).toBeDefined();
    });

    it('refuses an import, so no bytes are left behind for a save that cannot happen', async () => {
      const { store, client } = openProtocol();
      const before = getAssetManifest(store.getState());
      store.dispatch(setProtocolLockState('open-elsewhere'));

      const staged = await client.call('ResourcesStage', {
        protocolId: PROTOCOL_ID,
        editId: EDIT,
        requestId: 'import-while-demoted',
        request: {
          kind: 'content',
          contentKind: 'image',
          name: Redacted.make('A photograph'),
          source: Redacted.make('photo.png'),
          contentType: 'image/png',
          bytes: Redacted.make(new Uint8Array([1, 2, 3])),
        },
      });

      expect(staged).toMatchObject({
        status: 'failed',
        failure: { reason: 'read-only', retryable: false },
      });
      expect(getAssetManifest(store.getState())).toEqual(before);
    });
  });

  describe('the in-process client', () => {
    const run = <A, E>(
      client: TestClient,
      call: (host: ProtocolBuilderClient) => Effect.Effect<A, E>,
    ) =>
      client.runtime.runPromiseExit(Effect.flatMap(InProcessHostClient, call));

    it('hands a refusal back as the instance the handler raised, and streams the protocol', async () => {
      const { client } = openProtocol();
      const stream = await openStream(client);
      await client.call('AcquireLock', {
        protocolId: PROTOCOL_ID,
        sectionId: STAGE_ORDER_SECTION,
      });

      const exit = await run(client, (host) =>
        host('Create', {
          protocolId: PROTOCOL_ID,
          requestId: nextRequestId(),
          kind: 'stage',
          document: Redacted.make({
            type: 'Information',
            label: 'Refused',
            content: { [FIXTURE_LANGUAGE]: '# Refused' },
          }),
        }),
      );

      const refusal = Exit.isFailure(exit)
        ? Option.getOrUndefined(Cause.findErrorOption(exit.cause))
        : undefined;
      expect(refusal).toBeInstanceOf(SectionsLocked);
      expect(refusal).toMatchObject({
        _tag: 'SectionsLocked',
        blocked: [{ sectionId: STAGE_ORDER_SECTION }],
      });
      await waitFor(
        () => stream.seen.some((entry) => entry.event.type === 'lock'),
        'the lock to reach the stream',
      );
      const lock = stream.seen.find((entry) => entry.event.type === 'lock');
      expect(lock?.event).toMatchObject({ sectionId: STAGE_ORDER_SECTION });
      expect(lock?.cursor).toEqual(expect.any(String));
    });

    it('dies, rather than refuses, on a Delete naming a section that is not a stage', async () => {
      const { store, client } = openProtocol();

      const exit = await run(client, (host) =>
        host('Delete', { protocolId: PROTOCOL_ID, sectionId: PERSON }),
      );

      expect(Exit.isFailure(exit)).toBe(true);
      if (!Exit.isFailure(exit)) return;
      expect(Cause.hasDies(exit.cause)).toBe(true);
      expect(Cause.hasFails(exit.cause)).toBe(false);
      expect(String(Cause.squash(exit.cause))).toContain(
        'Schema validation failed',
      );
      expect(
        getProtocol(store.getState())?.codebook.node?.[PERSON_TYPE],
      ).toBeDefined();
    });

    it('stops listening to the store once its runtime is disposed', async () => {
      const { store, client } = openProtocol();
      const subscribe = store.subscribe;
      const released = vi.fn();
      const subscribed = vi
        .spyOn(store, 'subscribe')
        .mockImplementation((listener) => {
          const unsubscribe = subscribe(listener);
          return () => {
            released();
            unsubscribe();
          };
        });

      await client.call('ListSections', { protocolId: PROTOCOL_ID });
      expect(subscribed).toHaveBeenCalled();
      expect(released).not.toHaveBeenCalled();

      await client.runtime.dispose();
      expect(released).toHaveBeenCalledTimes(subscribed.mock.calls.length);
    });

    it('fails the stream when the protocol watch it reads from fails', async () => {
      const watch = vi
        .spyOn(ProtocolRevisions.prototype, 'watch')
        // oxlint-disable-next-line require-yield
        .mockImplementation(async function* () {
          throw new Error('the watch failed');
        });
      const { client } = openProtocol();

      const exit = await run(client, (host) =>
        Stream.runDrain(
          host('WatchProtocol', { protocolId: PROTOCOL_ID }),
        ).pipe(Effect.timeoutOption('2 seconds')),
      );
      watch.mockRestore();

      expect(Exit.isFailure(exit)).toBe(true);
      if (!Exit.isFailure(exit)) return;
      expect(String(Cause.squash(exit.cause))).toContain('the watch failed');
    });

    it('keeps a defect on the call that raised it, leaving the stream open', async () => {
      const { store, client } = openProtocol();
      const stream = await openStream(client);

      const listing = vi
        .spyOn(ProtocolRevisions.prototype, 'sectionIds')
        .mockImplementation(() => {
          throw new Error('the list failed');
        });
      const exit = await run(client, (host) =>
        host('ListSections', { protocolId: PROTOCOL_ID }),
      );
      listing.mockRestore();
      expect(Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true);

      const held = await client.call('AcquireLock', {
        protocolId: PROTOCOL_ID,
        sectionId: INFORMATION,
      });
      await client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: INFORMATION,
        document: Redacted.make({
          ...Redacted.value(held.document),
          label: 'Written after a defect',
        }),
        revision: held.revision,
      });

      expect(stageLabel(store, INFORMATION_STAGE_ID)).toBe(
        'Written after a defect',
      );
      await waitFor(
        () => revisionsOf(stream.seen).length > 0,
        'the revision to reach the stream',
      );
    });
  });
});

describe('shared words saved with a stage', () => {
  const MAP = sectionId({ kind: 'stage', stageId: GEOSPATIAL_STAGE_ID });

  /** The researcher's wording for the message a failed map search shows. */
  const REWORDED = { [FIXTURE_LANGUAGE]: 'No place matched that search' };

  const searchFailed = (store: ArchitectStore): unknown =>
    getProtocol(store.getState())?.interfaceText?.geospatial?.searchFailed;

  const allowsSearch = (store: ArchitectStore, stageId: string): unknown => {
    const stage = getProtocol(store.getState())?.stages.find(
      ({ id }) => id === stageId,
    );
    return stage !== undefined && 'mapOptions' in stage
      ? stage.mapOptions.allowSearch
      : undefined;
  };

  /** The map stage as its editor holds it, with search turned on. */
  const withSearch = (
    document: Redacted.Redacted<Record<string, unknown>>,
  ): Record<string, unknown> => {
    const stage = Redacted.value(document);
    const mapOptions =
      typeof stage.mapOptions === 'object' && stage.mapOptions !== null
        ? stage.mapOptions
        : {};
    return { ...stage, mapOptions: { ...mapOptions, allowSearch: true } };
  };

  it('writes the stage and its words in one revision, undone as one step', async () => {
    const { store, client } = openProtocol();
    expect(searchFailed(store)).toBeUndefined();
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: MAP,
    });

    const { revision } = await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: MAP,
      document: Redacted.make(withSearch(held.document)),
      revision: held.revision,
      interfaceText: [
        { group: 'geospatial', key: 'searchFailed', value: REWORDED },
      ],
    });

    expect(allowsSearch(store, GEOSPATIAL_STAGE_ID)).toBe(true);
    expect(searchFailed(store)).toEqual(REWORDED);
    const settings = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: SETTINGS,
    });
    expect(settings.revision.sequence).toBe(revision.sequence);
    expect(undoDepth(store)).toBe(1);

    store.dispatch(timelineActions.undo());
    expect(allowsSearch(store, GEOSPATIAL_STAGE_ID)).not.toBe(true);
    expect(searchFailed(store)).toBeUndefined();
  });

  it('writes a created stage and its words in one revision, undone as one step', async () => {
    const { store, client } = openProtocol();
    const template = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: MAP,
    });
    const { id: _id, ...withoutId } = withSearch(template.document);

    const created = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make(withoutId),
      position: 0,
      interfaceText: [
        { group: 'geospatial', key: 'searchFailed', value: REWORDED },
      ],
    });

    const ref = parseSectionId(created.sectionId);
    const stageId = ref.kind === 'stage' ? ref.stageId : '';
    expect(allowsSearch(store, stageId)).toBe(true);
    expect(searchFailed(store)).toEqual(REWORDED);
    const settings = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: SETTINGS,
    });
    expect(settings.revision.sequence).toBe(created.revision.sequence);
    expect(undoDepth(store)).toBe(1);

    store.dispatch(timelineActions.undo());
    expect(stageIds(store)).not.toContain(stageId);
    expect(searchFailed(store)).toBeUndefined();
  });

  it('writes neither the stage nor its words when the words cannot be saved', async () => {
    const { store, client } = openProtocol();
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: MAP,
    });

    const { error } = await safe(
      client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: MAP,
        document: Redacted.make(withSearch(held.document)),
        revision: held.revision,
        interfaceText: [
          {
            group: 'geospatial',
            key: 'searchFailed',
            value: { [FIXTURE_LANGUAGE]: ' ' },
          },
        ],
      }),
    );

    expect(error).toBeInstanceOf(InvalidShape);
    expect(error instanceof InvalidShape && error.sectionId).toBe(SETTINGS);
    expect(allowsSearch(store, GEOSPATIAL_STAGE_ID)).not.toBe(true);
    expect(searchFailed(store)).toBeUndefined();
    expect(undoDepth(store)).toBe(0);
  });

  it('refuses the words while an editor holds the settings', async () => {
    const { store, client } = openProtocol();
    await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: SETTINGS,
    });
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: MAP,
    });

    const { error } = await safe(
      client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: MAP,
        document: Redacted.make(withSearch(held.document)),
        revision: held.revision,
        interfaceText: [
          { group: 'geospatial', key: 'searchFailed', value: REWORDED },
        ],
      }),
    );

    expect(error).toBeInstanceOf(SectionsLocked);
    expect(error).toMatchObject({ blocked: [{ sectionId: SETTINGS }] });
    expect(allowsSearch(store, GEOSPATIAL_STAGE_ID)).not.toBe(true);
    expect(searchFailed(store)).toBeUndefined();
  });
});

describe('codebook sections saved with a stage', () => {
  const NEW_TYPE = sectionId({ kind: 'codebookNode', typeId: INVENTED_TYPE });
  const INVENTED = withDefaultNodeLabel({
    name: 'Invented',
    color: 'node-color-seq-2',
    icon: 'add-a-person',
    shape: { default: 'circle' },
    variables: {},
  });

  const personColor = (store: ArchitectStore): unknown =>
    getProtocol(store.getState())?.codebook.node?.[PERSON_TYPE]?.color;

  /** The person type with its colour changed, as a stage editor leaves it. */
  const recoloured = async (client: TestClient) => {
    const held = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: PERSON,
    });
    return { ...Redacted.value(held.document), color: 'node-color-seq-5' };
  };

  it('writes the stage and a changed codebook section in one revision, undone as one step', async () => {
    const { store, client } = openProtocol();
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: PERSON,
    });
    const document = await recoloured(client);

    const { revision } = await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Relabelled',
      }),
      revision: held.revision,
      codebook: [{ sectionId: PERSON, document: Redacted.make(document) }],
    });

    expect(personColor(store)).toBe('node-color-seq-5');
    const person = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: PERSON,
    });
    expect(person.revision.sequence).toBe(revision.sequence);
    expect(undoDepth(store)).toBe(1);

    store.dispatch(timelineActions.undo());
    expect(personColor(store)).not.toBe('node-color-seq-5');
  });

  it('creates a node type the protocol does not hold', async () => {
    const { store, client } = openProtocol();
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });

    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: held.document,
      revision: held.revision,
      codebook: [{ sectionId: NEW_TYPE, document: Redacted.make(INVENTED) }],
    });

    expect(
      getProtocol(store.getState())?.codebook.node?.[INVENTED_TYPE]?.name,
    ).toBe('Invented');
    const created = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: NEW_TYPE,
    });
    expect(created.revision.sequence).toBeGreaterThan(0n);
  });

  it('writes a layout the stage’s editor created, undone with the stage', async () => {
    const { store, client } = openProtocol();
    const layoutId = testVariableId('seating layout');
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });

    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: held.document,
      revision: held.revision,
      codebook: [
        {
          sectionId: sectionId({ kind: 'codebookLayout', layoutId }),
          document: Redacted.make({ name: 'seating' }),
        },
      ],
    });

    expect(getProtocol(store.getState())?.codebook.layouts).toEqual({
      ...FIXTURE_LAYOUTS,
      [layoutId]: { name: 'seating' },
    });
    expect(undoDepth(store)).toBe(1);
    store.dispatch(timelineActions.undo());
    expect(getProtocol(store.getState())?.codebook.layouts).toEqual(
      FIXTURE_LAYOUTS,
    );
  });

  it('writes a layout the stage’s editor created beside the layouts the protocol has', async () => {
    const { store, client } = openProtocol();
    const layouts = () => getProtocol(store.getState())?.codebook.layouts;
    const existing = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'codebookLayout',
      document: Redacted.make({ name: 'stage' }),
    });
    const existingRef = parseSectionId(existing.sectionId);
    if (existingRef.kind !== 'codebookLayout') {
      throw new Error('Not a layout section');
    }
    const layoutId = testVariableId('seating layout');
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });

    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: held.document,
      revision: held.revision,
      codebook: [
        {
          sectionId: sectionId({ kind: 'codebookLayout', layoutId }),
          document: Redacted.make({ name: 'seating' }),
        },
      ],
    });

    expect(layouts()).toEqual({
      ...FIXTURE_LAYOUTS,
      [existingRef.layoutId]: { name: 'stage' },
      [layoutId]: { name: 'seating' },
    });
    store.dispatch(timelineActions.undo());
    expect(layouts()).toEqual({
      ...FIXTURE_LAYOUTS,
      [existingRef.layoutId]: { name: 'stage' },
    });
  });

  it.each([
    [
      'a layout',
      sectionId({ kind: 'codebookLayout', layoutId: 'seating' }),
      { name: 'seating' },
    ],
    [
      'a node type',
      sectionId({ kind: 'codebookNode', typeId: 'invented' }),
      INVENTED,
    ],
  ])(
    'refuses %s the stage’s editor created under an id that is not a UUID, and writes nothing',
    async (_, staged, document) => {
      const { store, client } = openProtocol();
      const before = getProtocol(store.getState())?.codebook;
      const held = await client.call('AcquireLock', {
        protocolId: PROTOCOL_ID,
        sectionId: INFORMATION,
      });

      const { error } = await safe(
        client.call('Submit', {
          protocolId: PROTOCOL_ID,
          requestId: nextRequestId(),
          sectionId: INFORMATION,
          document: held.document,
          revision: held.revision,
          codebook: [{ sectionId: staged, document: Redacted.make(document) }],
        }),
      );

      expect(error).toBeInstanceOf(InvalidShape);
      expect(error instanceof InvalidShape && error.sectionId).toBe(staged);
      expect(getProtocol(store.getState())?.codebook).toEqual(before);
      expect(undoDepth(store)).toBe(0);
    },
  );

  it('writes a created stage with its codebook', async () => {
    const { store, client } = openProtocol();
    const template = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const { id: _id, ...withoutId } = Redacted.value(template.document);

    const created = await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make(withoutId),
      position: 0,
      codebook: [{ sectionId: NEW_TYPE, document: Redacted.make(INVENTED) }],
    });

    expect(
      getProtocol(store.getState())?.codebook.node?.[INVENTED_TYPE],
    ).toBeDefined();
    const type = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: NEW_TYPE,
    });
    expect(type.revision.sequence).toBe(created.revision.sequence);
    expect(undoDepth(store)).toBe(1);
  });

  it('deletes a retired resource with a created stage, as one undoable step', async () => {
    const { store, client } = openProtocol();
    const id = await importResource(client);
    const promoting = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: promoting.document,
      revision: promoting.revision,
      promote: { editId: EDIT, resourceIds: [id] },
    });
    const depth = undoDepth(store);
    const before = stageIds(store);
    const template = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const { id: _id, ...withoutId } = Redacted.value(template.document);

    await client.call('Create', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make(withoutId),
      position: 0,
      codebook: [{ sectionId: NEW_TYPE, document: Redacted.make(INVENTED) }],
      retire: [id, 'geo_data'],
    });

    const manifest = getAssetManifest(store.getState());
    expect(manifest[id]).toBeUndefined();
    expect(manifest.geo_data).toBeDefined();
    expect(stageIds(store)).toHaveLength(before.length + 1);
    expect(undoDepth(store)).toBe(depth + 1);
    store.dispatch(timelineActions.undo());
    expect(stageIds(store)).toEqual(before);
    expect(getAssetManifest(store.getState())[id]).toBeDefined();
  });

  it('writes nothing when a codebook section is malformed', async () => {
    const { store, client } = openProtocol();
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const document = {
      ...Redacted.value(held.document),
      label: 'Relabelled',
    };

    const { error } = await safe(
      client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: INFORMATION,
        document: Redacted.make(document),
        revision: held.revision,
        codebook: [
          {
            sectionId: NEW_TYPE,
            document: Redacted.make({ name: 7 }),
          },
        ],
      }),
    );

    expect(error).toBeInstanceOf(InvalidShape);
    expect(error instanceof InvalidShape && error.sectionId).toBe(NEW_TYPE);
    expect(stageLabel(store, INFORMATION_STAGE_ID)).not.toBe('Relabelled');
    expect(
      getProtocol(store.getState())?.codebook.node?.[INVENTED_TYPE],
    ).toBeUndefined();
    expect(undoDepth(store)).toBe(0);
  });

  it('refuses a codebook on a section that is not a stage', async () => {
    const { store, client } = openProtocol();
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: PERSON,
    });

    const { error } = await safe(
      client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: PERSON,
        document: held.document,
        revision: held.revision,
        codebook: [{ sectionId: NEW_TYPE, document: Redacted.make(INVENTED) }],
      }),
    );

    expect(error).toBeInstanceOf(InvalidShape);
    expect(
      getProtocol(store.getState())?.codebook.node?.[INVENTED_TYPE],
    ).toBeUndefined();
  });

  it('refuses the write while the protocol is held in another tab', async () => {
    const { store, client } = openProtocol();
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    store.dispatch(setProtocolLockState('open-elsewhere'));

    const { error } = await safe(
      client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: INFORMATION,
        document: held.document,
        revision: held.revision,
        codebook: [{ sectionId: NEW_TYPE, document: Redacted.make(INVENTED) }],
      }),
    );

    expect(error).toBeInstanceOf(NotLockHolder);
    expect(
      getProtocol(store.getState())?.codebook.node?.[INVENTED_TYPE],
    ).toBeUndefined();
  });

  it('does not skip a submit whose stage is unchanged but carries a codebook', async () => {
    const { store, client } = openProtocol();
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: PERSON,
    });

    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: held.document,
      revision: held.revision,
      codebook: [
        {
          sectionId: PERSON,
          document: Redacted.make(await recoloured(client)),
        },
      ],
    });

    expect(personColor(store)).toBe('node-color-seq-5');
  });

  const REFUSAL = /changed since you read it/;

  it('refuses an existing codebook section the writer does not hold, writing nothing', async () => {
    const { store, client } = openProtocol();
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const document = await recoloured(client);

    const { error } = await safe(
      client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: INFORMATION,
        document: Redacted.make({
          ...Redacted.value(held.document),
          label: 'Relabelled',
        }),
        revision: held.revision,
        codebook: [{ sectionId: PERSON, document: Redacted.make(document) }],
      }),
    );

    expect(error).toBeInstanceOf(InvalidShape);
    expect(error instanceof InvalidShape && error.sectionId).toBe(PERSON);
    expect(error instanceof InvalidShape && error.issues[0]?.message).toMatch(
      REFUSAL,
    );
    expect(personColor(store)).not.toBe('node-color-seq-5');
    expect(stageLabel(store, INFORMATION_STAGE_ID)).not.toBe('Relabelled');
    expect(undoDepth(store)).toBe(0);
  });

  it('refuses a section someone else created after the writer found it missing', async () => {
    const { store, client } = openProtocol();
    const held = await client.call('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    // The first save creates the section; the writer of the second read the
    // protocol before it and sends its own copy as a creation too.
    await client.call('Submit', {
      protocolId: PROTOCOL_ID,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: held.document,
      revision: held.revision,
      codebook: [{ sectionId: NEW_TYPE, document: Redacted.make(INVENTED) }],
    });

    const { error } = await safe(
      client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: INFORMATION,
        document: Redacted.make({
          ...Redacted.value(held.document),
          label: 'Relabelled',
        }),
        revision: held.revision,
        codebook: [
          {
            sectionId: NEW_TYPE,
            document: Redacted.make({ ...INVENTED, name: 'Second' }),
          },
        ],
      }),
    );

    expect(error).toBeInstanceOf(InvalidShape);
    expect(error instanceof InvalidShape && error.sectionId).toBe(NEW_TYPE);
    expect(
      getProtocol(store.getState())?.codebook.node?.[INVENTED_TYPE]?.name,
    ).toBe('Invented');
    expect(stageLabel(store, INFORMATION_STAGE_ID)).not.toBe('Relabelled');
  });

  it('refuses the same on a create', async () => {
    const { store, client } = openProtocol();
    const template = await client.call('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: INFORMATION,
    });
    const { id: _id, ...withoutId } = Redacted.value(template.document);
    const stagesBefore = stageIds(store);

    const { error } = await safe(
      client.call('Create', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        kind: 'stage',
        document: Redacted.make(withoutId),
        position: 0,
        codebook: [{ sectionId: PERSON, document: Redacted.make(INVENTED) }],
      }),
    );

    expect(error).toBeInstanceOf(InvalidShape);
    expect(error instanceof InvalidShape && error.sectionId).toBe(PERSON);
    expect(stageIds(store)).toEqual(stagesBefore);
  });

  describe('stored as a direct codebook write stores it', () => {
    type Carried = Readonly<{
      sectionId: ReturnType<typeof sectionId>;
      document: Readonly<Record<string, unknown>>;
    }>;
    const carry = async (
      client: TestClient,
      [first, ...rest]: readonly [Carried, ...Carried[]],
    ) => {
      const sent = ({ sectionId: id, document }: Carried) => ({
        sectionId: id,
        document: Redacted.make(document),
      });
      const held = await client.call('AcquireLock', {
        protocolId: PROTOCOL_ID,
        sectionId: INFORMATION,
      });
      await client.call('Submit', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        sectionId: INFORMATION,
        document: held.document,
        revision: held.revision,
        codebook: [sent(first), ...rest.map(sent)],
      });
    };

    it('gives a carried new connection type the next category colour, as a direct create does', async () => {
      const { store, client } = openProtocol();
      const edges = () => getProtocol(store.getState())?.codebook.edge ?? {};
      const before = Object.keys(edges()).length;
      const direct = await client.call('Create', {
        protocolId: PROTOCOL_ID,
        requestId: nextRequestId(),
        kind: 'codebookEdge',
        document: Redacted.make({ name: 'Direct edge', variables: {} }),
      });
      const directRef = parseSectionId(direct.sectionId);
      if (directRef.kind !== 'codebookEdge') throw new Error('not an edge');
      const carriedId = sectionId({
        kind: 'codebookEdge',
        typeId: testTypeId('carried-edge'),
      });

      await carry(client, [
        {
          sectionId: carriedId,
          document: { name: 'Carried edge', variables: {} },
        },
      ]);

      const stored = edges()[testTypeId('carried-edge')];
      expect(stored?.name).toBe('Carried edge');
      expect(edges()[directRef.typeId]?.name).toBe('Direct edge');
      expect(stored?.color).toBe(
        EdgeColorSequence[(before + 1) % EdgeColorSequence.length],
      );
      expect(edges()[directRef.typeId]?.color).toBe(
        EdgeColorSequence[before % EdgeColorSequence.length],
      );
    });

    it('keeps the colour a carried connection type names', async () => {
      const { store, client } = openProtocol();
      await carry(client, [
        {
          sectionId: sectionId({
            kind: 'codebookEdge',
            typeId: testTypeId('named-color'),
          }),
          document: {
            name: 'Coloured',
            color: 'edge-color-seq-1',
            variables: {},
          },
        },
      ]);

      expect(
        getProtocol(store.getState())?.codebook.edge?.[
          testTypeId('named-color')
        ]?.color,
      ).toBe('edge-color-seq-1');
    });
  });
});
