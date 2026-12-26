import { Exit, Predicate, Redacted, Schema } from 'effect';
import { describe, expect, it } from 'vitest';

import { ProtocolBuilderGroup } from '@codaco/protocol-builder-core/contract';
import type { ProtocolEvent } from '@codaco/protocol-builder-core/contract/schemas';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { assembleProtocolSections } from '@codaco/protocol-builder-core/sections/protocol-document';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  dynamicValueNameFor,
  validateProtocol,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';

import { attempt } from '../../../state/attempt.ts';
import type { ProtocolBuilderAdapter } from '../../../state/context.ts';
import type { ResourcePromotion } from '../../../state/hooks.ts';
import {
  fixtureLayoutId,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../protocolFixture.ts';
import {
  createInMemoryHost,
  type InMemoryHost,
} from '../createInMemoryHost.ts';
import { sectionsFromProtocol } from '../sectionsFromProtocol.ts';
import { committedSource } from './committedSource.ts';
import { revealed } from './revealed.ts';

const SPARE = testTypeId('spare');
const GHOST = testTypeId('ghost');
const INVENTED_TYPE = testTypeId('invented-type');
const EGO_AGE = testVariableId('ego_age');
const PERSON_TYPE = fixtureTypeId('node', 'person');
const NAME = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name');
const RELATIONSHIP_TO_EGO = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'relationship_to_ego',
);
const FLAGGED = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'flagged',
);

/** The edit these calls are made from: one editor, open throughout. */
const EDIT = 'edit-1';

/** A fresh idempotency key: every write below is its own intent. */
let writes = 0;
const nextRequestId = (): string => `write-${++writes}`;

const FIXTURE: Record<string, unknown> = allInterfaces;

const INFORMATION = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('information-1'),
});
const STAGE_ORDER = sectionId({ kind: 'stageOrder' });
const PERSON = sectionId({ kind: 'codebookNode', typeId: PERSON_TYPE });
const ALTER_FORM = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('alter-form-1'),
});
const QUICK_ADD = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('name-generator-quick-add-1'),
});
const NAME_GENERATOR = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('name-generator-1'),
});

const SOCIOGRAM = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('sociogram-1'),
});

const EGO = sectionId({ kind: 'codebookEgo' });

const COLLABORATOR = {
  sessionId: 'session-2',
  userId: 'user-2',
  displayName: 'Grace',
};

function host(): InMemoryHost {
  let minted = 0;
  return createInMemoryHost({
    sections: sectionsFromProtocol(FIXTURE),
    nextId: () => testId(`minted-${++minted}`),
  });
}

/** The lock, then the whole section back with whatever the edit promotes. */
async function submitHeld(
  subject: InMemoryHost,
  section: ReturnType<typeof sectionId>,
  promote?: Readonly<{
    editId: string;
    resourceIds: readonly [string, ...string[]];
  }>,
  requestId = nextRequestId(),
) {
  const held = await subject.adapter.rpcCall('AcquireLock', {
    protocolId: subject.protocolId,
    sectionId: section,
  });
  return subject.adapter.rpcCall('Submit', {
    protocolId: subject.protocolId,
    requestId,
    sectionId: section,
    document: held.document,
    revision: held.revision,
    ...(promote === undefined ? {} : { promote }),
  });
}

async function watchUntil(
  adapter: ProtocolBuilderAdapter,
  payload: Readonly<{ protocolId: string; since?: string }>,
  enough: (events: readonly ProtocolEvent[]) => boolean,
): Promise<ProtocolEvent[]> {
  const controller = new AbortController();
  const events: ProtocolEvent[] = [];
  await adapter
    .rpcStream(
      'WatchProtocol',
      payload,
      (event) => {
        if (controller.signal.aborted) return;
        events.push(event);
        if (enough(events)) controller.abort();
      },
      controller.signal,
    )
    .catch((error: unknown) => {
      if (!controller.signal.aborted) throw error;
    });
  return events;
}

function cursorsOf(events: readonly ProtocolEvent[]): string[] {
  return events.flatMap((event) =>
    event.type !== 'presence' && event.cursor !== undefined
      ? [event.cursor]
      : [],
  );
}

async function watchCursors(
  subject: InMemoryHost,
  count: number,
): Promise<string[]> {
  const held = await subject.adapter.rpcCall('AcquireLock', {
    protocolId: subject.protocolId,
    sectionId: INFORMATION,
  });
  for (const label of ['one', 'two']) {
    await subject.adapter.rpcCall('Submit', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label,
      }),
      revision: held.revision,
    });
  }
  const events = await watchUntil(
    subject.adapter,
    { protocolId: subject.protocolId },
    (seen) => cursorsOf(seen).length === count,
  );
  return cursorsOf(events);
}

const PORTRAIT_BYTES = () => new Uint8Array([1, 2, 3]);

/** A second edit, open beside the first in the same session. */
const OTHER_EDIT = 'edit-2';

/** A file imported as `portrait.png` by one edit, whatever is inside it. */
async function stagePortraitBytes(
  subject: InMemoryHost,
  editId: string,
  requestId: string,
  bytes: Uint8Array,
): Promise<string> {
  const staged = await subject.adapter.rpcCall('ResourcesStage', {
    protocolId: subject.protocolId,
    editId,
    requestId,
    request: {
      kind: 'content',
      contentKind: 'image',
      name: Redacted.make('Portrait'),
      source: Redacted.make('portrait.png'),
      contentType: 'image/png',
      bytes: Redacted.make(bytes),
    },
  });
  if (staged.status !== 'ok') throw new Error(staged.failure.message);
  return staged.data.descriptor.id;
}

/** The bytes this host hands back for a committed resource. */
async function committedBytes(
  subject: InMemoryHost,
  resourceId: string,
): Promise<string> {
  const preview = await subject.adapter.rpcCall('ResourcesPreview', {
    protocolId: subject.protocolId,
    resourceId,
  });
  if (preview.status !== 'ok') throw new Error(preview.failure.message);
  return Redacted.value(preview.data.url);
}

async function dataUrl(bytes: Uint8Array): Promise<string> {
  const encoded = Buffer.from(bytes).toString('base64');
  return `data:image/png;base64,${encoded}`;
}

function manifestSource(subject: InMemoryHost, resourceId: string): unknown {
  const entry = subject.store.read(sectionId({ kind: 'assets' })).document[
    resourceId
  ];
  if (typeof entry !== 'object' || entry === null) {
    throw new Error(`no manifest entry for ${resourceId}`);
  }
  return (entry as Record<string, unknown>).source;
}

/** A staged image, as an edit that imported a file holds one. */
async function stagePortrait(subject: InMemoryHost): Promise<string> {
  const staged = await subject.adapter.rpcCall('ResourcesStage', {
    protocolId: subject.protocolId,
    editId: EDIT,
    requestId: 'request-1',
    request: {
      kind: 'content',
      contentKind: 'image',
      name: Redacted.make('Portrait'),
      source: Redacted.make('portrait.png'),
      contentType: 'image/png',
      bytes: Redacted.make(new Uint8Array([1, 2, 3])),
    },
  });
  if (staged.status !== 'ok') throw new Error(staged.failure.message);
  return staged.data.descriptor.id;
}

/** A roster file an edit imported, whatever the bytes say. */
async function stageRoster(
  subject: InMemoryHost,
  source: string,
  contentType: string,
  text: string,
): Promise<string> {
  const staged = await subject.adapter.rpcCall('ResourcesStage', {
    protocolId: subject.protocolId,
    editId: EDIT,
    requestId: 'request-1',
    request: {
      kind: 'content',
      contentKind: 'network',
      name: Redacted.make('Roster'),
      source: Redacted.make(source),
      contentType,
      // jsdom's `TextEncoder` answers with Node's `Uint8Array`, which the
      // contract's `instanceof` check does not know.
      bytes: Redacted.make(new Uint8Array(new TextEncoder().encode(text))),
    },
  });
  if (staged.status !== 'ok') throw new Error(staged.failure.message);
  return staged.data.descriptor.id;
}

/** An Information stage, without an id, whose body is that resource. */
function informationNaming(
  subject: InMemoryHost,
  resourceId: string,
): SectionDoc {
  const { id: _id, ...template } = subject.store.read(INFORMATION).document;
  return {
    ...template,
    content: { 'en-US': `![](asset:${resourceId})` },
  };
}

function stageOrder(subject: InMemoryHost): string[] {
  const order = subject.store.read(STAGE_ORDER).document.stages;
  if (!Array.isArray(order)) throw new Error('stage order is not a list');
  return order.filter((entry): entry is string => typeof entry === 'string');
}

describe('the in-memory host', () => {
  it('seeds every stage of the fixture as its own section', () => {
    const subject = host();
    const stages = stageOrder(subject);
    expect(stages.length).toBeGreaterThan(0);
    for (const stage of stages) {
      expect(
        subject.store.has(sectionId({ kind: 'stage', stageId: stage })),
      ).toBe(true);
    }
  });

  it('refuses a submit from a caller that never took the lock', async () => {
    const subject = host();
    const before = subject.store.read(INFORMATION);
    const { refusal, isSuccess } = await attempt(subject.adapter, 'Submit', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...before.document,
        label: 'Renamed by a non-holder',
      }),
      revision: before.revision,
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('NotLockHolder');
    expect(subject.store.read(INFORMATION).document.label).toEqual(
      before.document.label,
    );
  });

  it('refuses a submit while a collaborator holds the lock, and names them', async () => {
    const subject = host();
    const collaborator = subject.asCollaborator(COLLABORATOR);
    await collaborator.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: INFORMATION,
    });

    const readOnly = await subject.adapter.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: INFORMATION,
    });
    expect(readOnly.lock).toBe('readOnly');
    expect(
      readOnly.lock === 'readOnly' &&
        readOnly.holder !== undefined &&
        Redacted.value(readOnly.holder.displayName),
    ).toBe('Grace');

    const { refusal, isSuccess } = await attempt(subject.adapter, 'Submit', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(readOnly.document),
        label: 'Renamed by a spectator',
      }),
      revision: readOnly.revision,
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('NotLockHolder');
    expect(revealed(refusalData(refusal))).toMatchObject({
      sectionId: INFORMATION,
      holder: { displayName: 'Grace' },
    });
    expect(subject.store.read(INFORMATION).document.label).not.toEqual({
      'en-US': 'Renamed by a spectator',
    });
  });

  it('writes the whole section for the lock holder', async () => {
    const subject = host();
    const held = await subject.adapter.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: INFORMATION,
    });
    const { revision } = await subject.adapter.rpcCall('Submit', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Renamed by the holder',
      }),
      revision: held.revision,
    });

    expect(revision.sequence).toBeGreaterThan(held.revision.sequence);
    expect(subject.store.read(INFORMATION).document.label).toEqual(
      'Renamed by the holder',
    );
  });

  it('refuses a submit whose document is not shaped like the section', async () => {
    const subject = host();
    await subject.adapter.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: INFORMATION,
    });
    const { refusal, isSuccess } = await attempt(subject.adapter, 'Submit', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        id: fixtureStageId('information-1'),
        type: 'NotAnInterface',
      }),
      revision: subject.store.read(INFORMATION).revision,
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('InvalidShape');
  });

  it('names the row inside the stage that a refused submit is about', async () => {
    const subject = host();
    await subject.adapter.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: SOCIOGRAM,
    });
    const held = subject.store.read(SOCIOGRAM);
    const prompts: unknown = held.document.prompts;
    if (!Array.isArray(prompts) || !Predicate.isObject(prompts[0])) {
      throw new Error('the fixture sociogram has no prompt');
    }
    const sortRule = testId('refused-sort-rule');
    const document = {
      ...held.document,
      prompts: [
        {
          ...prompts[0],
          sortOrder: [
            {
              id: sortRule,
              property: testId('sorted-attribute'),
              direction: 'sideways',
            },
          ],
        },
        ...prompts.slice(1),
      ],
    };

    const { refusal } = await attempt(subject.adapter, 'Submit', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      sectionId: SOCIOGRAM,
      document: Redacted.make(document),
      revision: held.revision,
    });

    expect(refusal?._tag).toBe('InvalidShape');
    expect(revealed(refusalData(refusal))).toEqual({
      sectionId: SOCIOGRAM,
      issues: [
        expect.objectContaining({
          path: ['prompts', 0, 'sortOrder', 0],
          objectId: sortRule,
        }),
      ],
    });
  });

  it('registers a created stage in the stage order in the same revision', async () => {
    const subject = host();
    const template = subject.store.read(INFORMATION).document;
    const { id: _id, ...withoutId } = template;
    const before = stageOrder(subject);

    const created = await subject.adapter.rpcCall('Create', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make(withoutId),
      position: 1,
    });

    const stageIdOfCreated = sectionId({
      kind: 'stage',
      stageId: testId('minted-1'),
    });
    expect(created.sectionId).toBe(stageIdOfCreated);
    expect(subject.store.has(stageIdOfCreated)).toBe(true);
    expect(subject.store.read(stageIdOfCreated).document.id).toBe(
      testId('minted-1'),
    );

    const after = stageOrder(subject);
    expect(after).toHaveLength(before.length + 1);
    expect(after[1]).toBe(testId('minted-1'));
    // Both writes carry the protocol revision the create advanced to, which is
    // what "atomic" means for a watcher reading the stream in order.
    expect(subject.store.read(STAGE_ORDER).revision.sequence).toBe(
      created.revision.sequence,
    );
  });

  /**
   * The gap `submit` cannot close: a stage being ADDED can carry a file the
   * researcher imported while composing it, and there is no earlier revision
   * of that stage to promote it with.
   */
  it("promotes what a created stage names, in the created stage's own revision", async () => {
    const subject = host();
    const staged = await stagePortrait(subject);

    const created = await subject.adapter.rpcCall('Create', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make(informationNaming(subject, staged)),
      promote: { editId: EDIT, resourceIds: [staged] },
    });

    expect(created.promoted).toEqual([
      expect.objectContaining({ id: staged, status: 'committed' }),
    ]);
    const assets = subject.store.read(sectionId({ kind: 'assets' }));
    expect(assets.document[staged]).toMatchObject({
      name: 'Portrait',
      type: 'image',
      source: committedSource(PORTRAIT_BYTES(), 'portrait.png'),
    });
    // The section, the pointer that holds it and the manifest are one
    // revision, which is what a watcher reading the stream in order sees.
    expect(assets.revision.sequence).toBe(created.revision.sequence);
    expect(subject.store.read(created.sectionId).revision.sequence).toBe(
      created.revision.sequence,
    );
    expect(subject.store.read(STAGE_ORDER).revision.sequence).toBe(
      created.revision.sequence,
    );
  });

  it('creates neither the stage nor its pointer when a promotion fails', async () => {
    const subject = host();
    const before = stageOrder(subject);
    const assetsBefore = subject.store.read(sectionId({ kind: 'assets' }));

    const { refusal, isSuccess } = await attempt(subject.adapter, 'Create', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make(informationNaming(subject, 'never-staged')),
      promote: { editId: EDIT, resourceIds: ['never-staged'] },
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('PromotionFailed');
    // No section id: the host mints one only for a create it is going to make.
    expect(revealed(refusalData(refusal))).toEqual({
      failure: {
        reason: 'not-found',
        message: 'no such staged resource',
        retryable: false,
        resourceId: 'never-staged',
      },
    });
    expect(stageOrder(subject)).toEqual(before);
    expect(subject.store.read(sectionId({ kind: 'assets' }))).toEqual(
      assetsBefore,
    );
    expect(
      subject.store.has(
        sectionId({ kind: 'stage', stageId: testId('minted-1') }),
      ),
    ).toBe(false);
  });

  it('answers a repeated create with the stage it already made', async () => {
    const subject = host();
    const staged = await stagePortrait(subject);
    const create = () =>
      subject.adapter.rpcCall('Create', {
        protocolId: subject.protocolId,
        // The same request id: one intent, asked again because its answer was
        // lost.
        requestId: 'write-again',
        kind: 'stage',
        document: Redacted.make(informationNaming(subject, staged)),
        promote: { editId: EDIT, resourceIds: [staged] },
      });

    const first = await create();
    const order = stageOrder(subject);
    const again = await create();

    // The answer to the first can be lost. Minting a second stage for the
    // retry would leave the protocol with two copies of it and the researcher
    // never told about the first.
    expect(again.sectionId).toBe(first.sectionId);
    expect(again.revision).toEqual(first.revision);
    expect(revealed(again.promoted)).toEqual(revealed(first.promoted));
    expect(stageOrder(subject)).toEqual(order);
  });

  it('refuses to create a section whose document is not shaped like one', async () => {
    const subject = host();
    const { refusal, isSuccess } = await attempt(subject.adapter, 'Create', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make({ type: 'NotAnInterface' }),
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('InvalidShape');
    expect(stageOrder(host())).toEqual(stageOrder(subject));
  });

  it('takes every section a refactor writes, or names who holds one', async () => {
    const subject = host();
    const collaborator = subject.asCollaborator(COLLABORATOR);
    await collaborator.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: PERSON,
    });

    const { refusal, isSuccess } = await attempt(
      subject.adapter,
      'RefactorDeleteVariable',
      {
        protocolId: subject.protocolId,
        subject: { entity: 'node', type: PERSON_TYPE },
        variableId: RELATIONSHIP_TO_EGO,
      },
    );

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('SectionsLocked');
    expect(revealed(refusalData(refusal))).toMatchObject({
      blocked: [{ sectionId: PERSON, holder: { displayName: 'Grace' } }],
    });

    await collaborator.rpcCall('ReleaseLock', {
      protocolId: subject.protocolId,
      sectionId: PERSON,
    });
    const applied = await subject.adapter.rpcCall('RefactorDeleteVariable', {
      protocolId: subject.protocolId,
      subject: { entity: 'node', type: PERSON_TYPE },
      variableId: RELATIONSHIP_TO_EGO,
    });
    expect(applied.changedSections).toContain(PERSON);
    const variables = subject.store.read(PERSON).document.variables;
    expect(
      typeof variables === 'object' &&
        variables !== null &&
        Object.hasOwn(variables, RELATIONSHIP_TO_EGO),
    ).toBe(false);
  });

  it('strips a reference the schema declares outside a prompt', async () => {
    const subject = host();
    const before = fieldVariables(subject.store.read(ALTER_FORM).document);
    expect(before).toContain(RELATIONSHIP_TO_EGO);

    const applied = await subject.adapter.rpcCall('RefactorDeleteVariable', {
      protocolId: subject.protocolId,
      subject: { entity: 'node', type: PERSON_TYPE },
      variableId: RELATIONSHIP_TO_EGO,
    });

    // The only reference to it in the fixture is a form field on the alter
    // form, which nothing reading `prompts[].variable` would ever reach.
    expect(applied.changedSections).toContain(ALTER_FORM);
    expect(
      fieldVariables(subject.store.read(ALTER_FORM).document),
    ).not.toContain(RELATIONSHIP_TO_EGO);
    expect(fieldVariables(subject.store.read(ALTER_FORM).document)).toContain(
      FLAGGED,
    );
  });

  it('refuses a deletion whose references it cannot remove, and names them', async () => {
    const subject = host();
    const { refusal, isSuccess } = await attempt(
      subject.adapter,
      'RefactorDeleteVariable',
      {
        protocolId: subject.protocolId,
        subject: { entity: 'node', type: PERSON_TYPE },
        variableId: NAME,
      },
    );

    // `name` is the quick-add stage's whole reason to exist, and the name
    // generator's only form field: neither reference is a list entry the host
    // can drop and leave a stage the researcher would recognise, so it says
    // so rather than leaving them naming a variable that is gone.
    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('ReferencesRemain');
    expect(revealed(refusalData(refusal))).toMatchObject({
      remaining: expect.arrayContaining([
        { sectionId: QUICK_ADD, path: ['quickAdd'] },
        { sectionId: NAME_GENERATOR, path: ['form', 'fields', 0, 'variable'] },
      ]),
    });
    const variables = subject.store.read(PERSON).document.variables;
    expect(
      typeof variables === 'object' &&
        variables !== null &&
        Object.hasOwn(variables, NAME),
    ).toBe(true);
  });

  it('refuses to delete an entity type the stages are still about', async () => {
    const subject = host();
    const { refusal, isSuccess } = await attempt(
      subject.adapter,
      'RefactorDeleteEntityType',
      {
        protocolId: subject.protocolId,
        entity: 'node',
        typeId: PERSON_TYPE,
      },
    );

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('ReferencesRemain');
    expect(revealed(refusalData(refusal))).toMatchObject({
      remaining: expect.arrayContaining([
        { sectionId: QUICK_ADD, path: ['subject', 'types', 0] },
      ]),
    });
    expect(subject.store.has(PERSON)).toBe(true);
  });

  it('deletes an entity type nothing refers to', async () => {
    const spare = sectionId({ kind: 'codebookNode', typeId: SPARE });
    const subject = createInMemoryHost({
      sections: {
        ...sectionsFromProtocol(FIXTURE),
        [spare]: nodeTypeFixture({
          name: 'Spare',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {},
        }),
      },
    });

    const applied = await subject.adapter.rpcCall('RefactorDeleteEntityType', {
      protocolId: subject.protocolId,
      entity: 'node',
      typeId: SPARE,
    });

    expect(applied.changedSections).toEqual([spare]);
    expect(subject.store.has(spare)).toBe(false);
  });

  it('refuses deleting a node type whose attribute a function in a filter reads', async () => {
    const spare = sectionId({ kind: 'codebookNode', typeId: SPARE });
    const size = testVariableId('spare size');
    const sum = testId('sum');
    const sections = sectionsFromProtocol(FIXTURE);
    const reading = {
      ...sections[SOCIOGRAM],
      functions: {
        [sum]: {
          function: 'add',
          values: [
            {
              value: dynamicValueNameFor({
                kind: 'attribute',
                role: 'node',
                variableId: size,
              }),
            },
            { number: 1 },
          ],
        },
      },
      filter: {
        rules: [
          {
            type: 'function',
            id: testId('sum rule'),
            options: { function: sum, operator: 'GREATER_THAN', value: 3 },
          },
        ],
      },
    };
    const subject = createInMemoryHost({
      sections: {
        ...sections,
        [spare]: nodeTypeFixture({
          name: 'Spare',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: { [size]: { name: 'size', type: 'number' } },
        }),
        [SOCIOGRAM]: reading,
      },
    });

    const { refusal, isSuccess } = await attempt(
      subject.adapter,
      'RefactorDeleteEntityType',
      { protocolId: subject.protocolId, entity: 'node', typeId: SPARE },
    );

    expect(isSuccess).toBe(false);
    expect(revealed(refusalData(refusal))).toMatchObject({
      remaining: [
        {
          sectionId: SOCIOGRAM,
          path: ['functions', sum, 'values', 0, 'value'],
        },
      ],
    });
    expect(subject.store.has(spare)).toBe(true);
    expect(subject.store.read(SOCIOGRAM).document).toEqual(reading);
  });

  it('refuses deleting a node type an endpoint rule names', async () => {
    const spare = sectionId({ kind: 'codebookNode', typeId: SPARE });
    const ruled = sectionId({
      kind: 'codebookEdge',
      typeId: testTypeId('ruled'),
    });
    const endpointRules = [
      { sourceType: PERSON_TYPE, targetType: PERSON_TYPE },
      { sourceType: SPARE, targetType: PERSON_TYPE },
    ];
    const subject = createInMemoryHost({
      sections: {
        ...sectionsFromProtocol(FIXTURE),
        [spare]: {
          name: 'Spare',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {},
        },
        [ruled]: { name: 'Ruled', color: 'edge-color-seq-1', endpointRules },
      },
    });

    const { refusal, isSuccess } = await attempt(
      subject.adapter,
      'RefactorDeleteEntityType',
      { protocolId: subject.protocolId, entity: 'node', typeId: SPARE },
    );

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('ReferencesRemain');
    expect(revealed(refusalData(refusal))).toMatchObject({
      remaining: [
        { sectionId: ruled, path: ['endpointRules', 1, 'sourceType'] },
      ],
    });
    expect(subject.store.has(spare)).toBe(true);
    expect(subject.store.read(ruled).document.endpointRules).toEqual(
      endpointRules,
    );
  });

  describe('setting the direction of an edge type', () => {
    const KNOWS_TYPE = fixtureTypeId('edge', 'knows');
    const KNOWS = sectionId({ kind: 'codebookEdge', typeId: KNOWS_TYPE });
    const FAMILY_EDGE_TYPE = fixtureTypeId('edge', 'family_edge');
    const RELATIVE_TYPE = fixtureTypeId('node', 'family member');
    const ONE_TO_MANY = sectionId({
      kind: 'stage',
      stageId: fixtureStageId('one-to-many-dyad-census-1'),
    });
    const PEDIGREE = sectionId({
      kind: 'stage',
      stageId: fixtureStageId('family-pedigree-1'),
    });

    /** The fixture with `knows` directed, its rules naming one pair both ways, and a focal role. */
    const directedKnows = () => {
      const sections = sectionsFromProtocol(FIXTURE);
      const oneToMany = sections[ONE_TO_MANY];
      const prompts = Array.isArray(oneToMany?.prompts)
        ? oneToMany.prompts
        : [];
      return createInMemoryHost({
        sections: {
          ...sections,
          [KNOWS]: {
            ...sections[KNOWS],
            directed: true,
            endpointRules: [
              { sourceType: PERSON_TYPE, targetType: PERSON_TYPE },
              { sourceType: PERSON_TYPE, targetType: RELATIVE_TYPE },
              { sourceType: RELATIVE_TYPE, targetType: PERSON_TYPE },
            ],
          },
          [ONE_TO_MANY]: {
            ...oneToMany,
            prompts: prompts.map((prompt: unknown) =>
              typeof prompt === 'object' && prompt !== null
                ? { ...prompt, focalRole: 'target' }
                : prompt,
            ),
          },
        },
      });
    };

    it('switching to undirected merges the rules and removes the focal role, in one write', async () => {
      const subject = directedKnows();
      const applied = await subject.adapter.rpcCall(
        'RefactorSetEdgeTypeDirection',
        {
          protocolId: subject.protocolId,
          edgeTypeId: KNOWS_TYPE,
          directed: false,
        },
      );

      expect(applied.changedSections).toEqual([KNOWS, ONE_TO_MANY]);
      const knows = subject.store.read(KNOWS).document;
      expect(Object.hasOwn(knows, 'directed')).toBe(false);
      expect(knows.endpointRules).toEqual([
        { sourceType: PERSON_TYPE, targetType: PERSON_TYPE },
        { sourceType: PERSON_TYPE, targetType: RELATIVE_TYPE },
      ]);
      const prompts = subject.store.read(ONE_TO_MANY).document.prompts;
      const list = Array.isArray(prompts) ? prompts : [];
      const onKnows = list.filter((prompt) => prompt.createEdge === KNOWS_TYPE);
      const onOtherTypes = list.filter(
        (prompt) => prompt.createEdge !== KNOWS_TYPE,
      );
      expect(onKnows.length > 0 && onOtherTypes.length > 0).toBe(true);
      for (const prompt of onKnows) {
        expect(Object.hasOwn(prompt, 'focalRole')).toBe(false);
      }
      // A prompt on another directed type keeps its focal role.
      for (const prompt of onOtherTypes) {
        expect(prompt.focalRole).toBe('target');
      }
    });

    it('the edge type written by switching to undirected passes the codebook checks', async () => {
      const subject = directedKnows();
      await subject.adapter.rpcCall('RefactorSetEdgeTypeDirection', {
        protocolId: subject.protocolId,
        edgeTypeId: KNOWS_TYPE,
        directed: false,
      });

      const sections: Record<string, SectionDoc> = {};
      for (const id of subject.store.sectionIds()) {
        sections[id] = subject.store.read(id).document;
      }
      const result = await validateProtocol(assembleProtocolSections(sections));
      expect(
        result.success
          ? []
          : result.error.issues.map(
              ({ path, message }) => `${path.join('.')}: ${message}`,
            ),
      ).toEqual([]);
    });

    it('switching to directed writes only the edge type', async () => {
      const subject = host();
      const applied = await subject.adapter.rpcCall(
        'RefactorSetEdgeTypeDirection',
        {
          protocolId: subject.protocolId,
          edgeTypeId: KNOWS_TYPE,
          directed: true,
        },
      );

      expect(applied.changedSections).toEqual([KNOWS]);
      expect(subject.store.read(KNOWS).document.directed).toBe(true);
    });

    it('writes the rest of the edge type the editor saved in the same write', async () => {
      const subject = host();
      const stored = subject.store.read(KNOWS).document;
      const applied = await subject.adapter.rpcCall(
        'RefactorSetEdgeTypeDirection',
        {
          protocolId: subject.protocolId,
          edgeTypeId: KNOWS_TYPE,
          directed: true,
          properties: Redacted.make({
            ...stored,
            name: 'Acquainted',
            endpointRules: [
              { sourceType: PERSON_TYPE, targetType: RELATIVE_TYPE },
            ],
          }),
        },
      );

      expect(applied.changedSections).toEqual([KNOWS]);
      expect(subject.store.read(KNOWS).document).toEqual({
        ...stored,
        name: 'Acquainted',
        directed: true,
        endpointRules: [{ sourceType: PERSON_TYPE, targetType: RELATIVE_TYPE }],
      });
    });

    it('refuses properties the edge type section cannot hold, and writes nothing', async () => {
      const subject = host();
      const stored = subject.store.read(KNOWS).document;
      const { refusal, isSuccess } = await attempt(
        subject.adapter,
        'RefactorSetEdgeTypeDirection',
        {
          protocolId: subject.protocolId,
          edgeTypeId: KNOWS_TYPE,
          directed: true,
          properties: Redacted.make({ ...stored, name: 42 }),
        },
      );

      expect(isSuccess).toBe(false);
      expect(refusal?._tag).toBe('InvalidShape');
      expect(subject.store.read(KNOWS).document).toEqual(stored);
    });

    it('removes the stored endpoint rules when the properties leave them out', async () => {
      const subject = directedKnows();
      const { endpointRules: _stored, ...withoutRules } =
        subject.store.read(KNOWS).document;
      await subject.adapter.rpcCall('RefactorSetEdgeTypeDirection', {
        protocolId: subject.protocolId,
        edgeTypeId: KNOWS_TYPE,
        directed: false,
        properties: Redacted.make(withoutRules),
      });

      expect(
        Object.hasOwn(subject.store.read(KNOWS).document, 'endpointRules'),
      ).toBe(false);
    });

    it('keeps the stored attributes whatever the properties say of them', async () => {
      const subject = host();
      const stored = subject.store.read(KNOWS).document;
      expect(stored.variables).toBeDefined();
      await subject.adapter.rpcCall('RefactorSetEdgeTypeDirection', {
        protocolId: subject.protocolId,
        edgeTypeId: KNOWS_TYPE,
        directed: true,
        properties: Redacted.make({ ...stored, variables: {} }),
      });

      expect(subject.store.read(KNOWS).document.variables).toEqual(
        stored.variables,
      );
    });

    it('refuses making the edge type of a Family Pedigree directed', async () => {
      const subject = host();
      const { refusal, isSuccess } = await attempt(
        subject.adapter,
        'RefactorSetEdgeTypeDirection',
        {
          protocolId: subject.protocolId,
          edgeTypeId: FAMILY_EDGE_TYPE,
          directed: true,
        },
      );

      expect(isSuccess).toBe(false);
      expect(refusal?._tag).toBe('ReferencesRemain');
      expect(revealed(refusalData(refusal))).toMatchObject({
        remaining: [
          { sectionId: PEDIGREE, path: ['edgeConfiguration', 'type'] },
        ],
      });
      const family = subject.store.read(
        sectionId({ kind: 'codebookEdge', typeId: FAMILY_EDGE_TYPE }),
      ).document;
      expect(Object.hasOwn(family, 'directed')).toBe(false);
    });
  });

  const COMPOSER_WITH_ENTRIES = sectionId({
    kind: 'stage',
    stageId: fixtureStageId('network-composer-1'),
  });
  const SPARE_NAME = testVariableId('spare_name');
  const spareEntry = {
    id: testId('spare-entry'),
    subject: { entity: 'node', type: SPARE },
    label: { 'en-US': 'Add a spare' },
    quickAdd: SPARE_NAME,
  };

  /** The fixture with a spare node type, and the Composer's node entries replaced by `entries`. */
  function hostWithComposerEntries(
    entries: (current: unknown[]) => unknown[],
  ): InMemoryHost {
    const sections = sectionsFromProtocol(FIXTURE);
    const composer = sections[COMPOSER_WITH_ENTRIES];
    const current = Array.isArray(composer?.nodes) ? composer.nodes : [];
    return createInMemoryHost({
      sections: {
        ...sections,
        [sectionId({ kind: 'codebookNode', typeId: SPARE })]: {
          name: 'Spare',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: { [SPARE_NAME]: { name: 'name', type: 'text' } },
        },
        [COMPOSER_WITH_ENTRIES]: { ...composer, nodes: entries(current) },
      },
    });
  }

  it('deleting a node type that one of two Composer node entries names removes that entry', async () => {
    const subject = hostWithComposerEntries((current) => [
      ...current,
      spareEntry,
    ]);
    const before = subject.store.read(COMPOSER_WITH_ENTRIES).document.nodes;

    const applied = await subject.adapter.rpcCall('RefactorDeleteEntityType', {
      protocolId: subject.protocolId,
      entity: 'node',
      typeId: SPARE,
    });

    expect(applied.changedSections).toEqual(
      expect.arrayContaining([COMPOSER_WITH_ENTRIES]),
    );
    expect(subject.store.read(COMPOSER_WITH_ENTRIES).document.nodes).toEqual(
      Array.isArray(before) ? before.slice(0, -1) : [],
    );
  });

  it("refuses deleting the node type of a Composer's only node entry", async () => {
    const subject = hostWithComposerEntries(() => [spareEntry]);

    const { refusal, isSuccess } = await attempt(
      subject.adapter,
      'RefactorDeleteEntityType',
      { protocolId: subject.protocolId, entity: 'node', typeId: SPARE },
    );

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('ReferencesRemain');
    expect(revealed(refusalData(refusal))).toMatchObject({
      remaining: expect.arrayContaining([
        {
          sectionId: COMPOSER_WITH_ENTRIES,
          path: ['nodes', 0, 'subject', 'type'],
        },
      ]),
    });
    expect(subject.store.read(COMPOSER_WITH_ENTRIES).document.nodes).toEqual([
      spareEntry,
    ]);
  });

  it('hands out a copy of a section document, not the one it stores', async () => {
    const subject = host();
    const read = await subject.adapter.rpcCall('GetSection', {
      protocolId: subject.protocolId,
      sectionId: INFORMATION,
    });
    const content = Redacted.value(read.document).content;
    if (typeof content !== 'object' || content === null) {
      throw new Error('the fixture has no content');
    }

    Reflect.set(content, 'smuggled', 'not submitted');

    const again = subject.store.read(INFORMATION).document.content;
    expect(again).not.toHaveProperty('smuggled');
  });

  it('refuses every resource call that names another protocol', async () => {
    const subject = host();
    const elsewhere = 'protocol-2';
    const refusals = [
      (
        await attempt(subject.adapter, 'ResourcesList', {
          protocolId: elsewhere,
        })
      ).refusal?._tag,
      (
        await attempt(subject.adapter, 'ResourcesStage', {
          protocolId: elsewhere,
          editId: EDIT,
          requestId: 'request-1',
          request: {
            kind: 'content',
            contentKind: 'image',
            name: Redacted.make('Portrait'),
            source: Redacted.make('portrait.png'),
            contentType: 'image/png',
            bytes: Redacted.make(new Uint8Array([1, 2, 3])),
          },
        })
      ).refusal?._tag,
      (
        await attempt(subject.adapter, 'Submit', {
          protocolId: elsewhere,
          requestId: nextRequestId(),
          sectionId: INFORMATION,
          document: Redacted.make(subject.store.read(INFORMATION).document),
          revision: subject.store.read(INFORMATION).revision,
          promote: { editId: EDIT, resourceIds: ['whatever'] },
        })
      ).refusal?._tag,
      (
        await attempt(subject.adapter, 'ResourcesDiscard', {
          protocolId: elsewhere,
          editId: EDIT,
        })
      ).refusal?._tag,
      (
        await attempt(subject.adapter, 'ResourcesInspect', {
          protocolId: elsewhere,
          editId: EDIT,
          resourceId: 'whatever',
        })
      ).refusal?._tag,
      (
        await attempt(subject.adapter, 'ResourcesPreview', {
          protocolId: elsewhere,
          editId: EDIT,
          resourceId: 'whatever',
        })
      ).refusal?._tag,
    ];

    // A resource procedure that answered one of these would be reading, and
    // `promote` writing, another protocol's assets through this host.
    expect(refusals).toEqual(Array.from(refusals, () => 'ProtocolNotFound'));
    expect(
      subject.store.read(sectionId({ kind: 'assets' })).revision.sequence,
    ).toBe(0n);
  });

  /**
   * A promotion names resource ids and nothing else, and the key's value is
   * what the manifest ends up holding — which is the file the researcher sends
   * on, and where both interview runtimes read it from to build the map. The
   * editor reads it back the same way, through `inspect`.
   */
  it('writes a staged secret’s value into the manifest, and reads it back', async () => {
    const subject = host();
    const staged = await subject.adapter.rpcCall('ResourcesStage', {
      protocolId: subject.protocolId,
      editId: EDIT,
      requestId: 'request-1',
      request: {
        kind: 'secret',
        name: Redacted.make('Mapbox token'),
        value: Redacted.make('pk.secret'),
      },
    });
    if (staged.status !== 'ok') throw new Error('staging a secret failed');
    const resourceId = staged.data.descriptor.id;

    const stagedInspection = await subject.adapter.rpcCall('ResourcesInspect', {
      protocolId: subject.protocolId,
      editId: EDIT,
      resourceId,
    });
    expect(
      stagedInspection.status === 'ok' &&
        stagedInspection.data.value !== undefined &&
        Redacted.value(stagedInspection.data.value),
    ).toBe('pk.secret');

    const promoted = await submitHeld(subject, INFORMATION, {
      editId: EDIT,
      resourceIds: [resourceId],
    });

    expect(promoted.promoted).toHaveLength(1);
    expect(
      subject.store.read(sectionId({ kind: 'assets' })).document[resourceId],
    ).toMatchObject({ type: 'apikey', value: 'pk.secret' });

    const committedInspection = await subject.adapter.rpcCall(
      'ResourcesInspect',
      {
        protocolId: subject.protocolId,
        resourceId,
      },
    );
    expect(
      committedInspection.status === 'ok' &&
        committedInspection.data.value !== undefined &&
        Redacted.value(committedInspection.data.value),
    ).toBe('pk.secret');
  });

  it('answers a repeated promotion with the one it committed', async () => {
    const subject = host();
    const staged = await subject.adapter.rpcCall('ResourcesStage', {
      protocolId: subject.protocolId,
      editId: EDIT,
      requestId: 'request-1',
      request: {
        kind: 'content',
        contentKind: 'image',
        name: Redacted.make('Portrait'),
        source: Redacted.make('portrait.png'),
        contentType: 'image/png',
        bytes: Redacted.make(new Uint8Array([1, 2, 3])),
      },
    });
    if (staged.status !== 'ok') throw new Error('staging failed');

    const promote = () =>
      submitHeld(
        subject,
        INFORMATION,
        { editId: EDIT, resourceIds: [staged.data.descriptor.id] },
        // The same request id: one save, asked again because its answer was
        // lost.
        'write-again',
      );
    const first = await promote();
    const committed = subject.store.read(sectionId({ kind: 'assets' }));
    const again = await promote();

    // The answer to the first can be lost; the retry carries the same id, and
    // what it is told is what was committed rather than a refusal it cannot
    // act on — and the manifest is not written a second time.
    expect(revealed(first.promoted)).toEqual(revealed(again.promoted));
    expect(subject.store.read(sectionId({ kind: 'assets' }))).toEqual(
      committed,
    );
    expect(committed.document[staged.data.descriptor.id]).toMatchObject({
      name: 'Portrait',
      source: committedSource(PORTRAIT_BYTES(), 'portrait.png'),
    });
  });

  it('writes neither the section nor the manifest when a promotion fails', async () => {
    const subject = host();
    const before = subject.store.read(INFORMATION);
    const assetsBefore = subject.store.read(sectionId({ kind: 'assets' }));

    const held = await subject.adapter.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: INFORMATION,
    });
    const { refusal, isSuccess } = await attempt(subject.adapter, 'Submit', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Renamed beside a bad promotion',
      }),
      revision: held.revision,
      promote: { editId: EDIT, resourceIds: ['never-staged'] },
    });

    // The section and the bytes it names are one revision or nothing: a
    // committed rename pointing at a resource this host does not hold is the
    // half-written state the two-call shape used to allow.
    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('PromotionFailed');
    expect(revealed(refusalData(refusal))).toMatchObject({
      sectionId: INFORMATION,
      failure: { reason: 'not-found', resourceId: 'never-staged' },
    });
    expect(subject.store.read(INFORMATION)).toEqual(before);
    expect(subject.store.read(sectionId({ kind: 'assets' }))).toEqual(
      assetsBefore,
    );
  });

  it("promotes the bytes in the submitting section's own revision", async () => {
    const subject = host();
    const staged = await subject.adapter.rpcCall('ResourcesStage', {
      protocolId: subject.protocolId,
      editId: EDIT,
      requestId: 'request-1',
      request: {
        kind: 'content',
        contentKind: 'image',
        name: Redacted.make('Portrait'),
        source: Redacted.make('portrait.png'),
        contentType: 'image/png',
        bytes: Redacted.make(new Uint8Array([1, 2, 3])),
      },
    });
    if (staged.status !== 'ok') throw new Error('staging failed');

    const written = await submitHeld(subject, INFORMATION, {
      editId: EDIT,
      resourceIds: [staged.data.descriptor.id],
    });

    // One sequence across both sections is what "atomic" means to a watcher
    // reading the stream in order.
    expect(
      subject.store.read(sectionId({ kind: 'assets' })).revision.sequence,
    ).toBe(written.revision.sequence);
    expect(subject.store.read(INFORMATION).revision.sequence).toBe(
      written.revision.sequence,
    );
  });

  it('keeps two imports of one filename as two assets', async () => {
    const subject = host();
    const mine = PORTRAIT_BYTES();
    const theirs = new Uint8Array([4, 5, 6, 7]);

    const first = await stagePortraitBytes(subject, EDIT, 'request-1', mine);
    await submitHeld(subject, INFORMATION, {
      editId: EDIT,
      resourceIds: [first],
    });
    const second = await stagePortraitBytes(
      subject,
      OTHER_EDIT,
      'request-2',
      theirs,
    );
    await subject.adapter.rpcCall('Create', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make(informationNaming(subject, second)),
      promote: { editId: OTHER_EDIT, resourceIds: [second] },
    });

    // Committed bytes are named by their content. Keyed by the filename the
    // researcher picked, the second import would have taken the first one's
    // place and every stage already naming it would show the new picture.
    expect(manifestSource(subject, first)).not.toEqual(
      manifestSource(subject, second),
    );
    expect(await committedBytes(subject, first)).toBe(await dataUrl(mine));
    expect(await committedBytes(subject, second)).toBe(await dataUrl(theirs));
  });

  it('removes a stage and its place in the stage order in one revision', async () => {
    const subject = host();
    const before = stageOrder(subject);

    const deleted = await subject.adapter.rpcCall('Delete', {
      protocolId: subject.protocolId,
      sectionId: INFORMATION,
    });

    expect(subject.store.has(INFORMATION)).toBe(false);
    expect(stageOrder(subject)).toHaveLength(before.length - 1);
    expect(stageOrder(subject)).not.toContain(fixtureStageId('information-1'));
    expect(deleted.changedSections).toEqual([INFORMATION, STAGE_ORDER]);
    expect(subject.store.read(STAGE_ORDER).revision.sequence).toBe(
      deleted.revision.sequence,
    );
    // A pointer left behind, or a section left out of the order, is a protocol
    // `assembleProtocolSections` refuses to put back together at all.
    expect(() => assembleProtocolSections(sectionsOf(subject))).not.toThrow();
  });

  it('refuses to delete a stage an editor holds, and names them', async () => {
    const subject = host();
    await subject.asCollaborator(COLLABORATOR).rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: INFORMATION,
    });

    const { refusal, isSuccess } = await attempt(subject.adapter, 'Delete', {
      protocolId: subject.protocolId,
      sectionId: INFORMATION,
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('SectionsLocked');
    expect(revealed(refusalData(refusal))).toMatchObject({
      blocked: [{ sectionId: INFORMATION, holder: { displayName: 'Grace' } }],
    });
    expect(subject.store.has(INFORMATION)).toBe(true);
    expect(stageOrder(subject)).toContain(fixtureStageId('information-1'));
  });

  it('refuses to delete a stage while the stage order is held', async () => {
    const subject = host();
    await subject.asCollaborator(COLLABORATOR).rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: STAGE_ORDER,
    });

    const { refusal, isSuccess } = await attempt(subject.adapter, 'Delete', {
      protocolId: subject.protocolId,
      sectionId: INFORMATION,
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('SectionsLocked');
    expect(revealed(refusalData(refusal))).toMatchObject({
      blocked: [{ sectionId: STAGE_ORDER, holder: { displayName: 'Grace' } }],
    });
    expect(subject.store.has(INFORMATION)).toBe(true);
  });

  it('creates the ego codebook a protocol does not have yet', async () => {
    const subject = withoutEgo();
    expect(subject.store.has(EGO)).toBe(false);

    const created = await subject.adapter.rpcCall('Create', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      kind: 'codebookEgo',
      document: Redacted.make({
        variables: {
          [EGO_AGE]: {
            name: 'ego_age',
            type: 'number',
            component: 'Number',
          },
        },
      }),
    });

    // Adding the first ego attribute is what creates the section, and there is
    // no other way to bring one into being.
    expect(created.sectionId).toBe(EGO);
    expect(subject.store.has(EGO)).toBe(true);
    expect(
      assembleProtocolSections(sectionsOf(subject)).codebook,
    ).toMatchObject({ ego: { variables: { [EGO_AGE]: { name: 'ego_age' } } } });
  });

  it('creates the interview’s section, and removes it with a write that leaves it empty', async () => {
    const subject = host();
    const interview = sectionId({ kind: 'codebookInterview' });
    expect(subject.store.has(interview)).toBe(false);

    const created = await subject.adapter.rpcCall('Create', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      kind: 'codebookInterview',
      document: Redacted.make({
        dynamicAttributes: {
          [testVariableId('total')]: {
            name: 'total',
            type: 'number',
            value: { number: 1 },
          },
        },
      }),
    });
    expect(created.sectionId).toBe(interview);
    expect(
      assembleProtocolSections(sectionsOf(subject)).codebook,
    ).toMatchObject({ interview: { dynamicAttributes: {} } });

    const held = await subject.adapter.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: interview,
    });
    if (held.lock === 'readOnly') throw new Error('the section is locked');
    await subject.adapter.rpcCall('Submit', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      sectionId: interview,
      document: Redacted.make({}),
      revision: held.revision,
    });

    expect(subject.store.has(interview)).toBe(false);
    expect(
      assembleProtocolSections(sectionsOf(subject)).codebook,
    ).not.toHaveProperty('interview');
  });

  it('refuses to create an ego codebook the protocol already has', async () => {
    const subject = host();
    const before = subject.store.read(EGO);

    const { refusal, isSuccess } = await attempt(subject.adapter, 'Create', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      kind: 'codebookEgo',
      document: Redacted.make({ variables: {} }),
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('SectionExists');
    expect(revealed(refusalData(refusal))).toMatchObject({ sectionId: EGO });
    expect(subject.store.read(EGO)).toEqual(before);
  });

  it('creates a layout under an id of its own, and renames it under its lock', async () => {
    const subject = host();

    const created = await subject.adapter.rpcCall('Create', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      kind: 'codebookLayout',
      document: Redacted.make({ name: 'positions' }),
    });
    const layoutId = created.sectionId.slice('codebook:layout:'.length);
    expect(created.sectionId).toBe(
      sectionId({ kind: 'codebookLayout', layoutId }),
    );

    const held = await subject.adapter.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: created.sectionId,
    });
    await subject.adapter.rpcCall('Submit', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      sectionId: created.sectionId,
      document: Redacted.make({ name: 'seating' }),
      revision: held.revision,
    });

    expect(
      assembleProtocolSections(sectionsOf(subject)).codebook,
    ).toMatchObject({ layouts: { [layoutId]: { name: 'seating' } } });
  });

  const createLayout = async (subject: ReturnType<typeof host>) =>
    subject.adapter.rpcCall('Create', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      kind: 'codebookLayout',
      document: Redacted.make({ name: 'positions' }),
    });

  it('deletes a layout', async () => {
    const subject = host();
    const created = await createLayout(subject);

    const deleted = await subject.adapter.rpcCall('Delete', {
      protocolId: subject.protocolId,
      sectionId: created.sectionId,
    });

    expect(deleted.changedSections).toEqual([created.sectionId]);
    expect(subject.store.has(created.sectionId)).toBe(false);
    expect(
      assembleProtocolSections(sectionsOf(subject)).codebook,
    ).not.toHaveProperty([
      'layouts',
      created.sectionId.slice('codebook:layout:'.length),
    ]);
  });

  it('refuses to delete a layout an editor holds, and names them', async () => {
    const subject = host();
    const created = await createLayout(subject);
    await subject.asCollaborator(COLLABORATOR).rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: created.sectionId,
    });

    const { refusal, isSuccess } = await attempt(subject.adapter, 'Delete', {
      protocolId: subject.protocolId,
      sectionId: created.sectionId,
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('SectionsLocked');
    expect(revealed(refusalData(refusal))).toMatchObject({
      blocked: [
        { sectionId: created.sectionId, holder: { displayName: 'Grace' } },
      ],
    });
    expect(subject.store.has(created.sectionId)).toBe(true);
  });

  it('refuses to delete a layout the protocol does not have', async () => {
    const subject = host();
    const missing = sectionId({
      kind: 'codebookLayout',
      layoutId: testVariableId('missing layout'),
    });

    const { refusal, isSuccess } = await attempt(subject.adapter, 'Delete', {
      protocolId: subject.protocolId,
      sectionId: missing,
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('SectionNotFound');
  });

  const FIXTURE_LAYOUT = sectionId({
    kind: 'codebookLayout',
    layoutId: fixtureLayoutId('layout'),
  });
  const NARRATIVE = sectionId({
    kind: 'stage',
    stageId: fixtureStageId('narrative-1'),
  });
  const COMPOSER = sectionId({
    kind: 'stage',
    stageId: fixtureStageId('network-composer-1'),
  });

  /** A skip logic rule on the Information stage asking about one layout. */
  const skipIfPlacedIn = (subject: InMemoryHost, layoutId: string) => {
    subject.store.applyAsCollaborator(INFORMATION, {
      ...subject.store.read(INFORMATION).document,
      skipLogic: {
        action: 'SKIP',
        filter: {
          join: 'OR',
          rules: [
            {
              id: testId('rule-placed'),
              type: 'node',
              options: {
                type: PERSON_TYPE,
                attribute: layoutId,
                operator: 'EXISTS',
              },
            },
            {
              id: testId('rule-named'),
              type: 'node',
              options: {
                type: PERSON_TYPE,
                attribute: NAME,
                operator: 'EXISTS',
              },
            },
          ],
        },
      },
    });
  };

  const skipRuleIds = (subject: InMemoryHost): unknown[] => {
    const { skipLogic } = subject.store.read(INFORMATION).document;
    const filter =
      typeof skipLogic === 'object' && skipLogic !== null
        ? Reflect.get(skipLogic, 'filter')
        : undefined;
    const rules: unknown =
      typeof filter === 'object' && filter !== null
        ? Reflect.get(filter, 'rules')
        : undefined;
    return Array.isArray(rules)
      ? rules.map((rule: unknown) =>
          typeof rule === 'object' && rule !== null
            ? Reflect.get(rule, 'id')
            : undefined,
        )
      : [];
  };

  it('refuses deleting a layout a stage names', async () => {
    const subject = host();

    const { refusal, isSuccess } = await attempt(subject.adapter, 'Delete', {
      protocolId: subject.protocolId,
      sectionId: FIXTURE_LAYOUT,
    });

    // A Sociogram, a Network Composer and a Narrative preset without a layout
    // are not stages the researcher would recognise, so none is dropped.
    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('ReferencesRemain');
    expect(revealed(refusalData(refusal))).toMatchObject({
      remaining: expect.arrayContaining([
        { sectionId: SOCIOGRAM, path: ['layout'] },
        { sectionId: COMPOSER, path: ['layout'] },
        { sectionId: NARRATIVE, path: ['presets', 0, 'layout'] },
      ]),
    });
    expect(subject.store.has(FIXTURE_LAYOUT)).toBe(true);
    expect(subject.store.read(NARRATIVE).document.presets).toHaveLength(1);
  });

  it('refuses deleting a layout only one preset of a Narrative names, and keeps both presets', async () => {
    const subject = host();
    const created = await createLayout(subject);
    const layoutId = created.sectionId.slice('codebook:layout:'.length);
    const narrative = subject.store.read(NARRATIVE).document;
    const presets: unknown[] = Array.isArray(narrative.presets)
      ? narrative.presets
      : [];
    const [first] = presets;
    // No Sociogram or Network Composer names the new layout, so the preset is
    // the one reference refusing it, and one the sweep could drop as an entry
    // of a list that keeps another.
    subject.store.applyAsCollaborator(NARRATIVE, {
      ...narrative,
      presets: [
        first,
        {
          ...(typeof first === 'object' && first !== null ? first : {}),
          id: testId('preset-new-layout'),
          layout: layoutId,
        },
      ],
    });

    const { refusal, isSuccess } = await attempt(subject.adapter, 'Delete', {
      protocolId: subject.protocolId,
      sectionId: created.sectionId,
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('ReferencesRemain');
    expect(revealed(refusalData(refusal))).toMatchObject({
      remaining: [{ sectionId: NARRATIVE, path: ['presets', 1, 'layout'] }],
    });
    expect(subject.store.has(created.sectionId)).toBe(true);
    expect(subject.store.read(NARRATIVE).document.presets).toHaveLength(2);
  });

  /**
   * A boolean on the person type that nothing in the fixture names yet. The
   * fixture's own `highlighted` is the only attribute of the Sociogram's
   * highlight task, which a deletion leaves and reports.
   */
  const withCloseVariable = (subject: InMemoryHost): string => {
    const close = testVariableId('close');
    const person = subject.store.read(PERSON).document;
    subject.store.applyAsCollaborator(PERSON, {
      ...person,
      variables: {
        ...(typeof person.variables === 'object' && person.variables !== null
          ? person.variables
          : {}),
        [close]: { name: 'close', type: 'boolean' },
      },
    });
    return close;
  };

  const deleteClose = (subject: InMemoryHost, close: string) =>
    attempt(subject.adapter, 'RefactorDeleteVariable', {
      protocolId: subject.protocolId,
      subject: { entity: 'node', type: PERSON_TYPE },
      variableId: close,
    });

  const onlyRuleOn = (attribute: string) => ({
    rules: [
      {
        id: testId('rule-only'),
        type: 'node',
        options: { type: PERSON_TYPE, attribute, operator: 'EXISTS' },
      },
    ],
  });

  /** The fixture's Narrative with a second preset filtered by one rule. */
  const withFilteredPreset = (subject: InMemoryHost, attribute: string) => {
    const narrative = subject.store.read(NARRATIVE).document;
    const presets: unknown[] = Array.isArray(narrative.presets)
      ? narrative.presets
      : [];
    const [first] = presets;
    subject.store.applyAsCollaborator(NARRATIVE, {
      ...narrative,
      presets: [
        first,
        {
          ...(typeof first === 'object' && first !== null ? first : {}),
          id: testId('preset-filtered'),
          filter: onlyRuleOn(attribute),
        },
      ],
    });
    return subject.store.read(NARRATIVE).document;
  };

  it('refuses deleting a variable the only rule of a Narrative preset’s filter names, and keeps both presets', async () => {
    const subject = host();
    const close = withCloseVariable(subject);
    const before = withFilteredPreset(subject, close);

    const { refusal, isSuccess } = await deleteClose(subject, close);

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('ReferencesRemain');
    expect(revealed(refusalData(refusal))).toMatchObject({
      remaining: [
        {
          sectionId: NARRATIVE,
          path: ['presets', 1, 'filter', 'rules', 0, 'options', 'attribute'],
        },
      ],
    });
    expect(subject.store.read(NARRATIVE).document).toEqual(before);
  });

  it('refuses deleting a layout the only rule of a Narrative preset’s filter names, and keeps both presets', async () => {
    const subject = host();
    const created = await createLayout(subject);
    const layoutId = created.sectionId.slice('codebook:layout:'.length);
    const before = withFilteredPreset(subject, layoutId);

    const { refusal, isSuccess } = await attempt(subject.adapter, 'Delete', {
      protocolId: subject.protocolId,
      sectionId: created.sectionId,
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('ReferencesRemain');
    expect(revealed(refusalData(refusal))).toMatchObject({
      remaining: [
        {
          sectionId: NARRATIVE,
          path: ['presets', 1, 'filter', 'rules', 0, 'options', 'attribute'],
        },
      ],
    });
    expect(subject.store.has(created.sectionId)).toBe(true);
    expect(subject.store.read(NARRATIVE).document).toEqual(before);
  });

  it('refuses deleting a variable the only rule of a side panel’s filter names, and keeps the panel', async () => {
    const subject = host();
    const close = withCloseVariable(subject);
    subject.store.applyAsCollaborator(NAME_GENERATOR, {
      ...subject.store.read(NAME_GENERATOR).document,
      panels: [
        {
          id: testId('panel-close'),
          title: { 'en-US': 'Close people' },
          dataSource: 'existing',
          filter: onlyRuleOn(close),
        },
      ],
    });
    const before = subject.store.read(NAME_GENERATOR).document;

    const { refusal, isSuccess } = await deleteClose(subject, close);

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('ReferencesRemain');
    expect(revealed(refusalData(refusal))).toMatchObject({
      remaining: [
        {
          sectionId: NAME_GENERATOR,
          path: ['panels', 0, 'filter', 'rules', 0, 'options', 'attribute'],
        },
      ],
    });
    expect(subject.store.read(NAME_GENERATOR).document).toEqual(before);
  });

  it('refuses deleting the only attribute of a Sociogram highlight task, and keeps the task', async () => {
    const subject = host();
    const highlighted = fixtureVariableId(
      { entity: 'node', typeName: 'person' },
      'highlighted',
    );
    const before = subject.store.read(SOCIOGRAM).document;

    const { refusal, isSuccess } = await deleteClose(subject, highlighted);

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('ReferencesRemain');
    expect(revealed(refusalData(refusal))).toMatchObject({
      remaining: [
        {
          sectionId: SOCIOGRAM,
          path: ['prompts', 1, 'highlight', 0, 'variable'],
        },
      ],
    });
    expect(subject.store.read(SOCIOGRAM).document).toEqual(before);
  });

  it('deleting the only attribute of a Narrative highlight removes the highlight', async () => {
    const subject = host();
    const highlighted = withCloseVariable(subject);
    const narrative = subject.store.read(NARRATIVE).document;
    const presets: unknown[] = Array.isArray(narrative.presets)
      ? narrative.presets
      : [];
    const [first] = presets;
    const preset: Record<string, unknown> =
      typeof first === 'object' && first !== null ? { ...first } : {};
    const kept: unknown[] = Array.isArray(preset.highlight)
      ? preset.highlight
      : [];
    subject.store.applyAsCollaborator(NARRATIVE, {
      ...narrative,
      presets: [
        {
          ...preset,
          highlight: [
            {
              id: testId('highlight-highlighted'),
              label: { 'en-US': 'Highlighted' },
              attributes: [
                {
                  id: testId('highlight-highlighted-person'),
                  type: PERSON_TYPE,
                  variable: highlighted,
                },
              ],
            },
            ...kept,
          ],
        },
      ],
    });

    const applied = await subject.adapter.rpcCall('RefactorDeleteVariable', {
      protocolId: subject.protocolId,
      subject: { entity: 'node', type: PERSON_TYPE },
      variableId: highlighted,
    });

    expect(applied.changedSections).toEqual(
      expect.arrayContaining([PERSON, NARRATIVE]),
    );
    expect(applied.changedSections).not.toContain(SOCIOGRAM);
    const after = subject.store.read(NARRATIVE).document.presets;
    expect(Array.isArray(after) ? after[0] : undefined).toMatchObject({
      highlight: kept,
    });
  });

  it('deleting a layout a filter rule names removes the rule', async () => {
    const subject = host();
    const created = await createLayout(subject);
    const layoutId = created.sectionId.slice('codebook:layout:'.length);
    skipIfPlacedIn(subject, layoutId);

    await subject.adapter.rpcCall('Delete', {
      protocolId: subject.protocolId,
      sectionId: created.sectionId,
    });

    expect(subject.store.has(created.sectionId)).toBe(false);
    expect(skipRuleIds(subject)).toEqual([testId('rule-named')]);
  });

  it('refuses a layout named by a stage and by a filter rule, and keeps the rule', async () => {
    const subject = host();
    skipIfPlacedIn(subject, fixtureLayoutId('layout'));

    const { refusal, isSuccess } = await attempt(subject.adapter, 'Delete', {
      protocolId: subject.protocolId,
      sectionId: FIXTURE_LAYOUT,
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('ReferencesRemain');
    expect(skipRuleIds(subject)).toEqual([
      testId('rule-placed'),
      testId('rule-named'),
    ]);
  });

  it('refuses to create a layout whose document is not shaped like one', async () => {
    const subject = host();

    const { refusal, isSuccess } = await attempt(subject.adapter, 'Create', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      kind: 'codebookLayout',
      document: Redacted.make({ name: 'positions', type: 'layout' }),
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('InvalidShape');
    expect(
      assembleProtocolSections(sectionsOf(subject)).codebook,
    ).toHaveProperty('layouts', {
      [fixtureLayoutId('layout')]: { name: 'layout' },
    });
  });

  it('refuses a refactor that would rewrite a section this session is editing', async () => {
    const subject = host();
    // One tab, two editors: the stage editor and the codebook dialog issuing
    // the deletion are the same session, so the session is not what tells them
    // apart.
    await subject.adapter.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: ALTER_FORM,
    });
    const before = fieldVariables(subject.store.read(ALTER_FORM).document);

    const { refusal, isSuccess } = await attempt(
      subject.adapter,
      'RefactorDeleteVariable',
      {
        protocolId: subject.protocolId,
        subject: { entity: 'node', type: PERSON_TYPE },
        variableId: RELATIONSHIP_TO_EGO,
      },
    );

    // The stage's draft lives in its form, not in the cache, so a sweep under
    // it is undone by that editor's next whole-section submit — which would
    // leave the protocol naming a variable that no longer exists.
    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('SectionsLocked');
    expect(revealed(refusalData(refusal))).toMatchObject({
      blocked: [{ sectionId: ALTER_FORM, holder: { displayName: 'Ada' } }],
    });
    expect(fieldVariables(subject.store.read(ALTER_FORM).document)).toEqual(
      before,
    );
    expect(personVariables(subject)).toContain(RELATIONSHIP_TO_EGO);
  });

  it('makes the change under the lock the caller holds on the codebook section', async () => {
    const subject = host();
    await subject.adapter.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: PERSON,
    });

    const applied = await subject.adapter.rpcCall('RefactorDeleteVariable', {
      protocolId: subject.protocolId,
      subject: { entity: 'node', type: PERSON_TYPE },
      variableId: RELATIONSHIP_TO_EGO,
    });

    // The dialog holding the section it is deleting from is the one lock a
    // refactor writes through rather than refusing.
    expect(applied.changedSections).toContain(PERSON);
    expect(personVariables(subject)).not.toContain(RELATIONSHIP_TO_EGO);
  });

  it('keeps a lock when the stream that reported it ends', async () => {
    const subject = host();
    const held = await subject.adapter.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: INFORMATION,
    });
    await watchUntil(
      subject.adapter,
      { protocolId: subject.protocolId },
      () => true,
    );

    const written = await subject.adapter.rpcCall('Submit', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: 'Saved after the stream ended',
      }),
      revision: held.revision,
    });
    expect(written.revision.sequence).toBeGreaterThan(held.revision.sequence);
    expect(subject.store.read(INFORMATION).document.label).toEqual(
      'Saved after the stream ended',
    );
  });

  it('refuses a source name the asset manifest could not carry', async () => {
    const subject = host();
    const { isSuccess } = await attempt(subject.adapter, 'ResourcesStage', {
      protocolId: subject.protocolId,
      editId: EDIT,
      requestId: 'request-1',
      request: {
        kind: 'content',
        contentKind: 'image',
        name: Redacted.make('Portrait'),
        source: Redacted.make('../portrait.png'),
        contentType: 'image/png',
        bytes: Redacted.make(new Uint8Array([1, 2, 3])),
      },
    });

    expect(isSuccess).toBe(false);
    const staged = await subject.adapter.rpcCall('ResourcesList', {
      protocolId: subject.protocolId,
      editId: EDIT,
      status: 'staged',
    });
    expect(staged.status === 'ok' && staged.data.resources).toEqual([]);
  });

  it('refuses to stage a file with nothing in it', async () => {
    const subject = host();
    const staged = await subject.adapter.rpcCall('ResourcesStage', {
      protocolId: subject.protocolId,
      editId: EDIT,
      requestId: 'request-1',
      request: {
        kind: 'content',
        contentKind: 'image',
        name: Redacted.make('Empty'),
        source: Redacted.make('empty.png'),
        contentType: 'image/png',
        bytes: Redacted.make(new Uint8Array()),
      },
    });

    // Staged, it would promote into a manifest entry naming an image with no
    // pixels, which the interview would try to show.
    expect(staged).toMatchObject({
      status: 'failed',
      failure: { reason: 'invalid-content' },
    });
    const listed = await subject.adapter.rpcCall('ResourcesList', {
      protocolId: subject.protocolId,
      editId: EDIT,
      status: 'staged',
    });
    expect(listed.status === 'ok' && listed.data.resources).toEqual([]);
  });

  it('drops an import the edit cancelled while its bytes were being read', async () => {
    const subject = host();

    // The import is still being read when the edit is cancelled — the
    // researcher closing the dialog they picked the file in. The discard
    // answers `ok`, so a file inserted behind it is one no edit can ever
    // discard again and no submit can ever promote.
    const importing = subject.adapter.rpcCall('ResourcesStage', {
      protocolId: subject.protocolId,
      editId: EDIT,
      requestId: 'request-1',
      request: {
        kind: 'content',
        contentKind: 'image',
        name: Redacted.make('Portrait'),
        source: Redacted.make('portrait.png'),
        contentType: 'image/png',
        bytes: Redacted.make(PORTRAIT_BYTES()),
      },
    });
    const cancelled = await subject.adapter.rpcCall('ResourcesDiscard', {
      protocolId: subject.protocolId,
      editId: EDIT,
    });

    expect(cancelled.status).toBe('ok');
    expect(await importing).toMatchObject({ status: 'failed' });
    const listed = await subject.adapter.rpcCall('ResourcesList', {
      protocolId: subject.protocolId,
      editId: EDIT,
      status: 'staged',
    });
    expect(listed.status === 'ok' && listed.data.resources).toEqual([]);
  });

  it('reads the network a staged roster holds', async () => {
    const subject = host();
    const roster = await stageRoster(
      subject,
      'roster.csv',
      'text/csv',
      'name,age\nAda,36\nGrace,45\n',
    );

    const inspected = await subject.adapter.rpcCall('ResourcesInspect', {
      protocolId: subject.protocolId,
      editId: EDIT,
      resourceId: roster,
    });

    // The names and counts are in the bytes and nowhere else: a picker showing
    // a roster's summary, and a field offering its columns, have only what
    // this answers.
    expect(revealed(inspected)).toMatchObject({
      status: 'ok',
      data: {
        counts: { nodes: 2, edges: 0 },
        variableNames: ['age', 'name'],
      },
    });
  });

  it('refuses a staged roster the interview could not read', async () => {
    const subject = host();
    const roster = await stageRoster(
      subject,
      'roster.csv',
      'text/csv',
      'name,age\nAda,36,unexpected\n',
    );

    const inspected = await subject.adapter.rpcCall('ResourcesInspect', {
      protocolId: subject.protocolId,
      editId: EDIT,
      resourceId: roster,
    });

    // Answered `ok`, this is a broken file the editor commits into the
    // protocol, and an interview that fails on the roster weeks later.
    expect(inspected).toMatchObject({
      status: 'failed',
      failure: { reason: 'invalid-content', resourceId: roster },
    });
  });

  it('never hands a host a promotion that names no resource', () => {
    const payload = (resourceIds: readonly string[]) => ({
      protocolId: 'protocol-1',
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: {},
      revision: { sequence: 1n, contentHash: 'hash' },
      promote: { editId: EDIT, resourceIds },
    });
    const submit = ProtocolBuilderGroup.requests.get('Submit');
    const create = ProtocolBuilderGroup.requests.get('Create');
    if (submit === undefined || create === undefined) {
      throw new Error('the contract has no Submit or Create');
    }
    const decodeSubmit = Schema.decodeUnknownExit(submit.payloadSchema);
    const decodeCreate = Schema.decodeUnknownExit(create.payloadSchema);

    expect(Exit.isSuccess(decodeSubmit(payload(['resource-1'])))).toBe(true);
    expect(Exit.isFailure(decodeSubmit(payload([])))).toBe(true);
    const created = (resourceIds: readonly string[]) => ({
      protocolId: 'protocol-1',
      requestId: nextRequestId(),
      kind: 'stage',
      document: {},
      promote: { editId: EDIT, resourceIds },
    });
    expect(Exit.isSuccess(decodeCreate(created(['resource-1'])))).toBe(true);
    expect(Exit.isFailure(decodeCreate(created([])))).toBe(true);
  });

  it('keeps a staged secret to the session that staged it', async () => {
    const subject = host();
    const staged = await subject.adapter.rpcCall('ResourcesStage', {
      protocolId: subject.protocolId,
      editId: EDIT,
      requestId: 'request-1',
      request: {
        kind: 'secret',
        name: Redacted.make('Mapbox token'),
        value: Redacted.make('pk.secret'),
      },
    });
    if (staged.status !== 'ok') throw new Error('staging a secret failed');

    // A collaborator is not shown the resource id at all: staging belongs to
    // the edit that made it, in the session that made it.
    const collaborator = subject.asCollaborator(COLLABORATOR);
    const listed = await collaborator.rpcCall('ResourcesList', {
      protocolId: subject.protocolId,
      editId: EDIT,
      status: 'staged',
    });
    if (listed.status !== 'ok') throw new Error('listing failed');
    expect(listed.data.resources).toEqual([]);

    // The session that staged it still has it: this is scoping, not hiding.
    const mine = await subject.adapter.rpcCall('ResourcesList', {
      protocolId: subject.protocolId,
      editId: EDIT,
      status: 'staged',
    });
    if (mine.status !== 'ok') throw new Error('listing failed');
    expect(mine.data.resources.map((resource) => resource.id)).toEqual([
      staged.data.descriptor.id,
    ]);

    const held = await collaborator.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: INFORMATION,
    });
    const forged = await attempt(collaborator, 'Submit', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: held.document,
      revision: held.revision,
      promote: { editId: EDIT, resourceIds: [staged.data.descriptor.id] },
    });

    expect(forged.refusal?._tag).toBe('PromotionFailed');
    expect(
      subject.store.read(sectionId({ kind: 'assets' })).document[
        staged.data.descriptor.id
      ],
    ).toBeUndefined();
  });

  it('answers a retried submit with the revision it already wrote', async () => {
    const subject = host();
    const staged = await subject.adapter.rpcCall('ResourcesStage', {
      protocolId: subject.protocolId,
      editId: EDIT,
      requestId: 'request-1',
      request: {
        kind: 'content',
        contentKind: 'image',
        name: Redacted.make('Portrait'),
        source: Redacted.make('portrait.png'),
        contentType: 'image/png',
        bytes: Redacted.make(new Uint8Array([1, 2, 3])),
      },
    });
    if (staged.status !== 'ok') throw new Error('staging failed');
    const promotion: ResourcePromotion = {
      editId: EDIT,
      resourceIds: [staged.data.descriptor.id],
    };

    const first = await submitHeld(
      subject,
      INFORMATION,
      promotion,
      'write-again',
    );
    const committed = subject.store.read(INFORMATION);
    const again = await submitHeld(
      subject,
      INFORMATION,
      promotion,
      'write-again',
    );

    // The answer to the first can be lost. What the retry is told is what that
    // attempt wrote — the same revision, not a second one nothing changed in.
    expect(revealed(again)).toEqual(revealed(first));
    expect(subject.store.read(INFORMATION)).toEqual(committed);

    await subject.adapter.rpcCall('ReleaseLock', {
      protocolId: subject.protocolId,
      sectionId: INFORMATION,
    });
    const afterRelease = await subject.adapter.rpcCall('Submit', {
      protocolId: subject.protocolId,
      requestId: 'write-again',
      sectionId: INFORMATION,
      document: Redacted.make(committed.document),
      revision: committed.revision,
      promote: promotion,
    });

    // By the time a retry goes out the editor may have closed and given the
    // lock back. Refusing then would tell the researcher to discard a draft
    // that was saved.
    expect(revealed(afterRelease)).toEqual(revealed(first));
  });

  it('says which section a refactor cannot find', async () => {
    const subject = host();
    const { refusal, isSuccess } = await attempt(
      subject.adapter,
      'RefactorDeleteEntityType',
      {
        protocolId: subject.protocolId,
        entity: 'node',
        typeId: GHOST,
      },
    );

    // A stale client deleting a type another editor has already removed gets
    // the refusal the contract declares, not an internal failure that reaches
    // a caller over a transport as nothing it can act on.
    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('SectionNotFound');
    expect(revealed(refusalData(refusal))).toMatchObject({
      sectionId: sectionId({ kind: 'codebookNode', typeId: GHOST }),
    });
  });

  it('resumes from the cursor the client resumes at', async () => {
    const subject = host();
    const cursors = await watchCursors(subject, 3);

    const resumed = await watchUntil(
      subject.adapter,
      { protocolId: subject.protocolId, since: cursors[1] },
      (seen) => cursorsOf(seen).length === 1,
    );

    expect(cursorsOf(resumed)).toEqual([cursors[2]]);
  });

  it('keeps a holder editing when its watch stream starts again', async () => {
    const subject = host();
    await subject.adapter.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: PERSON,
    });
    await watchUntil(
      subject.adapter,
      { protocolId: subject.protocolId },
      () => true,
    );

    let holder: ReturnType<typeof subject.store.holderOf>;
    await watchUntil(
      subject.adapter,
      { protocolId: subject.protocolId },
      () => {
        holder = subject.store.holderOf(PERSON);
        return true;
      },
    );

    // The lock survives the drop, so the editor behind it is still editing.
    // Rejoining as a viewer would tell every read-only editor of that section
    // that nobody is in it.
    expect(revealed(holder)).toMatchObject({
      displayName: 'Ada',
      mode: 'editing',
      sectionId: PERSON,
    });
  });

  it('keeps the section it was seeded with when the seed is changed after', () => {
    const seed = sectionsFromProtocol(FIXTURE);
    const subject = createInMemoryHost({ sections: seed });
    const document = seed[INFORMATION];
    if (document === undefined) throw new Error('no information section');

    document.label = 'Changed behind the store';

    // Holding the caller's object would let it change the protocol with no
    // lock check, no revision, no event, and a content hash that no longer
    // describes what is stored.
    expect(subject.store.read(INFORMATION).document.label).not.toBe(
      'Changed behind the store',
    );
  });
});

/** The protocol as its sections currently stand, ready to be assembled. */
function sectionsOf(subject: InMemoryHost): Record<string, SectionDoc> {
  const sections: Record<string, SectionDoc> = {};
  for (const id of subject.store.sectionIds()) {
    sections[id] = subject.store.read(id).document;
  }
  return sections;
}

function withoutEgo(): InMemoryHost {
  const { [EGO]: _ego, ...sections } = sectionsFromProtocol(FIXTURE);
  return createInMemoryHost({ sections });
}

function personVariables(subject: InMemoryHost): string[] {
  const variables = subject.store.read(PERSON).document.variables;
  if (typeof variables !== 'object' || variables === null) {
    throw new Error('the person type has no variables');
  }
  return Object.keys(variables);
}

function fieldVariables(document: Record<string, unknown>): string[] {
  const form = document.form;
  const fields =
    typeof form === 'object' && form !== null && 'fields' in form
      ? (form as { fields: unknown }).fields
      : undefined;
  if (!Array.isArray(fields)) throw new Error('the stage has no form fields');
  return fields.map((field) =>
    typeof field === 'object' && field !== null && 'variable' in field
      ? String((field as { variable: unknown }).variable)
      : '',
  );
}

function refusalData(refusal: object | undefined): unknown {
  if (refusal === undefined) return undefined;
  return Object.fromEntries(
    Object.entries(refusal).filter(([key]) => key !== '_tag'),
  );
}

describe('codebook sections written with a stage', () => {
  const INVENTED = sectionId({ kind: 'codebookNode', typeId: INVENTED_TYPE });
  const invented = nodeTypeFixture({
    name: 'Invented',
    color: 'node-color-seq-2',
    icon: 'add-a-person',
    shape: { default: 'circle' },
    variables: {},
  });

  const submitWith = async (
    subject: InMemoryHost,
    codebook: NonNullable<
      Parameters<InMemoryHost['adapter']['rpcCall']>[1] extends infer P
        ? P extends { codebook?: infer C }
          ? C
          : never
        : never
    >,
    label = 'Saved with its codebook',
  ) => {
    const held = await subject.adapter.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: INFORMATION,
    });
    return attempt(subject.adapter, 'Submit', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label,
      }),
      revision: held.revision,
      codebook,
    });
  };

  it('writes a changed section and a new type in the stage’s revision', async () => {
    const subject = host();
    const person = Redacted.value(
      (
        await subject.adapter.rpcCall('GetSection', {
          protocolId: subject.protocolId,
          sectionId: PERSON,
        })
      ).document,
    );
    // The requester's own lock on a codebook section is no obstacle.
    await subject.adapter.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: PERSON,
    });

    const { data: result, isSuccess } = await submitWith(subject, [
      {
        sectionId: PERSON,
        document: Redacted.make({ ...person, color: 'node-color-seq-6' }),
      },
      { sectionId: INVENTED, document: Redacted.make(invented) },
    ]);

    expect(isSuccess).toBe(true);
    const sequence = result?.revision.sequence;
    for (const id of [INFORMATION, PERSON, INVENTED]) {
      expect(subject.store.read(id).revision.sequence).toBe(sequence);
    }
    expect(subject.store.read(PERSON).document.color).toBe('node-color-seq-6');
    expect(subject.store.read(INVENTED).document.name).toBe('Invented');
  });

  it('is refused while another editor holds a codebook section', async () => {
    const subject = host();
    await subject.asCollaborator(COLLABORATOR).rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: PERSON,
    });
    const person = subject.store.read(PERSON).document;

    const { refusal, isSuccess } = await submitWith(subject, [
      {
        sectionId: PERSON,
        document: Redacted.make({ ...person, color: 'node-color-seq-6' }),
      },
    ]);

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('SectionsLocked');
    expect(subject.store.read(PERSON).document.color).toBe(person.color);
  });

  it('is refused for an existing section the writer does not hold, and writes nothing', async () => {
    const subject = host();
    const person = subject.store.read(PERSON).document;
    const information = subject.store.read(INFORMATION).document;

    const { refusal, isSuccess } = await submitWith(subject, [
      { sectionId: INVENTED, document: Redacted.make(invented) },
      {
        sectionId: PERSON,
        document: Redacted.make({ ...person, color: 'node-color-seq-6' }),
      },
    ]);

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('InvalidShape');
    expect(revealed(refusalData(refusal))).toMatchObject({
      sectionId: PERSON,
      issues: [{ path: ['codebook'] }],
    });
    expect(subject.store.read(PERSON).document).toEqual(person);
    expect(subject.store.has(INVENTED)).toBe(false);
    expect(subject.store.read(INFORMATION).document).toEqual(information);
  });

  it('is refused for a section someone else created after the writer found it missing', async () => {
    const subject = host();
    const grace = subject.asCollaborator(COLLABORATOR);
    const graceHeld = await grace.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: ALTER_FORM,
    });
    await grace.rpcCall('Submit', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      sectionId: ALTER_FORM,
      document: graceHeld.document,
      revision: graceHeld.revision,
      codebook: [
        {
          sectionId: INVENTED,
          document: Redacted.make({ ...invented, name: 'Grace’s type' }),
        },
      ],
    });
    expect(subject.store.has(INVENTED)).toBe(true);

    const { refusal, isSuccess } = await submitWith(subject, [
      { sectionId: INVENTED, document: Redacted.make(invented) },
    ]);

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('InvalidShape');
    expect(revealed(refusalData(refusal))).toMatchObject({
      sectionId: INVENTED,
    });
    expect(subject.store.read(INVENTED).document.name).toBe('Grace’s type');
  });

  it('is refused on a create for an existing section the writer does not hold', async () => {
    const subject = host();
    const person = subject.store.read(PERSON).document;
    const sections = subject.store.sectionIds().length;

    const { refusal, isSuccess } = await attempt(subject.adapter, 'Create', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make({
        type: 'Information',
        label: 'Created with a type',
        content: { 'en-US': 'Created with a type' },
      }),
      position: 1,
      codebook: [
        {
          sectionId: PERSON,
          document: Redacted.make({ ...person, color: 'node-color-seq-6' }),
        },
      ],
    });

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('InvalidShape');
    expect(revealed(refusalData(refusal))).toMatchObject({ sectionId: PERSON });
    expect(subject.store.read(PERSON).document).toEqual(person);
    expect(subject.store.sectionIds().length).toBe(sections);
  });

  it('writes nothing when a codebook section is malformed', async () => {
    const subject = host();
    const before = subject.store.read(INFORMATION).document;

    const { refusal, isSuccess } = await submitWith(subject, [
      { sectionId: INVENTED, document: Redacted.make({ name: 7 }) },
    ]);

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('InvalidShape');
    expect(revealed(refusalData(refusal))).toMatchObject({
      sectionId: INVENTED,
    });
    expect(subject.store.has(INVENTED)).toBe(false);
    expect(subject.store.read(INFORMATION).document).toEqual(before);
  });

  const SEATING = sectionId({
    kind: 'codebookLayout',
    layoutId: testVariableId('seating layout'),
  });

  it('writes a new layout in the stage’s revision', async () => {
    const subject = host();

    const { data: result, isSuccess } = await submitWith(subject, [
      { sectionId: SEATING, document: Redacted.make({ name: 'seating' }) },
    ]);

    expect(isSuccess).toBe(true);
    expect(subject.store.read(SEATING).revision.sequence).toBe(
      result?.revision.sequence,
    );
    expect(subject.store.read(SEATING).document).toEqual({ name: 'seating' });
  });

  it.each([
    [
      'whose id is not a UUID',
      sectionId({ kind: 'codebookLayout', layoutId: 'seating' }),
      { name: 'seating' },
    ],
    ['whose document is not a layout', SEATING, { name: 7 }],
  ])('writes nothing for a layout %s', async (_, id, document) => {
    const subject = host();
    const before = subject.store.read(INFORMATION).document;

    const { refusal, isSuccess } = await submitWith(subject, [
      { sectionId: id, document: Redacted.make(document) },
    ]);

    expect(isSuccess).toBe(false);
    expect(refusal?._tag).toBe('InvalidShape');
    expect(revealed(refusalData(refusal))).toMatchObject({ sectionId: id });
    expect(subject.store.has(id)).toBe(false);
    expect(subject.store.read(INFORMATION).document).toEqual(before);
  });

  it('is refused for a section that is not a stage', async () => {
    const subject = host();
    const held = await subject.adapter.rpcCall('AcquireLock', {
      protocolId: subject.protocolId,
      sectionId: PERSON,
    });

    const { refusal } = await attempt(subject.adapter, 'Submit', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      sectionId: PERSON,
      document: held.document,
      revision: held.revision,
      codebook: [{ sectionId: INVENTED, document: Redacted.make(invented) }],
    });

    expect(refusal?._tag).toBe('InvalidShape');
    expect(subject.store.has(INVENTED)).toBe(false);
  });

  it('creates a stage with its codebook in one revision', async () => {
    const subject = host();

    const created = await subject.adapter.rpcCall('Create', {
      protocolId: subject.protocolId,
      requestId: nextRequestId(),
      kind: 'stage',
      document: Redacted.make({
        type: 'Information',
        label: 'Created with a type',
        content: { 'en-US': 'Created with a type' },
      }),
      position: 1,
      codebook: [{ sectionId: INVENTED, document: Redacted.make(invented) }],
    });

    expect(subject.store.read(INVENTED).revision.sequence).toBe(
      created.revision.sequence,
    );
  });
});
