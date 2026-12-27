import { Redacted } from 'effect';
import { describe, expect, it } from 'vitest';

import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';

import { fixtureStageId, fixtureTypeId } from '../../protocolFixture.ts';
import {
  createInMemoryHost,
  type InMemoryHost,
} from '../createInMemoryHost.ts';
import { sectionsFromProtocol } from '../sectionsFromProtocol.ts';
import { keyedProcedures } from './contractProcedures.ts';

const FIXTURE: Record<string, unknown> = allInterfaces;

const INFORMATION = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('information-1'),
});

/** A type and a variable that nothing in the protocol refers to. */
const UNUSED_TYPE = testId('unused-type');
const UNUSED_VARIABLE = testId('unused-variable');

const EDIT = 'edit-1';
/** The id the retried call repeats: one intent, asked twice. */
const REQUEST = 'write-1';

/**
 * A call that carries an idempotency key, and what it takes to make it.
 *
 * `run` is given the key rather than minting one, because the whole question
 * is what a host does when the same one arrives again: the first answer was
 * lost on its way back, not never sent.
 */
type KeyedWrite = Readonly<{
  procedure: string;
  name: string;
  prepare?: (host: InMemoryHost) => Promise<void>;
  /**
   * `staged` is a file this edit imported before either attempt: staging it
   * inside the call would import it again for the retry, which is a second
   * intent rather than the same one.
   */
  run: (
    host: InMemoryHost,
    requestId: string,
    staged: string,
  ) => Promise<unknown>;
}>;

const PORTRAIT = () =>
  ({
    kind: 'content',
    contentKind: 'image',
    name: Redacted.make('Portrait'),
    source: Redacted.make('portrait.png'),
    contentType: 'image/png',
    bytes: Redacted.make(new Uint8Array([1, 2, 3])),
  }) as const;

function fixtureHost(): InMemoryHost {
  let minted = 0;
  return createInMemoryHost({
    sections: {
      ...sectionsFromProtocol(FIXTURE),
      [sectionId({ kind: 'codebookNode', typeId: UNUSED_TYPE })]: {
        name: 'unused',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {
          [UNUSED_VARIABLE]: { name: 'unused_variable', type: 'boolean' },
        },
      },
    },
    nextId: () => testId(`minted-${++minted}`),
  });
}

async function stagePortrait(host: InMemoryHost): Promise<string> {
  const staged = await host.adapter.rpcCall('ResourcesStage', {
    protocolId: host.protocolId,
    editId: EDIT,
    requestId: 'staging-1',
    request: PORTRAIT(),
  });
  if (staged.status !== 'ok') throw new Error(staged.failure.message);
  return staged.data.descriptor.id;
}

async function takeLock(host: InMemoryHost): Promise<void> {
  await host.adapter.rpcCall('AcquireLock', {
    protocolId: host.protocolId,
    sectionId: INFORMATION,
  });
}

function stageTemplate(host: InMemoryHost): Record<string, unknown> {
  const { id: _id, ...template } = host.store.read(INFORMATION).document;
  return template;
}

const WRITES: readonly KeyedWrite[] = [
  {
    procedure: 'Submit',
    name: 'submitting a stage',
    prepare: takeLock,
    run: (host, requestId) =>
      host.adapter.rpcCall('Submit', {
        protocolId: host.protocolId,
        requestId,
        sectionId: INFORMATION,
        document: Redacted.make({
          ...host.store.read(INFORMATION).document,
          label: 'Renamed by the retry enumeration',
        }),
        revision: host.store.read(INFORMATION).revision,
      }),
  },
  {
    procedure: 'Submit',
    name: 'submitting a stage that promotes a resource',
    prepare: takeLock,
    run: (host, requestId, staged) =>
      host.adapter.rpcCall('Submit', {
        protocolId: host.protocolId,
        requestId,
        sectionId: INFORMATION,
        document: Redacted.make(host.store.read(INFORMATION).document),
        revision: host.store.read(INFORMATION).revision,
        promote: { editId: EDIT, resourceIds: [staged] },
      }),
  },
  {
    procedure: 'Create',
    // The retry a promotion never covered: a create with nothing staged
    // carried no key at all, so a second attempt minted a second stage.
    name: 'creating a stage',
    run: (host, requestId) =>
      host.adapter.rpcCall('Create', {
        protocolId: host.protocolId,
        requestId,
        kind: 'stage',
        document: Redacted.make(stageTemplate(host)),
      }),
  },
  {
    procedure: 'Create',
    name: 'creating a stage that promotes a resource',
    run: (host, requestId, staged) =>
      host.adapter.rpcCall('Create', {
        protocolId: host.protocolId,
        requestId,
        kind: 'stage',
        document: Redacted.make({
          ...stageTemplate(host),
          content: { 'en-US': `![](asset:${staged})` },
        }),
        promote: { editId: EDIT, resourceIds: [staged] },
      }),
  },
  {
    procedure: 'Delete',
    name: 'deleting a stage',
    run: (host, requestId) =>
      host.adapter.rpcCall('Delete', {
        protocolId: host.protocolId,
        requestId,
        sectionId: INFORMATION,
      }),
  },
  {
    procedure: 'RefactorDeleteVariable',
    name: 'deleting a variable',
    run: (host, requestId) =>
      host.adapter.rpcCall('RefactorDeleteVariable', {
        protocolId: host.protocolId,
        requestId,
        subject: { entity: 'node', type: UNUSED_TYPE },
        variableId: UNUSED_VARIABLE,
      }),
  },
  {
    procedure: 'RefactorDeleteEntityType',
    name: 'deleting a type',
    run: (host, requestId) =>
      host.adapter.rpcCall('RefactorDeleteEntityType', {
        protocolId: host.protocolId,
        requestId,
        entity: 'node',
        typeId: UNUSED_TYPE,
      }),
  },
  {
    procedure: 'RefactorSetEdgeTypeDirection',
    name: 'giving an edge type a direction',
    run: (host, requestId) =>
      host.adapter.rpcCall('RefactorSetEdgeTypeDirection', {
        protocolId: host.protocolId,
        requestId,
        edgeTypeId: fixtureTypeId('edge', 'lives_with'),
        directed: true,
      }),
  },
  {
    procedure: 'ResourcesStage',
    name: 'staging a file',
    run: (host, requestId) =>
      host.adapter.rpcCall('ResourcesStage', {
        protocolId: host.protocolId,
        editId: EDIT,
        requestId,
        request: PORTRAIT(),
      }),
  },
];

/** Everything a retry must leave alone: the protocol, and what is staged. */
type State = Readonly<{ sections: string[]; staged: string[] }>;

async function state(host: InMemoryHost): Promise<State> {
  const listed = await host.adapter.rpcCall('ResourcesList', {
    protocolId: host.protocolId,
    editId: EDIT,
    status: 'staged',
  });
  if (listed.status !== 'ok') throw new Error(listed.failure.message);
  return {
    sections: host.store.sectionIds().map((id) => {
      const { revision } = host.store.read(id);
      return `${id}=${revision.sequence}:${revision.contentHash}`;
    }),
    staged: listed.data.resources.map((resource) => resource.id),
  };
}

describe('a write is made once for its request id', () => {
  it('enumerates every procedure the contract gives a key to', () => {
    // Read off the contract, so a procedure that gains a key without a row
    // here fails rather than going unchecked.
    expect(
      [...new Set(WRITES.map((write) => write.procedure))].toSorted(),
    ).toEqual(keyedProcedures().toSorted());
  });

  for (const write of WRITES) {
    it(`${write.name} answers the same and writes once`, async () => {
      const host = fixtureHost();
      await write.prepare?.(host);
      const staged = await stagePortrait(host);

      const first = await write.run(host, REQUEST, staged);
      const after = await state(host);
      const again = await write.run(host, REQUEST, staged);

      // The answer to the first attempt can be lost on its way back. The
      // retry is told what that attempt did — a create that minted a second
      // id would leave the protocol holding the stage twice, with the
      // researcher told about only one of them.
      expect(again).toEqual(first);
      expect(await state(host)).toEqual(after);
    });
  }

  it('imports one file when the retry overlaps the attempt it repeats', async () => {
    const host = fixtureHost();

    // A client whose socket dropped mid-import retries under the id it used,
    // and the host is still reading the first attempt's bytes: the second
    // attempt sees no record of the first because there is nothing to record
    // until the digest is in. Two staged copies is the researcher's one
    // imported file listed twice, with the id their submit promotes being the
    // one attempt they never heard about.
    const [first, again] = await Promise.all([
      host.adapter.rpcCall('ResourcesStage', {
        protocolId: host.protocolId,
        editId: EDIT,
        requestId: REQUEST,
        request: PORTRAIT(),
      }),
      host.adapter.rpcCall('ResourcesStage', {
        protocolId: host.protocolId,
        editId: EDIT,
        requestId: REQUEST,
        request: PORTRAIT(),
      }),
    ]);

    expect(again).toEqual(first);
    const listed = await host.adapter.rpcCall('ResourcesList', {
      protocolId: host.protocolId,
      editId: EDIT,
      status: 'staged',
    });
    expect(listed.status === 'ok' && listed.data.resources).toHaveLength(1);
  });
});
