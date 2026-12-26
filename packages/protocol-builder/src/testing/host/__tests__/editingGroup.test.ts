import { Effect, Redacted } from 'effect';
import type * as RpcGroup from 'effect/rpc/RpcGroup';
import { describe, expect, it } from 'vitest';

import { withoutSuppliedWording } from '@codaco/interview/supplied-wording';
import { ProtocolEditingGroup } from '@codaco/protocol-builder-core/contract/editingGroup';
import type { ApplyInputSchema } from '@codaco/protocol-builder-core/contract/editingSchemas';
import {
  ASSETS_SECTION,
  protocolSections,
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { CurrentProtocolSchema } from '@codaco/protocol-validation';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';

import { makeInProcessClient } from '../../../host/inProcess.ts';
import { fixtureStageId } from '../../protocolFixture.ts';
import {
  createInMemoryHost,
  hostSessionFor,
  type InMemoryHost,
} from '../createInMemoryHost.ts';
import type { HostPrincipal } from '../protocolStore.ts';

const ADA: HostPrincipal = {
  sessionId: 'session-1',
  userId: 'user-1',
  displayName: 'Ada',
};
const GRACE: HostPrincipal = {
  sessionId: 'session-2',
  userId: 'user-2',
  displayName: 'Grace',
};

const INFORMATION = fixtureStageId('information-1');
const INFORMATION_SECTION = sectionId({ kind: 'stage', stageId: INFORMATION });
const PROTOCOL = 'protocol-1';
const EDIT = 'edit-1';

const RENAME: ApplyOperation = { type: 'setDetails', name: 'Renamed' };

// As a host stores it, so that an operation changes only what it is about.
const stored = withoutSuppliedWording(
  CurrentProtocolSchema.parse(allInterfaces),
);

const open = () =>
  createInMemoryHost({
    sections: Object.fromEntries(protocolSections(stored)),
  });

let requests = 0;
const nextRequestId = () => `request-${++requests}`;

/** Calls the editing group as `principal`, for one answer or its refusal. */
function editorOf(host: InMemoryHost, principal: HostPrincipal = ADA) {
  const call = <Answer, Refusal>(
    ask: (
      client: Effect.Success<
        ReturnType<typeof makeInProcessClient<EditingRpcs>>
      >,
    ) => Effect.Effect<Answer, Refusal>,
  ) =>
    Effect.runPromise(
      makeInProcessClient(ProtocolEditingGroup).pipe(
        Effect.flatMap(ask),
        Effect.scoped,
        Effect.provide([host.editingHandlers, hostSessionFor(principal)]),
      ),
    );
  const request = (requestId = nextRequestId()) => ({
    protocolId: PROTOCOL,
    requestId,
  });
  return {
    apply: (operation: ApplyOperation, requestId?: string) =>
      call((client) => client('Apply', { ...request(requestId), operation })),
    undo: (requestId?: string) =>
      call((client) => client('Undo', request(requestId))),
    redo: (requestId?: string) =>
      call((client) => client('Redo', request(requestId))),
    history: () =>
      call((client) => client('GetHistory', { protocolId: PROTOCOL })),
    inAnotherProtocol: () =>
      call((client) =>
        client('Apply', {
          protocolId: 'protocol-2',
          requestId: 'r',
          operation: RENAME,
        }),
      ),
  };
}

type EditingRpcs = RpcGroup.Rpcs<typeof ProtocolEditingGroup>;
type ApplyOperation = (typeof ApplyInputSchema.Type)['operation'];

const everySection = (host: InMemoryHost) =>
  Object.fromEntries(
    host.store.sectionIds().map((id) => [id, host.store.read(id).document]),
  );

const nameOf = (host: InMemoryHost) =>
  host.store.read(SETTINGS_SECTION).document.name;

const saveInformation = async (host: InMemoryHost, label: string) => {
  const held = await host.adapter.rpcCall('AcquireLock', {
    protocolId: PROTOCOL,
    sectionId: INFORMATION_SECTION,
  });
  await host.adapter.rpcCall('Submit', {
    protocolId: PROTOCOL,
    requestId: nextRequestId(),
    sectionId: INFORMATION_SECTION,
    document: Redacted.make({
      ...Redacted.value(held.document),
      label,
    }),
    revision: held.revision,
  });
  await host.adapter.rpcCall('ReleaseLock', {
    protocolId: PROTOCOL,
    sectionId: INFORMATION_SECTION,
  });
};

describe('Apply', () => {
  it('writes every section that an operation changes as one revision', async () => {
    const host = open();
    const before = everySection(host);
    const { changedSections, revision } = await editorOf(host).apply({
      type: 'changeLocale',
      from: 'en-US',
      to: 'es',
    });

    expect(changedSections.length).toBeGreaterThanOrEqual(4);
    const after = everySection(host);
    const different = Object.keys(after).filter(
      (id) => JSON.stringify(after[id]) !== JSON.stringify(before[id]),
    );
    expect(changedSections.toSorted()).toEqual(different.toSorted());
    expect(
      new Set(
        changedSections.map((id) => host.store.read(id).revision.sequence),
      ),
    ).toEqual(new Set([revision.sequence]));
  });

  it('writes once for a repeated request and gives the first answer', async () => {
    const host = open();
    const editor = editorOf(host);
    const operation: ApplyOperation = {
      type: 'moveStage',
      stageId: INFORMATION,
      beforeStageId: fixtureStageId('name-generator-quick-add-1'),
    };
    const first = await editor.apply(operation, 'same');
    await editor.apply(RENAME);
    const written = host.store.revision();

    expect(await editor.apply(operation, 'same')).toEqual(first);
    expect(host.store.revision()).toBe(written);
    expect(first.changedSections).toEqual([STAGE_ORDER_SECTION]);
  });

  it('writes nothing for an operation that changes nothing', async () => {
    const host = open();
    const editor = editorOf(host);
    await editor.apply(RENAME);
    const written = host.store.revision();
    expect((await editor.apply(RENAME)).changedSections).toEqual([]);
    expect(host.store.revision()).toBe(written);
  });

  it('says why the protocol does not allow an operation', async () => {
    const host = open();
    const before = host.store.revision();
    await expect(
      editorOf(host).apply({
        type: 'moveStage',
        stageId: 'missing',
        beforeStageId: null,
      }),
    ).rejects.toMatchObject({
      _tag: 'OperationRefused',
      refusal: { kind: 'stageNotFound', stageId: 'missing' },
    });
    expect(host.store.revision()).toBe(before);
  });

  it('refuses to change a section that somebody is editing', async () => {
    const host = open();
    host.store.acquire(SETTINGS_SECTION, GRACE);
    await expect(editorOf(host).apply(RENAME)).rejects.toMatchObject({
      _tag: 'SectionsLocked',
      blocked: [{ sectionId: SETTINGS_SECTION }],
    });
    host.store.release(SETTINGS_SECTION, GRACE);
    await editorOf(host).apply(RENAME);
    expect(nameOf(host)).toBe('Renamed');
  });

  it('refuses a protocol that it does not have', async () => {
    await expect(editorOf(open()).inAnotherProtocol()).rejects.toMatchObject({
      _tag: 'ProtocolNotFound',
    });
  });

  it('replaces the protocol only from the state that it names', async () => {
    const host = open();
    const editor = editorOf(host);
    const protocol = {
      ...stored,
      name: 'Fixed',
    };
    const base = host.store.revision();
    await editor.apply(RENAME);
    await expect(
      editor.apply({
        type: 'replaceProtocol',
        base,
        protocol: Redacted.make(protocol),
      }),
    ).rejects.toMatchObject({ refusal: { kind: 'stale' } });
    expect(nameOf(host)).toBe('Renamed');

    await editor.apply({
      type: 'replaceProtocol',
      base: host.store.revision(),
      protocol: Redacted.make(protocol),
    });
    expect(nameOf(host)).toBe('Fixed');
  });

  it('names the state of the protocol when an operation changes nothing', async () => {
    const host = open();
    const editor = editorOf(host);
    await editor.apply(RENAME);
    await saveInformation(host, 'Saved later than the name');
    const unchanged = await editor.apply(RENAME);
    expect(unchanged.changedSections).toEqual([]);

    await editor.apply({
      type: 'replaceProtocol',
      base: String(unchanged.revision.sequence),
      protocol: Redacted.make({ ...stored, name: 'Fixed' }),
    });
    expect(nameOf(host)).toBe('Fixed');
  });

  it('commits staged resources without a stage', async () => {
    const host = open();
    const editor = editorOf(host);
    const staged = await host.adapter.rpcCall('ResourcesStage', {
      protocolId: PROTOCOL,
      editId: EDIT,
      requestId: nextRequestId(),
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
    const { id } = staged.data.descriptor;
    const commit = {
      type: 'commitResources' as const,
      editId: EDIT,
      resourceIds: [id] satisfies [string],
    };

    host.store.acquire(ASSETS_SECTION, GRACE);
    await expect(editor.apply(commit)).rejects.toMatchObject({
      _tag: 'SectionsLocked',
    });
    host.store.release(ASSETS_SECTION, GRACE);

    expect((await editor.apply(commit)).changedSections).toEqual([
      ASSETS_SECTION,
    ]);
    expect(host.store.read(ASSETS_SECTION).document[id]).toMatchObject({
      name: 'Portrait',
      type: 'image',
    });
    const listed = await host.adapter.rpcCall('ResourcesList', {
      protocolId: PROTOCOL,
      editId: EDIT,
    });
    if (listed.status !== 'ok') throw new Error(listed.failure.message);
    expect(
      listed.data.resources
        .filter((resource) => resource.id === id)
        .map(({ status }) => status),
    ).toEqual(['committed']);

    await expect(
      editor.apply({ ...commit, resourceIds: ['missing'] }),
    ).rejects.toMatchObject({ _tag: 'PromotionFailed' });
  });
});

describe('the history', () => {
  it('reverses and repeats writes made through either group', async () => {
    const host = open();
    const editor = editorOf(host);
    expect(await editor.history()).toEqual({ canUndo: false, canRedo: false });
    const original = everySection(host);

    await saveInformation(host, 'Saved');
    const saved = everySection(host);
    await editor.apply({ type: 'changeLocale', from: 'en-US', to: 'es' });
    const translated = everySection(host);

    const beforeUndo = Number(host.store.revision());
    expect(await editor.undo()).toMatchObject({
      applied: true,
      canUndo: true,
      canRedo: true,
    });
    expect(Number(host.store.revision())).toBe(beforeUndo + 1);
    expect(everySection(host)).toEqual(saved);

    expect(await editor.undo()).toEqual({
      applied: true,
      changedSections: [INFORMATION_SECTION],
      canUndo: false,
      canRedo: true,
    });
    expect(everySection(host)).toEqual(original);

    await editor.redo();
    await editor.redo();
    expect(everySection(host)).toEqual(translated);
    expect(await editor.redo()).toEqual({
      applied: false,
      changedSections: [],
      canUndo: true,
      canRedo: false,
    });
  });

  it('forgets what could be redone after a new write', async () => {
    const host = open();
    const editor = editorOf(host);
    await editor.apply(RENAME);
    await editor.undo();
    await editor.apply({ type: 'setDetails', name: 'Another' });
    expect(await editor.history()).toEqual({ canUndo: true, canRedo: false });
  });

  it('undoes once for a repeated request', async () => {
    const host = open();
    const editor = editorOf(host);
    const original = nameOf(host);
    await editor.apply(RENAME);
    await editor.apply({ type: 'setDetails', name: 'Again' });
    const first = await editor.undo('same');
    expect(await editor.undo('same')).toEqual(first);
    expect(nameOf(host)).toBe('Renamed');
    await editor.undo();
    expect(nameOf(host)).toBe(original);
  });

  it('does not reverse a write that somebody else has followed', async () => {
    const host = open();
    const ada = editorOf(host);
    const grace = editorOf(host, GRACE);
    await ada.apply(RENAME);
    await grace.apply({ type: 'setDetails', name: 'By Grace' });

    expect(await ada.history()).toEqual({ canUndo: false, canRedo: false });
    expect(await ada.undo()).toMatchObject({ applied: false });
    expect(nameOf(host)).toBe('By Grace');
    await grace.undo();
    expect(nameOf(host)).toBe('Renamed');
  });

  it('refuses while somebody is editing a section it would change', async () => {
    const host = open();
    const editor = editorOf(host);
    await editor.apply(RENAME);
    host.store.acquire(SETTINGS_SECTION, GRACE);
    await expect(editor.undo()).rejects.toMatchObject({
      _tag: 'SectionsLocked',
    });
    expect(await editor.history()).toEqual({ canUndo: true, canRedo: false });
    host.store.release(SETTINGS_SECTION, GRACE);
    expect(await editor.undo()).toMatchObject({ applied: true });
  });
});
