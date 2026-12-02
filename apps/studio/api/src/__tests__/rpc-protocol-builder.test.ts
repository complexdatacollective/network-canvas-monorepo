import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  Cause,
  type Context,
  type Effect,
  Exit,
  Option,
  Redacted,
} from 'effect';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  CurrentProtocolSchema,
  createVariableId,
  getStageNodeTypes,
  isEntityTypeId,
  isVariableId,
} from '@codaco/protocol-validation';
import { parseSectionId } from '@codaco/studio-sync/taxonomy';

import { createStudio, type Studio } from '../app.ts';
import { resolve as resolveEnv } from '../env/resolve.ts';
import { collectLogs } from '../platform/__tests__/support/logs.ts';
import { REAUTHORIZE_MS } from '../protocol-builder/handlers.ts';
import { type StudioServices } from '../rpc/deps.ts';
import { authServiceStub } from './support/auth.ts';
import {
  ownerAffected,
  type TestDatabaseRuntime,
  testDb,
} from './support/database.ts';
import {
  ADA,
  ASSETS,
  callerOf,
  EDIT,
  inEnglish,
  formFields,
  GRACE,
  setupProtocolBuilderSuite,
  sid,
  STAGE_ORDER,
  stageSection,
  until,
  type VariableReference,
} from './support/protocol-builder-suite.ts';
import {
  createProtocolBuilderClient,
  makeShiftableClock,
  makeSpanCounter,
  type ProtocolBuilderTestClient,
} from './support/protocol-builder.ts';
import { expectRpcFailure } from './support/rpc.ts';
import {
  limiterWithoutStore,
  openRateLimitStore,
  reachableRedis,
  REDIS_DATABASES,
} from './support/valkey.ts';

const limiterUrl = await reachableRedis(REDIS_DATABASES.protocolBuilder);

const SAMPLE = CurrentProtocolSchema.parse(
  JSON.parse(
    readFileSync(
      fileURLToPath(import.meta.resolve('@codaco/protocols/sample')),
      'utf8',
    ),
  ),
);

// The sample protocol's finish stages, in order: its main ending, then the one
// participants who decline consent are sent to.
const ENDINGS = SAMPLE.stages
  .filter((stage) => stage.type === 'FinishSession')
  .map((stage) => stage.id);
const [FINISH, DECLINED] = ENDINGS;
if (FINISH === undefined || DECLINED === undefined) {
  throw new Error('the sample protocol does not end with two finish stages');
}

// A Sociogram of the sample protocol, the layout it places nodes in and the
// node type it places.
const PLACING = SAMPLE.stages.find((stage) => stage.type === 'Sociogram');
const PLACED_TYPE = PLACING && getStageNodeTypes(PLACING)[0];
if (PLACING?.type !== 'Sociogram' || PLACED_TYPE === undefined) {
  throw new Error('the sample protocol has no Sociogram placing a node type');
}

describe.skipIf(!testDb)('the protocol-builder host surface', () => {
  const suite = setupProtocolBuilderSuite();
  const {
    clock,
    objectStore,
    memberships,
    membership,
    call,
    callExit,
    createStage,
    liveLeases,
    watch,
    watching,
    removedAfterOpening,
  } = suite;
  let host: ProtocolBuilderTestClient;
  let protocolId: string;
  let reference: VariableReference;
  let unstrippable: VariableReference;
  let egolessProtocolId: string;
  let database: TestDatabaseRuntime;
  let studio: Studio;
  let services: Context.Context<StudioServices>;

  beforeAll(() => {
    host = suite.host;
    protocolId = suite.protocolId;
    reference = suite.reference;
    unstrippable = suite.unstrippable;
    egolessProtocolId = suite.egolessProtocolId;
    database = suite.database;
    studio = suite.studio;
    services = suite.services;
  });

  it.skipIf(!limiterUrl)(
    "logs a spent rpc_user budget through the program's logger",
    async () => {
      const logs = collectLogs();
      const store = await openRateLimitStore(limiterUrl);
      const limited = await createProtocolBuilderClient(
        createStudio(resolveEnv({ NODE_ENV: 'test' }), {
          auth: authServiceStub({
            listMemberships: memberships,
            getMembership: membership,
          }),
          limiter: store.limiter({ rpc_user: { max: 1, windowMs: 60_000 } }),
          services,
        }),
        { objectStore, layer: logs.layer },
      );
      try {
        const read = () =>
          limited.callExit(
            callerOf(ADA),
            limited.rpc('GetSection', {
              protocolId,
              sectionId: stageSection(reference.stageId),
            }),
          );

        expect(Exit.isSuccess(await read())).toBe(true);
        const refused = await read();
        expect(Exit.isFailure(refused)).toBe(true);
        if (Exit.isSuccess(refused)) return;
        expect(Option.isNone(Cause.findErrorOption(refused.cause))).toBe(true);
        expect(
          logs.records
            .filter(({ message }) => message.startsWith('Rate limit reached'))
            .map(({ annotations }) => annotations),
        ).toEqual([{ scope: 'rpc_user', retry_after_seconds: 60 }]);
      } finally {
        await limited.dispose();
        await store.dispose();
      }
    },
  );

  it('refuses a submit from a caller that does not hold the lock', async () => {
    const sectionId = stageSection(reference.stageId);
    const before = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId }),
    );

    await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('Submit', {
          protocolId,
          requestId: randomUUID(),
          sectionId,
          document: Redacted.make({
            ...Redacted.value(before.document),
            label: inEnglish('Renamed without the lock'),
          }),
          revision: before.revision,
        }),
      ),
      'NotLockHolder',
    );

    const after = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId }),
    );
    expect(Redacted.value(after.document)).toEqual(
      Redacted.value(before.document),
    );
    expect(after.revision).toEqual(before.revision);
  });

  it('opens read-only behind the holder, and names them', async () => {
    const sectionId = stageSection(reference.stageId);
    const held = await call(
      GRACE,
      host.rpc('AcquireLock', { protocolId, sectionId }),
    );
    expect(held.lock).toBe('held');
    try {
      const second = await call(
        ADA,
        host.rpc('AcquireLock', { protocolId, sectionId }),
      );
      expect(second.lock).toBe('readOnly');
      if (second.lock !== 'readOnly') throw new Error('unreachable');
      expect(second.holder.userId).toBe(GRACE.principal.userId);
      expect(Redacted.value(second.holder.displayName)).toBe(
        Redacted.value(GRACE.principal.name),
      );
      expect(second.holder.sessionId).toBe(GRACE.connectionId);
    } finally {
      await call(GRACE, host.rpc('ReleaseLock', { protocolId, sectionId }));
    }
  });

  it('writes a submit from the holder, and lets the next editor take it', async () => {
    const sectionId = stageSection(reference.stageId);
    const held = await call(
      ADA,
      host.rpc('AcquireLock', { protocolId, sectionId }),
    );
    if (held.lock !== 'held') throw new Error('the section was already taken');
    const document = Redacted.make({
      ...Redacted.value(held.document),
      label: inEnglish('Renamed by its holder'),
    });
    const written = await call(
      ADA,
      host.rpc('Submit', {
        protocolId,
        requestId: randomUUID(),
        sectionId,
        document,
        revision: held.revision,
      }),
    );
    expect(written.revision.sequence).toBeGreaterThan(held.revision.sequence);

    const read = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId }),
    );
    expect(Redacted.value(read.document).label).toEqual(
      inEnglish('Renamed by its holder'),
    );
    expect(read.revision.sequence).toBe(written.revision.sequence);

    await call(ADA, host.rpc('ReleaseLock', { protocolId, sectionId }));
    const next = await call(
      GRACE,
      host.rpc('AcquireLock', { protocolId, sectionId }),
    );
    expect(next.lock).toBe('held');
    await call(GRACE, host.rpc('ReleaseLock', { protocolId, sectionId }));
  });

  it('registers a created stage in the stage order at the same revision', async () => {
    const before = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );
    const orderBefore = Redacted.value(before.document).stages;
    if (!Array.isArray(orderBefore))
      throw new Error('stageOrder is not a list');

    const created = await call(
      ADA,
      host.rpc('Create', {
        protocolId,
        requestId: randomUUID(),
        kind: 'stage',
        document: Redacted.make({
          type: 'Information',
          label: inEnglish('Created by the host'),
          content: inEnglish('# Created by the host'),
        }),
        position: 1,
      }),
    );

    const order = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );
    const stageId = created.sectionId.slice('stage:'.length);
    expect(Redacted.value(order.document).stages).toEqual([
      orderBefore[0],
      stageId,
      ...orderBefore.slice(1),
    ]);
    expect(order.revision.sequence).toBe(created.revision.sequence);
    const stage = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: created.sectionId }),
    );
    expect(stage.revision.sequence).toBe(created.revision.sequence);
    expect(Redacted.value(stage.document).id).toBe(stageId);

    const listed = await call(ADA, host.rpc('ListSections', { protocolId }));
    expect(listed.sectionIds).toContain(created.sectionId);
  });

  it('puts a created stage in front of the finish stage, wherever it was asked to go', async () => {
    const before = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );
    const orderBefore = Redacted.value(before.document).stages;
    if (!Array.isArray(orderBefore))
      throw new Error('stageOrder is not a list');
    // The sample protocol ends with two finish stages: its main ending, and
    // the one participants who decline consent are sent to.
    const firstFinish = orderBefore.indexOf(FINISH);
    expect(orderBefore.slice(firstFinish)).toEqual(ENDINGS);

    const unplaced = await createStage(ADA, 'Created with no position');
    const pastTheEnd = await call(
      ADA,
      host.rpc('Create', {
        protocolId,
        requestId: randomUUID(),
        kind: 'stage',
        document: Redacted.make({
          type: 'Information',
          label: inEnglish('Created past the end'),
          content: inEnglish('# Created past the end'),
        }),
        position: orderBefore.length + 5,
      }),
    );

    const order = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );
    expect(Redacted.value(order.document).stages).toEqual([
      ...orderBefore.slice(0, firstFinish),
      unplaced.sectionId.slice('stage:'.length),
      pastTheEnd.sectionId.slice('stage:'.length),
      ...ENDINGS,
    ]);
  });

  it('refuses to delete the last finish stage, naming its place in the stage order', async () => {
    // A copy of the sample protocol, so its endings can go. Its consent
    // stage routes participants who decline to the second ending; once it
    // no longer does, that ending can be deleted, but the last one cannot.
    const target = egolessProtocolId;
    const consentStages = ['e922f680-32ee-11eb-8503-3b4fa95b8bc6'];
    for (const stageId of consentStages) {
      const sectionId = stageSection(stageId);
      const held = await call(
        ADA,
        host.rpc('AcquireLock', { protocolId: target, sectionId }),
      );
      if (held.lock !== 'held')
        throw new Error('the section was already taken');
      const { skipLogic: _skipLogic, ...unrouted } = Redacted.value(
        held.document,
      );
      await call(
        ADA,
        host.rpc('Submit', {
          protocolId: target,
          requestId: randomUUID(),
          sectionId,
          document: Redacted.make(unrouted),
          revision: held.revision,
        }),
      );
      await call(
        ADA,
        host.rpc('ReleaseLock', { protocolId: target, sectionId }),
      );
    }
    await call(
      ADA,
      host.rpc('Delete', {
        protocolId: target,
        sectionId: stageSection(DECLINED),
      }),
    );
    const before = await call(
      ADA,
      host.rpc('GetSection', { protocolId: target, sectionId: STAGE_ORDER }),
    );
    const orderBefore = Redacted.value(before.document).stages;
    if (!Array.isArray(orderBefore))
      throw new Error('stageOrder is not a list');
    expect(orderBefore.at(-1)).toBe(FINISH);
    expect(orderBefore).not.toContain(DECLINED);

    const error = await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('Delete', {
          protocolId: target,
          sectionId: stageSection(FINISH),
        }),
      ),
      'ReferencesRemain',
    );
    expect(error.remaining).toEqual([
      {
        sectionId: 'stageOrder',
        path: ['stages', orderBefore.length - 1],
      },
    ]);
    const after = await call(
      ADA,
      host.rpc('GetSection', { protocolId: target, sectionId: STAGE_ORDER }),
    );
    expect(Redacted.value(after.document).stages).toEqual(orderBefore);
    expect(after.revision).toEqual(before.revision);
  });

  it('creates further finish stages among the endings, and deletes them again', async () => {
    const finishDocument = (label: string) =>
      Redacted.make({
        type: 'FinishSession',
        mode: 'confirmation',
        label: inEnglish(label),
        content: inEnglish(`# ${label}\n\nThank you.`),
        finishedContent: inEnglish(
          '# Interview Finished\n\nThank you for participating!',
        ),
        finishLabel: inEnglish('Finish'),
        finishConfirmation: inEnglish('Finish this interview?'),
        finishFailed: inEnglish('The interview could not be finished.'),
        outcome: 'ineligible',
      });
    const before = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );
    const orderBefore = Redacted.value(before.document).stages;
    if (!Array.isArray(orderBefore))
      throw new Error('stageOrder is not a list');
    const firstFinish = orderBefore.indexOf(FINISH);
    expect(orderBefore.slice(firstFinish)).toEqual(ENDINGS);

    const appended = await call(
      ADA,
      host.rpc('Create', {
        protocolId,
        requestId: randomUUID(),
        kind: 'stage',
        document: finishDocument('Appended ending'),
      }),
    );
    // Asked for the top of the timeline, where it would cut every stage off:
    // it lands at the first finish stage's place instead.
    const atTheTop = await call(
      ADA,
      host.rpc('Create', {
        protocolId,
        requestId: randomUUID(),
        kind: 'stage',
        document: finishDocument('Ending asked for at the top'),
        position: 0,
      }),
    );
    const appendedId = appended.sectionId.slice('stage:'.length);
    const atTheTopId = atTheTop.sectionId.slice('stage:'.length);
    const order = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );
    expect(Redacted.value(order.document).stages).toEqual([
      ...orderBefore.slice(0, firstFinish),
      atTheTopId,
      ...ENDINGS,
      appendedId,
    ]);

    // Either extra ending goes, leaving the stage order as it was.
    for (const created of [atTheTop, appended]) {
      await call(
        ADA,
        host.rpc('Delete', { protocolId, sectionId: created.sectionId }),
      );
    }
    const after = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );
    expect(Redacted.value(after.document).stages).toEqual(orderBefore);
  });

  // A stage keeps the kind it was created as, so a submit never turns a stage
  // into a finish stage or a finish stage into something else: a further
  // ending is created as a finish stage instead.
  it.each([
    {
      direction: 'the finish stage into another kind of stage',
      stageId: () => FINISH,
      rewrite: (document: Readonly<Record<string, unknown>>) => ({
        id: document.id,
        type: 'Information',
        label: inEnglish('No longer the end'),
        content: inEnglish('# No longer the end'),
      }),
    },
    {
      direction: 'another stage into a finish stage',
      stageId: () => reference.stageId,
      rewrite: (document: Readonly<Record<string, unknown>>) => ({
        id: document.id,
        type: 'FinishSession',
        mode: 'confirmation',
        label: inEnglish('A second end'),
        content: inEnglish('# A second end\n\nThank you.'),
        finishedContent: inEnglish(
          '# Interview Finished\n\nThank you for participating!',
        ),
        finishLabel: inEnglish('Finish'),
        finishConfirmation: inEnglish('Finish this interview?'),
        finishFailed: inEnglish('The interview could not be finished.'),
        outcome: 'completed',
      }),
    },
  ])(
    'refuses a submit that changes $direction',
    async ({ stageId, rewrite }) => {
      const sectionId = stageSection(stageId());
      const held = await call(
        ADA,
        host.rpc('AcquireLock', { protocolId, sectionId }),
      );
      if (held.lock !== 'held')
        throw new Error('the section was already taken');
      try {
        const error = await expectRpcFailure(
          callExit(
            ADA,
            host.rpc('Submit', {
              protocolId,
              requestId: randomUUID(),
              sectionId,
              document: Redacted.make(rewrite(Redacted.value(held.document))),
              revision: held.revision,
            }),
          ),
          'InvalidShape',
        );
        expect(error.issues).toEqual([
          {
            path: ['type'],
            message:
              'A stage cannot be changed into a finish stage, or a finish stage into another kind of stage.',
          },
        ]);
        const read = await call(
          ADA,
          host.rpc('GetSection', { protocolId, sectionId }),
        );
        expect(Redacted.value(read.document)).toEqual(
          Redacted.value(held.document),
        );
        expect(read.revision).toEqual(held.revision);
      } finally {
        await call(ADA, host.rpc('ReleaseLock', { protocolId, sectionId }));
      }
    },
  );

  it('refuses a refactor whose sections another editor holds, naming them', async () => {
    const sectionId = stageSection(reference.stageId);
    const held = await call(
      GRACE,
      host.rpc('AcquireLock', { protocolId, sectionId }),
    );
    expect(held.lock).toBe('held');
    const codebookSection = sid(`codebook:node:${reference.typeId}`);
    const before = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: codebookSection }),
    );
    try {
      const error = await expectRpcFailure(
        callExit(
          ADA,
          host.rpc('RefactorDeleteVariable', {
            protocolId,
            subject: { entity: 'node', type: reference.typeId },
            variableId: reference.variableId,
          }),
        ),
        'SectionsLocked',
      );
      const blocked = error.blocked;
      expect(blocked.map((entry) => entry.sectionId)).toContain(sectionId);
      const holder = blocked.find(
        (entry) => entry.sectionId === sectionId,
      )?.holder;
      expect(holder?.userId).toBe(GRACE.principal.userId);
      expect(holder && Redacted.value(holder.displayName)).toBe(
        Redacted.value(GRACE.principal.name),
      );
    } finally {
      await call(GRACE, host.rpc('ReleaseLock', { protocolId, sectionId }));
    }
    const after = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: codebookSection }),
    );
    expect(Redacted.value(after.document)).toEqual(
      Redacted.value(before.document),
    );
  });

  it('applies a refactor once every section it writes is free', async () => {
    const sectionId = stageSection(reference.stageId);
    const stageBefore = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId }),
    );
    const fieldsBefore = formFields(Redacted.value(stageBefore.document));
    if (fieldsBefore === undefined) throw new Error('stage has no form');
    expect(
      fieldsBefore.filter(
        (field) =>
          (field as { variable?: unknown }).variable === reference.variableId,
      ),
    ).not.toHaveLength(0);

    const applied = await call(
      ADA,
      host.rpc('RefactorDeleteVariable', {
        protocolId,
        subject: { entity: 'node', type: reference.typeId },
        variableId: reference.variableId,
      }),
    );
    expect(applied.changedSections).toContain(sectionId);

    const codebook = await call(
      ADA,
      host.rpc('GetSection', {
        protocolId,
        sectionId: sid(`codebook:node:${reference.typeId}`),
      }),
    );
    expect(
      (Redacted.value(codebook.document).variables as Record<string, unknown>)[
        reference.variableId
      ],
    ).toBeUndefined();
    const stage = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId }),
    );
    expect(formFields(Redacted.value(stage.document))).toEqual(
      fieldsBefore.filter(
        (field) =>
          (field as { variable?: unknown }).variable !== reference.variableId,
      ),
    );
    expect(stage.revision.sequence).toBe(applied.revision.sequence);
    expect(codebook.revision.sequence).toBe(applied.revision.sequence);
  });

  it('refuses a deletion whose references it cannot remove, and names them', async () => {
    const sectionId = stageSection(unstrippable.stageId);
    const codebookSection = sid(`codebook:node:${unstrippable.typeId}`);
    const before = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: codebookSection }),
    );

    const error = await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('RefactorDeleteVariable', {
          protocolId,
          subject: { entity: 'node', type: unstrippable.typeId },
          variableId: unstrippable.variableId,
        }),
      ),
      'ReferencesRemain',
    );
    console.log(JSON.stringify(error.remaining));
    expect(error.remaining).toContainEqual({
      sectionId,
      path: ['prompts', 0, 'variable'],
    });
    const after = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: codebookSection }),
    );
    expect(Redacted.value(after.document)).toEqual(
      Redacted.value(before.document),
    );
  });

  it('makes an edge type directed and undirected again, in one revision each', async () => {
    const edgeTypeId = Object.keys(SAMPLE.codebook.edge ?? {})[0];
    if (edgeTypeId === undefined)
      throw new Error('the sample has no edge type');
    const sectionId = sid(`codebook:edge:${edgeTypeId}`);

    const directed = await call(
      ADA,
      host.rpc('RefactorSetEdgeTypeDirection', {
        protocolId,
        edgeTypeId,
        directed: true,
      }),
    );
    expect(directed.changedSections).toEqual([sectionId]);
    const afterDirected = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId }),
    );
    expect(Redacted.value(afterDirected.document)).toMatchObject({
      directed: true,
    });

    await call(
      ADA,
      host.rpc('RefactorSetEdgeTypeDirection', {
        protocolId,
        edgeTypeId,
        directed: false,
      }),
    );
    const afterUndirected = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId }),
    );
    expect(
      Object.hasOwn(Redacted.value(afterUndirected.document), 'directed'),
    ).toBe(false);
  });

  it('writes the rest of an edge type with its change of direction, in one revision', async () => {
    const edgeTypeId = Object.keys(SAMPLE.codebook.edge ?? {})[0];
    if (edgeTypeId === undefined)
      throw new Error('the sample has no edge type');
    const sectionId = sid(`codebook:edge:${edgeTypeId}`);
    const stored = Redacted.value(
      (await call(ADA, host.rpc('GetSection', { protocolId, sectionId })))
        .document,
    );

    const directed = await call(
      ADA,
      host.rpc('RefactorSetEdgeTypeDirection', {
        protocolId,
        edgeTypeId,
        directed: true,
        properties: Redacted.make({ ...stored, name: 'Acquainted' }),
      }),
    );
    expect(directed.changedSections).toEqual([sectionId]);
    const after = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId }),
    );
    expect(Redacted.value(after.document)).toMatchObject({
      name: 'Acquainted',
      directed: true,
    });

    await call(
      ADA,
      host.rpc('RefactorSetEdgeTypeDirection', {
        protocolId,
        edgeTypeId,
        directed: false,
        properties: Redacted.make(stored),
      }),
    );
  });

  it('refuses edge type properties of the wrong shape, and writes nothing', async () => {
    const edgeTypeId = Object.keys(SAMPLE.codebook.edge ?? {})[0];
    if (edgeTypeId === undefined)
      throw new Error('the sample has no edge type');
    const sectionId = sid(`codebook:edge:${edgeTypeId}`);
    const before = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId }),
    );

    await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('RefactorSetEdgeTypeDirection', {
          protocolId,
          edgeTypeId,
          directed: true,
          properties: Redacted.make({
            ...Redacted.value(before.document),
            name: 42,
          }),
        }),
      ),
      'InvalidShape',
    );
    const after = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId }),
    );
    expect(Redacted.value(after.document)).toEqual(
      Redacted.value(before.document),
    );
  });

  it('removes the focal roles of a One-to-Many census when its edge type is made undirected, in the same revision', async () => {
    const edgeTypeId = Object.keys(SAMPLE.codebook.edge ?? {})[0];
    if (edgeTypeId === undefined)
      throw new Error('the sample has no edge type');
    const edgeSection = sid(`codebook:edge:${edgeTypeId}`);
    await call(
      ADA,
      host.rpc('RefactorSetEdgeTypeDirection', {
        protocolId,
        edgeTypeId,
        directed: true,
      }),
    );
    const census = await call(
      ADA,
      host.rpc('Create', {
        protocolId,
        requestId: randomUUID(),
        kind: 'stage',
        document: Redacted.make({
          type: 'OneToManyDyadCensus',
          label: inEnglish('Focal census'),
          subject: { entity: 'node', types: [PLACED_TYPE] },
          prompts: [
            {
              id: randomUUID(),
              text: inEnglish('Who does this person know?'),
              createEdge: edgeTypeId,
              focalTypes: [PLACED_TYPE],
              listedTypes: [PLACED_TYPE],
              focalRole: 'target',
            },
          ],
        }),
      }),
    );

    const undirected = await call(
      ADA,
      host.rpc('RefactorSetEdgeTypeDirection', {
        protocolId,
        edgeTypeId,
        directed: false,
      }),
    );

    expect(undirected.changedSections).toEqual([edgeSection, census.sectionId]);
    const stage = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: census.sectionId }),
    );
    expect(stage.revision.sequence).toBe(undirected.revision.sequence);
    expect(Redacted.value(stage.document).prompts).toEqual([
      expect.not.objectContaining({ focalRole: expect.anything() }),
    ]);

    await call(
      ADA,
      host.rpc('Delete', { protocolId, sectionId: census.sectionId }),
    );
  });

  it('removes a stage and its place in the stage order in one revision', async () => {
    const created = await createStage(ADA, 'Created to be deleted');
    const stageId = created.sectionId.slice('stage:'.length);

    const deleted = await call(
      ADA,
      host.rpc('Delete', { protocolId, sectionId: created.sectionId }),
    );

    expect(deleted.changedSections).toEqual([created.sectionId, 'stageOrder']);
    const order = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );
    expect(Redacted.value(order.document).stages).not.toContain(stageId);
    expect(order.revision.sequence).toBe(deleted.revision.sequence);
    await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('GetSection', { protocolId, sectionId: created.sectionId }),
      ),
      'SectionNotFound',
    );
    const listed = await call(ADA, host.rpc('ListSections', { protocolId }));
    expect(listed.sectionIds).not.toContain(created.sectionId);
  });

  it('refuses to delete a stage an editor holds, and names them', async () => {
    const created = await createStage(ADA, 'Held while someone deletes it');
    const held = await call(
      GRACE,
      host.rpc('AcquireLock', { protocolId, sectionId: created.sectionId }),
    );
    expect(held.lock).toBe('held');

    try {
      const error = await expectRpcFailure(
        callExit(
          ADA,
          host.rpc('Delete', { protocolId, sectionId: created.sectionId }),
        ),
        'SectionsLocked',
      );
      expect(error.blocked.map((entry) => entry.sectionId)).toEqual([
        created.sectionId,
      ]);
      expect(error.blocked[0]?.holder?.userId).toBe(GRACE.principal.userId);
    } finally {
      await call(
        GRACE,
        host.rpc('ReleaseLock', { protocolId, sectionId: created.sectionId }),
      );
    }
    const order = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );
    expect(Redacted.value(order.document).stages).toContain(
      created.sectionId.slice('stage:'.length),
    );
  });

  it('refuses to delete a stage another stage jumps to, naming where', async () => {
    const destination = await createStage(ADA, 'Jumped to');
    const source = await createStage(ADA, 'Jumps somewhere');
    const held = await call(
      ADA,
      host.rpc('AcquireLock', { protocolId, sectionId: source.sectionId }),
    );
    await call(
      ADA,
      host.rpc('Submit', {
        protocolId,
        requestId: randomUUID(),
        sectionId: source.sectionId,
        document: Redacted.make({
          ...Redacted.value(held.document),
          skipLogic: {
            action: 'SKIP',
            filter: {
              rules: [
                {
                  type: 'node',
                  id: '32676988-70f3-5a08-b8f7-14db24ca9a7b',
                  options: { operator: 'EXISTS' },
                },
              ],
            },
            destination: {
              type: 'stage',
              stageId: destination.sectionId.slice('stage:'.length),
            },
          },
        }),
        revision: held.revision,
      }),
    );
    await call(
      ADA,
      host.rpc('ReleaseLock', { protocolId, sectionId: source.sectionId }),
    );

    const error = await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('Delete', { protocolId, sectionId: destination.sectionId }),
      ),
      'ReferencesRemain',
    );
    expect(error.remaining).toEqual([
      {
        sectionId: source.sectionId,
        path: ['skipLogic', 'destination', 'stageId'],
      },
    ]);
    const order = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );
    expect(Redacted.value(order.document).stages).toContain(
      destination.sectionId.slice('stage:'.length),
    );
  });

  it('refuses a promoting submit while an editor holds the asset manifest', async () => {
    const stage = await createStage(ADA, 'Promotes behind a held manifest');
    const staged = await call(
      ADA,
      host.rpc('ResourcesStage', {
        protocolId,
        editId: EDIT,
        requestId: 'blocked-manifest-secret',
        request: {
          kind: 'secret',
          name: Redacted.make('Blocked token'),
          value: Redacted.make('pk.blocked'),
        },
      }),
    );
    if (staged.status !== 'ok') throw new Error('staging failed');
    const manifest = await call(
      GRACE,
      host.rpc('AcquireLock', { protocolId, sectionId: ASSETS }),
    );
    expect(manifest.lock).toBe('held');
    const held = await call(
      ADA,
      host.rpc('AcquireLock', { protocolId, sectionId: stage.sectionId }),
    );

    try {
      const error = await expectRpcFailure(
        callExit(
          ADA,
          host.rpc('Submit', {
            protocolId,
            requestId: randomUUID(),
            sectionId: stage.sectionId,
            document: Redacted.make({
              ...Redacted.value(held.document),
              label: inEnglish('Renamed'),
            }),
            revision: held.revision,
            promote: {
              editId: EDIT,
              resourceIds: [staged.data.descriptor.id],
            },
          }),
        ),
        'SectionsLocked',
      );
      expect(error.blocked.map((entry) => entry.sectionId)).toEqual(['assets']);
      expect(error.blocked[0]?.holder?.userId).toBe(GRACE.principal.userId);
      const after = await call(
        ADA,
        host.rpc('GetSection', { protocolId, sectionId: stage.sectionId }),
      );
      expect(after.revision).toEqual(held.revision);
      expect(
        Redacted.value(manifest.document)[staged.data.descriptor.id],
      ).toBeUndefined();
    } finally {
      await call(
        GRACE,
        host.rpc('ReleaseLock', { protocolId, sectionId: ASSETS }),
      );
      await call(
        ADA,
        host.rpc('ReleaseLock', { protocolId, sectionId: stage.sectionId }),
      );
    }
  });

  it('refuses a create while an editor holds the stage index', async () => {
    const before = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );
    const held = await call(
      GRACE,
      host.rpc('AcquireLock', { protocolId, sectionId: STAGE_ORDER }),
    );
    expect(held.lock).toBe('held');

    try {
      const error = await expectRpcFailure(
        callExit(
          ADA,
          host.rpc('Create', {
            protocolId,
            requestId: randomUUID(),
            kind: 'stage',
            document: Redacted.make({
              type: 'Information',
              label: inEnglish('Never registered'),
              content: inEnglish('# Never registered'),
            }),
          }),
        ),
        'SectionsLocked',
      );
      expect(error.blocked.map((entry) => entry.sectionId)).toEqual([
        'stageOrder',
      ]);
      expect(error.blocked[0]?.holder?.userId).toBe(GRACE.principal.userId);
    } finally {
      await call(
        GRACE,
        host.rpc('ReleaseLock', { protocolId, sectionId: STAGE_ORDER }),
      );
    }
    const after = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );
    expect(Redacted.value(after.document).stages).toEqual(
      Redacted.value(before.document).stages,
    );
  });

  it('replays the stage a retried create already made, rather than a second one', async () => {
    const staged = await call(
      ADA,
      host.rpc('ResourcesStage', {
        protocolId,
        editId: EDIT,
        requestId: 'retried-create-secret',
        request: {
          kind: 'secret',
          name: Redacted.make('Retried token'),
          value: Redacted.make('pk.retried'),
        },
      }),
    );
    if (staged.status !== 'ok') throw new Error('staging failed');
    const document = Redacted.make({
      type: 'Information',
      label: inEnglish('Made once'),
      content: inEnglish('# Made once'),
    });
    const promote = {
      editId: EDIT,
      resourceIds: [staged.data.descriptor.id] as const,
    };
    const requestId = randomUUID();
    const created = await call(
      ADA,
      host.rpc('Create', {
        protocolId,
        requestId,
        kind: 'stage',
        document,
        promote,
      }),
    );
    const afterFirst = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );

    const retried = await call(
      ADA,
      host.rpc('Create', {
        protocolId,
        requestId,
        kind: 'stage',
        document,
        promote,
      }),
    );

    expect(retried.sectionId).toBe(created.sectionId);
    expect(retried.revision).toEqual(created.revision);
    const order = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );
    expect(Redacted.value(order.document).stages).toEqual(
      Redacted.value(afterFirst.document).stages,
    );
  });

  it('replays a retried submit and a retried create that promote nothing', async () => {
    const stage = await createStage(ADA, 'Saved without a promotion');
    const held = await call(
      ADA,
      host.rpc('AcquireLock', { protocolId, sectionId: stage.sectionId }),
    );
    const submitId = randomUUID();
    const submitted = {
      protocolId,
      requestId: submitId,
      sectionId: stage.sectionId,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: inEnglish('Saved without a promotion'),
      }),
      revision: held.revision,
    };
    const written = await call(ADA, host.rpc('Submit', submitted));
    await call(
      ADA,
      host.rpc('ReleaseLock', { protocolId, sectionId: stage.sectionId }),
    );
    const createId = randomUUID();
    const creating = {
      protocolId,
      requestId: createId,
      kind: 'stage' as const,
      document: Redacted.make({
        type: 'Information',
        label: inEnglish('Made without a promotion'),
        content: inEnglish('# Made without a promotion'),
      }),
    };
    const created = await call(ADA, host.rpc('Create', creating));
    const afterFirst = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );

    const retriedSubmit = await call(ADA, host.rpc('Submit', submitted));
    const retriedCreate = await call(ADA, host.rpc('Create', creating));

    expect(retriedSubmit.revision).toEqual(written.revision);
    expect(retriedCreate.sectionId).toBe(created.sectionId);
    expect(retriedCreate.revision).toEqual(created.revision);
    const order = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: STAGE_ORDER }),
    );
    expect(Redacted.value(order.document).stages).toEqual(
      Redacted.value(afterFirst.document).stages,
    );
  });

  it('replays a retried write against a server that restarted in between', async () => {
    const stage = await createStage(ADA, 'Saved before the restart');
    const held = await call(
      ADA,
      host.rpc('AcquireLock', { protocolId, sectionId: stage.sectionId }),
    );
    const payload = {
      protocolId,
      requestId: randomUUID(),
      sectionId: stage.sectionId,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: inEnglish('Saved before the restart'),
      }),
      revision: held.revision,
    };
    const written = await call(ADA, host.rpc('Submit', payload));
    const afterFirst = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: stage.sectionId }),
    );

    const restarted = await createProtocolBuilderClient(studio, {
      objectStore,
    });
    try {
      const retried = await restarted.call(
        callerOf(ADA),
        restarted.rpc('Submit', payload),
      );

      expect(retried.revision).toEqual(written.revision);
    } finally {
      await restarted.dispose();
    }
    const section = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: stage.sectionId }),
    );
    expect(section.revision).toEqual(afterFirst.revision);
    await call(
      ADA,
      host.rpc('ReleaseLock', { protocolId, sectionId: stage.sectionId }),
    );
  });

  it('gives a node type it creates a UUID id', async () => {
    const created = await call(
      ADA,
      host.rpc('Create', {
        protocolId,
        requestId: randomUUID(),
        kind: 'codebookNode',
        document: Redacted.make({
          name: 'Minted',
          color: 'node-color-seq-3',
          icon: 'add-a-person',
          shape: { default: 'circle' },
          variables: {},
        }),
      }),
    );
    const parsed = parseSectionId(created.sectionId);
    expect(parsed.kind).toBe('codebookNode');
    expect(
      parsed.kind === 'codebookNode' && isEntityTypeId(parsed.typeId),
    ).toBe(true);
  });

  it('creates a layout under a variable id, and renames it under its lock', async () => {
    const created = await call(
      ADA,
      host.rpc('Create', {
        protocolId,
        requestId: randomUUID(),
        kind: 'codebookLayout',
        document: Redacted.make({ name: 'seating' }),
      }),
    );
    const parsed = parseSectionId(created.sectionId);
    if (parsed.kind !== 'codebookLayout') {
      throw new Error(`${created.sectionId} is not a layout section`);
    }
    expect(isVariableId(parsed.layoutId)).toBe(true);

    const held = await call(
      ADA,
      host.rpc('AcquireLock', { protocolId, sectionId: created.sectionId }),
    );
    expect(Redacted.value(held.document)).toEqual({ name: 'seating' });
    await call(
      ADA,
      host.rpc('Submit', {
        protocolId,
        requestId: randomUUID(),
        sectionId: created.sectionId,
        document: Redacted.make({ name: 'tables' }),
        revision: held.revision,
      }),
    );
    const renamed = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: created.sectionId }),
    );
    expect(Redacted.value(renamed.document)).toEqual({ name: 'tables' });
    await call(
      ADA,
      host.rpc('ReleaseLock', { protocolId, sectionId: created.sectionId }),
    );
  });

  it('deletes a layout, and refuses while an editor holds it', async () => {
    const created = await call(
      ADA,
      host.rpc('Create', {
        protocolId,
        requestId: randomUUID(),
        kind: 'codebookLayout',
        document: Redacted.make({ name: 'seating' }),
      }),
    );
    await call(
      ADA,
      host.rpc('AcquireLock', { protocolId, sectionId: created.sectionId }),
    );
    await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('Delete', { protocolId, sectionId: created.sectionId }),
      ),
      'SectionsLocked',
    );
    await call(
      ADA,
      host.rpc('ReleaseLock', { protocolId, sectionId: created.sectionId }),
    );

    const deleted = await call(
      ADA,
      host.rpc('Delete', { protocolId, sectionId: created.sectionId }),
    );

    expect(deleted.changedSections).toEqual([created.sectionId]);
    await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('GetSection', { protocolId, sectionId: created.sectionId }),
      ),
      'SectionNotFound',
    );
    await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('Delete', { protocolId, sectionId: created.sectionId }),
      ),
      'SectionNotFound',
    );
  });

  it('refuses deleting a layout a stage names, and keeps it', async () => {
    const layoutSection = sid(`codebook:layout:${PLACING.layout}`);

    const error = await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('Delete', { protocolId, sectionId: layoutSection }),
      ),
      'ReferencesRemain',
    );

    expect(error.remaining).toContainEqual({
      sectionId: stageSection(PLACING.id),
      path: ['layout'],
    });
    const kept = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: layoutSection }),
    );
    expect(Redacted.value(kept.document)).toEqual(
      SAMPLE.codebook.layouts?.[PLACING.layout],
    );
  });

  it('refuses deleting a layout only one preset of a Narrative names, and keeps both presets', async () => {
    const narrative = SAMPLE.stages.find((stage) => stage.type === 'Narrative');
    if (narrative?.type !== 'Narrative') {
      throw new Error('the sample protocol has no Narrative');
    }
    const created = await call(
      ADA,
      host.rpc('Create', {
        protocolId,
        requestId: randomUUID(),
        kind: 'codebookLayout',
        document: Redacted.make({ name: 'seating_by_preset' }),
      }),
    );
    const layoutId = created.sectionId.slice('codebook:layout:'.length);
    const narrativeSection = stageSection(narrative.id);
    const held = await call(
      ADA,
      host.rpc('AcquireLock', { protocolId, sectionId: narrativeSection }),
    );
    const document = Redacted.value(held.document);
    const presets: unknown[] = Array.isArray(document.presets)
      ? document.presets
      : [];
    const [first] = presets;
    // No Sociogram or Network Composer names the new layout, so the preset is
    // the one reference refusing it, and one the sweep could drop as an entry
    // of a list that keeps another. The second preset takes only the first's
    // label: its edge and highlight entries carry ids that must be unique
    // within the stage.
    await call(
      ADA,
      host.rpc('Submit', {
        protocolId,
        requestId: randomUUID(),
        sectionId: narrativeSection,
        document: Redacted.make({
          ...document,
          presets: [
            first,
            {
              id: randomUUID(),
              label: narrative.presets[0]?.label,
              layout: layoutId,
            },
          ],
        }),
        revision: held.revision,
      }),
    );
    await call(
      ADA,
      host.rpc('ReleaseLock', { protocolId, sectionId: narrativeSection }),
    );

    const error = await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('Delete', { protocolId, sectionId: created.sectionId }),
      ),
      'ReferencesRemain',
    );

    expect(error.remaining).toEqual([
      { sectionId: narrativeSection, path: ['presets', 1, 'layout'] },
    ]);
    await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: created.sectionId }),
    );
    const kept = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: narrativeSection }),
    );
    expect(Redacted.value(kept.document).presets).toHaveLength(2);
  });

  it('deleting a layout a filter rule names removes the rule', async () => {
    const created = await call(
      ADA,
      host.rpc('Create', {
        protocolId,
        requestId: randomUUID(),
        kind: 'codebookLayout',
        document: Redacted.make({ name: 'seating_by_rule' }),
      }),
    );
    const layoutId = created.sectionId.slice('codebook:layout:'.length);
    const placedRule = randomUUID();
    const presentRule = randomUUID();
    const stage = await createStage(ADA, 'Skips by a layout');
    const held = await call(
      ADA,
      host.rpc('AcquireLock', { protocolId, sectionId: stage.sectionId }),
    );
    await call(
      ADA,
      host.rpc('Submit', {
        protocolId,
        requestId: randomUUID(),
        sectionId: stage.sectionId,
        document: Redacted.make({
          ...Redacted.value(held.document),
          skipLogic: {
            action: 'SKIP',
            filter: {
              join: 'OR',
              rules: [
                {
                  type: 'node',
                  id: placedRule,
                  options: {
                    type: PLACED_TYPE,
                    attribute: layoutId,
                    operator: 'EXISTS',
                  },
                },
                {
                  type: 'node',
                  id: presentRule,
                  options: { type: PLACED_TYPE, operator: 'EXISTS' },
                },
              ],
            },
          },
        }),
        revision: held.revision,
      }),
    );
    await call(
      ADA,
      host.rpc('ReleaseLock', { protocolId, sectionId: stage.sectionId }),
    );

    const deleted = await call(
      ADA,
      host.rpc('Delete', { protocolId, sectionId: created.sectionId }),
    );

    expect(deleted.changedSections).toEqual(
      expect.arrayContaining([created.sectionId, stage.sectionId]),
    );
    await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('GetSection', { protocolId, sectionId: created.sectionId }),
      ),
      'SectionNotFound',
    );
    const swept = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: stage.sectionId }),
    );
    expect(Redacted.value(swept.document).skipLogic).toMatchObject({
      filter: { rules: [{ id: presentRule }] },
    });
    expect(swept.revision.sequence).toBe(deleted.revision.sequence);
  });

  it('refuses to create a layout whose document is not shaped like one', async () => {
    await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('Create', {
          protocolId,
          requestId: randomUUID(),
          kind: 'codebookLayout',
          document: Redacted.make({ name: 'seating', type: 'layout' }),
        }),
      ),
      'InvalidShape',
    );
  });

  it('creates the ego codebook a protocol does not have yet, once', async () => {
    const EGO = sid('codebook:ego');
    const egoAge = createVariableId();
    await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('GetSection', {
          protocolId: egolessProtocolId,
          sectionId: EGO,
        }),
      ),
      'SectionNotFound',
    );

    const created = await call(
      ADA,
      host.rpc('Create', {
        protocolId: egolessProtocolId,
        requestId: randomUUID(),
        kind: 'codebookEgo',
        document: Redacted.make({
          variables: {
            [egoAge]: {
              name: 'ego_age',
              type: 'number',
              component: 'Number',
            },
          },
        }),
      }),
    );
    expect(created.sectionId).toBe('codebook:ego');
    const ego = await call(
      ADA,
      host.rpc('GetSection', { protocolId: egolessProtocolId, sectionId: EGO }),
    );
    expect(Redacted.value(ego.document).variables).toMatchObject({
      [egoAge]: { name: 'ego_age' },
    });

    const error = await expectRpcFailure(
      callExit(
        ADA,
        host.rpc('Create', {
          protocolId: egolessProtocolId,
          requestId: randomUUID(),
          kind: 'codebookEgo',
          document: Redacted.make({ variables: {} }),
        }),
      ),
      'SectionExists',
    );
    expect(error.sectionId).toBe('codebook:ego');
    const unchanged = await call(
      ADA,
      host.rpc('GetSection', { protocolId: egolessProtocolId, sectionId: EGO }),
    );
    expect(Redacted.value(unchanged.document)).toEqual(
      Redacted.value(ego.document),
    );
  });

  it('answers a write with the written section’s own content hash', async () => {
    const stage = await createStage(ADA, 'Answers with its own hash');
    const created = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: stage.sectionId }),
    );
    expect(stage.revision).toEqual(created.revision);

    const held = await call(
      ADA,
      host.rpc('AcquireLock', { protocolId, sectionId: stage.sectionId }),
    );
    const written = await call(
      ADA,
      host.rpc('Submit', {
        protocolId,
        requestId: randomUUID(),
        sectionId: stage.sectionId,
        document: Redacted.make({
          ...Redacted.value(held.document),
          label: inEnglish('Renamed, and hashed as itself'),
        }),
        revision: held.revision,
      }),
    );
    const after = await call(
      ADA,
      host.rpc('GetSection', { protocolId, sectionId: stage.sectionId }),
    );
    expect(written.revision).toEqual(after.revision);
    await call(
      ADA,
      host.rpc('ReleaseLock', { protocolId, sectionId: stage.sectionId }),
    );
  });

  const removedReads: ReadonlyArray<
    readonly [string, () => Effect.Effect<unknown, unknown>]
  > = [
    [
      'GetSection',
      () =>
        host.rpc('GetSection', {
          protocolId,
          sectionId: stageSection(reference.stageId),
        }),
    ],
    ['ListSections', () => host.rpc('ListSections', { protocolId })],
    ['ResourcesList', () => host.rpc('ResourcesList', { protocolId })],
    [
      'ResourcesInspect',
      () => host.rpc('ResourcesInspect', { protocolId, resourceId: 'no-such' }),
    ],
    [
      'ResourcesPreview',
      () => host.rpc('ResourcesPreview', { protocolId, resourceId: 'no-such' }),
    ],
    [
      'ResourcesStage',
      () =>
        host.rpc('ResourcesStage', {
          protocolId,
          editId: EDIT,
          requestId: randomUUID(),
          request: {
            kind: 'secret',
            name: Redacted.make('Staged'),
            value: Redacted.make('pk.removed'),
          },
        }),
    ],
    [
      'ResourcesDiscard',
      () =>
        host.rpc('ResourcesDiscard', {
          protocolId,
          editId: EDIT,
          resourceId: 'no-such',
        }),
    ],
  ];

  it.each(removedReads)(
    'refuses a %s from a caller removed after its session was opened',
    async (name, read) => {
      const { who, remove } = await removedAfterOpening(`removed-${name}`);
      await remove();
      await expectRpcFailure(callExit(who, read()), 'ProtocolNotFound');
    },
  );

  const REMOVED_EDIT = 'edit-staged-before-removal';

  const removedStagedReads: ReadonlyArray<
    readonly [string, (resourceId: string) => Effect.Effect<unknown, unknown>]
  > = [
    [
      'ResourcesList',
      () => host.rpc('ResourcesList', { protocolId, editId: REMOVED_EDIT }),
    ],
    [
      'ResourcesInspect',
      (resourceId) =>
        host.rpc('ResourcesInspect', {
          protocolId,
          editId: REMOVED_EDIT,
          resourceId,
        }),
    ],
    [
      'ResourcesPreview',
      (resourceId) =>
        host.rpc('ResourcesPreview', {
          protocolId,
          editId: REMOVED_EDIT,
          resourceId,
        }),
    ],
  ];

  it.each(removedStagedReads)(
    'refuses a %s of what a caller staged once it is removed',
    async (name, read) => {
      const { who, remove } = await removedAfterOpening(
        `removed-staged-${name}`,
      );
      const staged = await call(
        who,
        host.rpc('ResourcesStage', {
          protocolId,
          editId: REMOVED_EDIT,
          requestId: randomUUID(),
          request: {
            kind: 'secret',
            name: Redacted.make('Staged before removal'),
            value: Redacted.make('pk.removed'),
          },
        }),
      );
      if (staged.status !== 'ok') throw new Error('staging failed');
      await remove();
      await expectRpcFailure(
        callExit(who, read(staged.data.descriptor.id)),
        'ProtocolNotFound',
      );
    },
  );

  it('refuses a watch from a caller removed after its session was opened', async () => {
    const { who, remove } = await removedAfterOpening('removed-watch');
    await remove();
    const channel = watch(who, protocolId);
    const ended = await Promise.race([
      channel.ended,
      new Promise<undefined>((resolve) =>
        setTimeout(() => resolve(undefined), 2_000),
      ),
    ]);
    if (ended === undefined) {
      await channel.stop();
      throw new Error('the watch replayed the protocol to a removed caller');
    }
    await expectRpcFailure(Promise.resolve(ended), 'ProtocolNotFound');
  });

  it('ends a watch at its next reauthorization once the locked role no longer reaches the protocol', async () => {
    const { who, remove, restore } = await removedAfterOpening('demoted-watch');
    const channel = await watching(who, protocolId);
    let ended: Exit.Exit<void, unknown> | undefined;
    try {
      await database.run(
        ownerAffected(`UPDATE team_members SET role = 'member' WHERE id = $1`, [
          who.memberId,
        ]),
      );
      clock.advance(REAUTHORIZE_MS);
      await createStage(ADA, 'Written after the demotion');
      ended = await Promise.race([
        channel.ended,
        new Promise<undefined>((resolve) =>
          setTimeout(() => resolve(undefined), 2_000),
        ),
      ]);
    } finally {
      await channel.stop();
      await remove();
      await restore();
    }
    if (ended === undefined) {
      throw new Error('the watch went on delivering to a demoted caller');
    }
    await expectRpcFailure(Promise.resolve(ended), 'ProtocolNotFound');
  });

  it('ends an idle watch once the locked role no longer reaches the protocol, with nothing written', async () => {
    const { who, remove, restore } = await removedAfterOpening('demoted-idle');
    const channel = await watching(who, protocolId);
    let ended: Exit.Exit<void, unknown> | undefined;
    try {
      await database.run(
        ownerAffected(`UPDATE team_members SET role = 'member' WHERE id = $1`, [
          who.memberId,
        ]),
      );
      // Past the longest jittered wait, so the timer has fired.
      clock.advance(2 * REAUTHORIZE_MS);
      ended = await Promise.race([
        channel.ended,
        new Promise<undefined>((resolve) =>
          setTimeout(() => resolve(undefined), 2_000),
        ),
      ]);
    } finally {
      await channel.stop();
      await remove();
      await restore();
    }
    if (ended === undefined) {
      throw new Error('the idle watch stayed open to a demoted caller');
    }
    await expectRpcFailure(Promise.resolve(ended), 'ProtocolNotFound');
  });

  it('reauthorizes an idle watch on its timer without charging a rate limit', async () => {
    const charged: string[] = [];
    const time = makeShiftableClock();
    const spans = makeSpanCounter();
    const counted = await createProtocolBuilderClient(
      createStudio(resolveEnv({ NODE_ENV: 'test' }), {
        auth: authServiceStub({
          listMemberships: memberships,
          getMembership: membership,
        }),
        limiter: {
          ...limiterWithoutStore,
          check: (scope, subject) => {
            charged.push(scope);
            return limiterWithoutStore.check(scope, subject);
          },
        },
        services,
      }),
      { clock: time.clock, objectStore, tracer: spans.tracer },
    );
    const reauthorized = () => spans.ended('protocolBuilder.authorizeCaller');
    try {
      const channel = await watching(ADA, protocolId, counted);
      let ended = false;
      void channel.ended.then(() => {
        ended = true;
        return undefined;
      });
      try {
        const before = charged.length;
        for (const round of [1, 2, 3]) {
          // Past the longest jittered wait, until the timer has asked.
          await until(async () => {
            time.advance(2 * REAUTHORIZE_MS);
            await new Promise((settle) => setTimeout(settle, 200));
            return reauthorized() >= round;
          }, `the timer's reauthorization ${round}`);
        }
        expect(ended).toBe(false);
        expect(charged.slice(before)).toEqual([]);
      } finally {
        await channel.stop();
      }
    } finally {
      await counted.dispose();
    }
  });

  it('refuses a retried submit from a caller removed since it wrote', async () => {
    const { who, remove, restore } = await removedAfterOpening('removed-retry');
    const stage = await createStage(ADA, 'Written before a removal');
    const sectionId = stage.sectionId;
    const requestId = randomUUID();
    const held = await call(
      who,
      host.rpc('AcquireLock', { protocolId, sectionId }),
    );
    const submit = host.rpc('Submit', {
      protocolId,
      requestId,
      sectionId,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: inEnglish('Renamed before the removal'),
      }),
      revision: held.revision,
    });
    try {
      await call(who, submit);
      await remove();
      await expectRpcFailure(callExit(who, submit), 'ProtocolNotFound');
    } finally {
      await restore();
      await call(who, host.rpc('ReleaseLock', { protocolId, sectionId }));
    }
  });

  it('refuses a retried create from a caller removed since it wrote', async () => {
    const { who, remove, restore } =
      await removedAfterOpening('removed-create');
    const label = 'Created before a removal';
    const create = host.rpc('Create', {
      protocolId,
      requestId: randomUUID(),
      kind: 'stage',
      document: Redacted.make({
        type: 'Information',
        label: inEnglish(label),
        content: inEnglish(`# ${label}`),
      }),
    });
    try {
      await call(who, create);
      await remove();
      await expectRpcFailure(callExit(who, create), 'ProtocolNotFound');
    } finally {
      await restore();
    }
  });

  it('refuses a release from a caller removed after its session was opened', async () => {
    const { who, remove, restore } =
      await removedAfterOpening('removed-release');
    const owner = `${who.principal.userId}:${who.clientSessionId}`;
    const stage = await createStage(ADA, 'Held by a caller who is removed');
    const sectionId = stage.sectionId;
    await call(who, host.rpc('AcquireLock', { protocolId, sectionId }));
    try {
      await remove();
      await expectRpcFailure(
        callExit(who, host.rpc('ReleaseLock', { protocolId, sectionId })),
        'ProtocolNotFound',
      );
      expect(await liveLeases(owner)).toContain(sectionId);
    } finally {
      await restore();
      await call(who, host.rpc('ReleaseLock', { protocolId, sectionId }));
    }
  });
  describe('shared words saved with a stage', () => {
    const SETTINGS = sid('settings');

    /** One shared word as the settings hold it, or undefined. */
    const heldWord = async (group: string, key: string) => {
      const settings = await call(
        ADA,
        host.rpc('GetSection', { protocolId, sectionId: SETTINGS }),
      );
      const text: unknown = Redacted.value(settings.document).interfaceText;
      const groups =
        typeof text === 'object' && text !== null
          ? (text as Record<string, Record<string, unknown> | undefined>)
          : {};
      return { word: groups[group]?.[key], revision: settings.revision };
    };

    it('writes the words a submit carries into the settings, in the stage’s revision', async () => {
      const sectionId = stageSection(reference.stageId);
      const held = await call(
        ADA,
        host.rpc('AcquireLock', { protocolId, sectionId }),
      );
      if (held.lock !== 'held') throw new Error('the section was taken');
      // A protocol holds only the shared words its author reworded, so one is
      // reworded first: the word the next submit has to keep.
      const kept = inEnglish('Go back');
      const seeded = await call(
        ADA,
        host.rpc('Submit', {
          protocolId,
          requestId: randomUUID(),
          sectionId,
          document: held.document,
          revision: held.revision,
          interfaceText: [{ group: 'navigation', key: 'back', value: kept }],
        }),
      );
      expect((await heldWord('navigation', 'back')).word).toEqual(kept);
      const reworded = inEnglish('No place matched that search');
      expect(
        (await heldWord('geospatial', 'searchFailed')).word,
      ).toBeUndefined();

      const written = await call(
        ADA,
        host.rpc('Submit', {
          protocolId,
          requestId: randomUUID(),
          sectionId,
          document: Redacted.make({
            ...Redacted.value(held.document),
            label: inEnglish('Saved with its words'),
          }),
          revision: seeded.revision,
          interfaceText: [
            { group: 'geospatial', key: 'searchFailed', value: reworded },
          ],
        }),
      );
      await call(ADA, host.rpc('ReleaseLock', { protocolId, sectionId }));

      const after = await heldWord('geospatial', 'searchFailed');
      expect(after.word).toEqual(reworded);
      expect(after.revision.sequence).toBe(written.revision.sequence);
      // Every other shared word the protocol held is kept.
      expect((await heldWord('navigation', 'back')).word).toEqual(kept);
    });

    it('writes the words a create carries into the settings, in the new stage’s revision', async () => {
      const reworded = inEnglish('The map could not be shown');
      expect(
        (await heldWord('geospatial', 'mapUnavailable')).word,
      ).toBeUndefined();

      const created = await call(
        ADA,
        host.rpc('Create', {
          protocolId,
          requestId: randomUUID(),
          kind: 'stage',
          document: Redacted.make({
            type: 'Information',
            label: inEnglish('Created with its words'),
            content: inEnglish('# Created with its words'),
          }),
          interfaceText: [
            { group: 'geospatial', key: 'mapUnavailable', value: reworded },
          ],
        }),
      );

      const after = await heldWord('geospatial', 'mapUnavailable');
      expect(after.word).toEqual(reworded);
      expect(after.revision.sequence).toBe(created.revision.sequence);
    });

    it('refuses a submit carrying words while another editor holds the settings', async () => {
      const stage = await createStage(ADA, 'Saved behind held settings');
      const settings = await call(
        GRACE,
        host.rpc('AcquireLock', { protocolId, sectionId: SETTINGS }),
      );
      expect(settings.lock).toBe('held');
      const held = await call(
        ADA,
        host.rpc('AcquireLock', { protocolId, sectionId: stage.sectionId }),
      );
      const before = await heldWord('geospatial', 'searchFailed');

      try {
        const error = await expectRpcFailure(
          callExit(
            ADA,
            host.rpc('Submit', {
              protocolId,
              requestId: randomUUID(),
              sectionId: stage.sectionId,
              document: Redacted.make({
                ...Redacted.value(held.document),
                label: inEnglish('Renamed behind held settings'),
              }),
              revision: held.revision,
              interfaceText: [
                {
                  group: 'geospatial',
                  key: 'searchFailed',
                  value: inEnglish('Not written behind a held lock'),
                },
              ],
            }),
          ),
          'SectionsLocked',
        );
        expect(error.blocked.map((entry) => entry.sectionId)).toEqual([
          SETTINGS,
        ]);
        expect(error.blocked[0]?.holder?.userId).toBe(GRACE.principal.userId);
        const after = await call(
          ADA,
          host.rpc('GetSection', { protocolId, sectionId: stage.sectionId }),
        );
        expect(after.revision).toEqual(held.revision);
        expect((await heldWord('geospatial', 'searchFailed')).word).toEqual(
          before.word,
        );
      } finally {
        await call(
          GRACE,
          host.rpc('ReleaseLock', { protocolId, sectionId: SETTINGS }),
        );
        await call(
          ADA,
          host.rpc('ReleaseLock', { protocolId, sectionId: stage.sectionId }),
        );
      }
    });

    it('writes neither the stage nor its words when the words cannot be saved', async () => {
      const sectionId = stageSection(reference.stageId);
      const held = await call(
        ADA,
        host.rpc('AcquireLock', { protocolId, sectionId }),
      );
      if (held.lock !== 'held') throw new Error('the section was taken');
      const before = await heldWord('geospatial', 'offlineNotice');

      const refused = await expectRpcFailure(
        callExit(
          ADA,
          host.rpc('Submit', {
            protocolId,
            requestId: randomUUID(),
            sectionId,
            document: Redacted.make({
              ...Redacted.value(held.document),
              label: inEnglish('Refused with its words'),
            }),
            revision: held.revision,
            interfaceText: [
              {
                group: 'geospatial',
                key: 'offlineNotice',
                value: inEnglish(' '),
              },
            ],
          }),
        ),
        'InvalidShape',
      );
      await call(ADA, host.rpc('ReleaseLock', { protocolId, sectionId }));

      expect(refused.sectionId).toBe(SETTINGS);
      const after = await heldWord('geospatial', 'offlineNotice');
      expect(after.word).toBeUndefined();
      expect(after.revision).toEqual(before.revision);
      const stage = await call(
        ADA,
        host.rpc('GetSection', { protocolId, sectionId }),
      );
      expect(Redacted.value(stage.document).label).not.toEqual(
        inEnglish('Refused with its words'),
      );
    });
  });
  describe('codebook sections saved with a stage', () => {
    const INVENTED = sid(`codebook:node:${randomUUID()}`);
    const invented = {
      name: 'Invented',
      color: 'node-color-seq-2',
      icon: 'add-a-person',
      shape: { default: 'circle' },
      variables: {},
    };

    const read = (sectionId: ReturnType<typeof sid>) =>
      call(ADA, host.rpc('GetSection', { protocolId, sectionId }));

    it('writes a changed codebook section in the stage’s revision', async () => {
      const sectionId = stageSection(reference.stageId);
      const held = await call(
        ADA,
        host.rpc('AcquireLock', { protocolId, sectionId }),
      );
      if (held.lock !== 'held') throw new Error('the section was taken');
      const codebookSection = sid(`codebook:node:${reference.typeId}`);
      // The requester's own lock on the codebook section is no obstacle.
      const typeLock = await call(
        ADA,
        host.rpc('AcquireLock', { protocolId, sectionId: codebookSection }),
      );
      if (typeLock.lock !== 'held') throw new Error('the type was taken');
      const recoloured = {
        ...Redacted.value(typeLock.document),
        color: 'node-color-seq-6',
      };

      try {
        const written = await call(
          ADA,
          host.rpc('Submit', {
            protocolId,
            requestId: randomUUID(),
            sectionId,
            document: Redacted.make({
              ...Redacted.value(held.document),
              label: inEnglish('Saved with its codebook'),
            }),
            revision: held.revision,
            codebook: [
              {
                sectionId: codebookSection,
                document: Redacted.make(recoloured),
              },
            ],
          }),
        );

        const after = await read(codebookSection);
        expect(Redacted.value(after.document).color).toBe('node-color-seq-6');
        expect(after.revision.sequence).toBe(written.revision.sequence);
      } finally {
        await call(
          ADA,
          host.rpc('ReleaseLock', { protocolId, sectionId: codebookSection }),
        );
        await call(ADA, host.rpc('ReleaseLock', { protocolId, sectionId }));
      }
    });

    it('creates a node type the protocol does not hold, with a created stage', async () => {
      const created = await call(
        ADA,
        host.rpc('Create', {
          protocolId,
          requestId: randomUUID(),
          kind: 'stage',
          document: Redacted.make({
            type: 'Information',
            label: inEnglish('Created with a type'),
            content: inEnglish('# Created with a type'),
          }),
          codebook: [
            { sectionId: INVENTED, document: Redacted.make(invented) },
          ],
        }),
      );

      const type = await read(INVENTED);
      expect(Redacted.value(type.document).name).toBe('Invented');
      expect(type.revision.sequence).toBe(created.revision.sequence);
    });

    it('refuses while another editor holds a codebook section', async () => {
      const stage = await createStage(ADA, 'Saved behind a held type');
      const codebookSection = sid(`codebook:node:${reference.typeId}`);
      const theirs = await call(
        GRACE,
        host.rpc('AcquireLock', { protocolId, sectionId: codebookSection }),
      );
      expect(theirs.lock).toBe('held');
      const held = await call(
        ADA,
        host.rpc('AcquireLock', { protocolId, sectionId: stage.sectionId }),
      );
      const before = await read(codebookSection);

      try {
        const error = await expectRpcFailure(
          callExit(
            ADA,
            host.rpc('Submit', {
              protocolId,
              requestId: randomUUID(),
              sectionId: stage.sectionId,
              document: held.document,
              revision: held.revision,
              codebook: [
                {
                  sectionId: codebookSection,
                  document: Redacted.make({
                    ...Redacted.value(before.document),
                    color: 'node-color-seq-7',
                  }),
                },
              ],
            }),
          ),
          'SectionsLocked',
        );
        expect(error.blocked.map((entry) => entry.sectionId)).toEqual([
          codebookSection,
        ]);
        expect(error.blocked[0]?.holder?.userId).toBe(GRACE.principal.userId);
        expect((await read(codebookSection)).revision).toEqual(before.revision);
      } finally {
        await call(
          GRACE,
          host.rpc('ReleaseLock', { protocolId, sectionId: codebookSection }),
        );
        await call(
          ADA,
          host.rpc('ReleaseLock', { protocolId, sectionId: stage.sectionId }),
        );
      }
    });

    it('writes nothing when a codebook section is malformed', async () => {
      const malformed = sid(`codebook:node:${randomUUID()}`);
      const sectionId = stageSection(reference.stageId);
      const held = await call(
        ADA,
        host.rpc('AcquireLock', { protocolId, sectionId }),
      );
      if (held.lock !== 'held') throw new Error('the section was taken');

      const refused = await expectRpcFailure(
        callExit(
          ADA,
          host.rpc('Submit', {
            protocolId,
            requestId: randomUUID(),
            sectionId,
            document: Redacted.make({
              ...Redacted.value(held.document),
              label: inEnglish('Refused with its codebook'),
            }),
            revision: held.revision,
            codebook: [
              { sectionId: malformed, document: Redacted.make({ name: 7 }) },
            ],
          }),
        ),
        'InvalidShape',
      );
      await call(ADA, host.rpc('ReleaseLock', { protocolId, sectionId }));

      expect(refused.sectionId).toBe(malformed);
      const listed = await call(ADA, host.rpc('ListSections', { protocolId }));
      expect(listed.sectionIds).not.toContain(malformed);
      const stage = await read(sectionId);
      expect(Redacted.value(stage.document).label).not.toEqual(
        inEnglish('Refused with its codebook'),
      );
    });

    it('writes a layout the stage carries in the stage’s revision', async () => {
      const layout = sid(`codebook:layout:${randomUUID()}`);
      const created = await call(
        ADA,
        host.rpc('Create', {
          protocolId,
          requestId: randomUUID(),
          kind: 'stage',
          document: Redacted.make({
            type: 'Information',
            label: inEnglish('Created with a layout'),
            content: inEnglish('# Created with a layout'),
          }),
          codebook: [
            { sectionId: layout, document: Redacted.make({ name: 'seating' }) },
          ],
        }),
      );

      const written = await read(layout);
      expect(Redacted.value(written.document)).toEqual({ name: 'seating' });
      expect(written.revision.sequence).toBe(created.revision.sequence);
    });

    it.each([
      ['whose id is not a UUID', 'seating', { name: 'seating' }],
      ['whose document is not a layout', randomUUID(), { name: 7 }],
    ])('writes nothing for a carried layout %s', async (_, layoutId, doc) => {
      const layout = sid(`codebook:layout:${layoutId}`);
      const sectionId = stageSection(reference.stageId);
      const held = await call(
        ADA,
        host.rpc('AcquireLock', { protocolId, sectionId }),
      );
      if (held.lock !== 'held') throw new Error('the section was taken');

      const refused = await expectRpcFailure(
        callExit(
          ADA,
          host.rpc('Submit', {
            protocolId,
            requestId: randomUUID(),
            sectionId,
            document: Redacted.make({
              ...Redacted.value(held.document),
              label: inEnglish('Refused with its layout'),
            }),
            revision: held.revision,
            codebook: [{ sectionId: layout, document: Redacted.make(doc) }],
          }),
        ),
        'InvalidShape',
      );
      await call(ADA, host.rpc('ReleaseLock', { protocolId, sectionId }));

      expect(refused.sectionId).toBe(layout);
      const listed = await call(ADA, host.rpc('ListSections', { protocolId }));
      expect(listed.sectionIds).not.toContain(layout);
      const stage = await read(sectionId);
      expect(Redacted.value(stage.document).label).not.toEqual(
        inEnglish('Refused with its layout'),
      );
    });

    it('refuses a codebook on a section that is not a stage', async () => {
      const sectionId = sid(`codebook:node:${reference.typeId}`);
      const held = await call(
        ADA,
        host.rpc('AcquireLock', { protocolId, sectionId }),
      );
      if (held.lock !== 'held') throw new Error('the section was taken');

      try {
        await expectRpcFailure(
          callExit(
            ADA,
            host.rpc('Submit', {
              protocolId,
              requestId: randomUUID(),
              sectionId,
              document: held.document,
              revision: held.revision,
              codebook: [
                { sectionId: INVENTED, document: Redacted.make(invented) },
              ],
            }),
          ),
          'InvalidShape',
        );
      } finally {
        await call(ADA, host.rpc('ReleaseLock', { protocolId, sectionId }));
      }
    });

    it('refuses an existing codebook section the writer does not hold, writing nothing', async () => {
      const stage = await createStage(ADA, 'Saved without the type lock');
      const codebookSection = sid(`codebook:node:${reference.typeId}`);
      const before = await read(codebookSection);
      const held = await call(
        ADA,
        host.rpc('AcquireLock', { protocolId, sectionId: stage.sectionId }),
      );
      if (held.lock !== 'held') throw new Error('the section was taken');

      try {
        const refused = await expectRpcFailure(
          callExit(
            ADA,
            host.rpc('Submit', {
              protocolId,
              requestId: randomUUID(),
              sectionId: stage.sectionId,
              document: Redacted.make({
                ...Redacted.value(held.document),
                label: inEnglish('Refused without the type lock'),
              }),
              revision: held.revision,
              codebook: [
                {
                  sectionId: codebookSection,
                  document: Redacted.make({
                    ...Redacted.value(before.document),
                    color: 'node-color-seq-7',
                  }),
                },
              ],
            }),
          ),
          'InvalidShape',
        );

        expect(refused.sectionId).toBe(codebookSection);
        expect(refused.issues[0]?.path).toEqual(['codebook']);
        expect((await read(codebookSection)).revision).toEqual(before.revision);
        expect(
          Redacted.value((await read(stage.sectionId)).document).label,
        ).not.toEqual(inEnglish('Refused without the type lock'));
      } finally {
        await call(
          ADA,
          host.rpc('ReleaseLock', { protocolId, sectionId: stage.sectionId }),
        );
      }
    });

    it('refuses a section someone else created after the writer found it missing', async () => {
      const contested = sid(`codebook:node:${randomUUID()}`);
      const stage = await createStage(ADA, 'Saved over a contested type');
      const held = await call(
        ADA,
        host.rpc('AcquireLock', { protocolId, sectionId: stage.sectionId }),
      );
      if (held.lock !== 'held') throw new Error('the section was taken');
      await call(
        GRACE,
        host.rpc('Create', {
          protocolId,
          requestId: randomUUID(),
          kind: 'stage',
          document: Redacted.make({
            type: 'Information',
            label: inEnglish('Created beside the contested type'),
            content: inEnglish('# Created beside the contested type'),
          }),
          codebook: [
            {
              sectionId: contested,
              document: Redacted.make({ ...invented, name: 'Grace’s type' }),
            },
          ],
        }),
      );

      try {
        const refused = await expectRpcFailure(
          callExit(
            ADA,
            host.rpc('Submit', {
              protocolId,
              requestId: randomUUID(),
              sectionId: stage.sectionId,
              document: Redacted.make({
                ...Redacted.value(held.document),
                label: inEnglish('Refused over a contested type'),
              }),
              revision: held.revision,
              codebook: [
                { sectionId: contested, document: Redacted.make(invented) },
              ],
            }),
          ),
          'InvalidShape',
        );

        expect(refused.sectionId).toBe(contested);
        expect(Redacted.value((await read(contested)).document).name).toBe(
          'Grace’s type',
        );
      } finally {
        await call(
          ADA,
          host.rpc('ReleaseLock', { protocolId, sectionId: stage.sectionId }),
        );
      }
    });

    it('refuses a create carrying an existing codebook section the writer does not hold', async () => {
      const codebookSection = sid(`codebook:node:${reference.typeId}`);
      const before = await read(codebookSection);
      const stagesBefore = (
        await call(ADA, host.rpc('ListSections', { protocolId }))
      ).sectionIds.length;

      const refused = await expectRpcFailure(
        callExit(
          ADA,
          host.rpc('Create', {
            protocolId,
            requestId: randomUUID(),
            kind: 'stage',
            document: Redacted.make({
              type: 'Information',
              label: inEnglish('Refused create'),
              content: inEnglish('# Refused create'),
            }),
            codebook: [
              {
                sectionId: codebookSection,
                document: Redacted.make({
                  ...Redacted.value(before.document),
                  color: 'node-color-seq-7',
                }),
              },
            ],
          }),
        ),
        'InvalidShape',
      );

      expect(refused.sectionId).toBe(codebookSection);
      expect((await read(codebookSection)).revision).toEqual(before.revision);
      expect(
        (await call(ADA, host.rpc('ListSections', { protocolId }))).sectionIds
          .length,
      ).toBe(stagesBefore);
    });
  });
});
