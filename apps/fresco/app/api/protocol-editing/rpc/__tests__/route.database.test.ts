import { inspect } from 'node:util';

import { Effect, Layer, Redacted, Stream } from 'effect';
import * as FetchHttpClient from 'effect/http/FetchHttpClient';
import * as HttpClient from 'effect/http/HttpClient';
import * as HttpClientRequest from 'effect/http/HttpClientRequest';
import * as RpcClient from 'effect/rpc/RpcClient';
import * as RpcSerialization from 'effect/rpc/RpcSerialization';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HostUnauthorized } from '@codaco/protocol-builder-core/contract/session';
import {
  ASSETS_SECTION,
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  createDefaultFinishSessionStage,
  createProtocolObjectId,
} from '@codaco/protocol-validation';
import { POST } from '~/app/api/protocol-editing/rpc/route';
import { SESSION_COOKIE_NAME } from '~/lib/auth/session';
import { prisma } from '~/lib/db';
import {
  ada,
  ben,
  clearDrafts,
  createDraft,
  expireLease,
} from '~/lib/protocol-draft/__tests__/draftFixture';
import { readDraft } from '~/lib/protocol-draft/draftStore';
import { acquireLease, releaseLease } from '~/lib/protocol-draft/lease';
import { FrescoRpcGroup } from '~/lib/protocol-editing/frescoRpcGroup';
import { versionProtocolId } from '~/lib/protocol-editing/versionProtocolId';
import { recordUpload } from '~/lib/storage/unreferencedFiles';

const {
  cookie,
  responses,
  afterwards,
  scopes,
  files,
  requiresTwoFactorSetup,
  captureEvent,
  flushPostHog,
} = vi.hoisted(() => ({
  captureEvent: vi.fn(() => Promise.resolve()),
  flushPostHog: vi.fn(() => Promise.resolve()),
  cookie: new Map<'value', string>(),
  responses: new Array<{ status: number; body: string }>(),
  afterwards: new Array<() => unknown>(),
  scopes: { closed: 0 },
  files: new Map<string, Uint8Array>(),
  requiresTwoFactorSetup: vi.fn(() => Promise.resolve(false)),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) =>
        name === SESSION_COOKIE_NAME && cookie.has('value')
          ? { value: cookie.get('value') }
          : undefined,
    }),
}));
vi.mock('~/lib/auth/twoFactorPolicy', () => ({ requiresTwoFactorSetup }));
vi.mock('next/server', () => ({
  after: (callback: () => unknown) => afterwards.push(callback),
}));
vi.mock('~/lib/posthog-server', () => ({ captureEvent, flushPostHog }));
vi.mock('~/lib/storage/fileUrl', () => ({
  createFileUrlBuilder: () =>
    Promise.resolve((key: string) => `/api/assets/${key}`),
}));
vi.mock('~/lib/storage/config', () => ({
  getStorageConfig: () => Promise.resolve({ provider: 'uploadthing' }),
}));
vi.mock('~/lib/storage/layers/StorageLayer', async () => {
  const { mockStorage } = await import('~/lib/storage/__tests__/mockStorage');
  return mockStorage({
    deleteAssets: () => Promise.resolve(),
    readAsset: (key) => Promise.resolve(files.get(key) ?? new Uint8Array()),
  });
});
vi.mock(import('~/lib/protocol-editing/handlers'), async (importOriginal) => {
  const { protocolHandlers } = await importOriginal();
  return {
    protocolHandlers: () =>
      Layer.merge(
        protocolHandlers(),
        Layer.effectDiscard(
          Effect.addFinalizer(() =>
            Effect.sync(() => {
              scopes.closed += 1;
            }),
          ),
        ),
      ),
  };
});

const LINEAGE = 'study';
const protocolId = LINEAGE;
const URL = 'http://localhost/api/protocol-editing/rpc';
const TAB = 'ada-tab-1';
const LOGIN_SESSION = 'the-login-session-id-of-ada';
const KEY_VALUE = 'pk.the-secret-value';
const STAGE = {
  type: 'Information',
  label: 'Welcome',
  content: { en: 'Welcome.' },
};

const send = async (request: Request) => {
  const response = await POST(request);
  responses.push({
    status: response.status,
    body: await response.clone().text(),
  });
  return response;
};

const connect = RpcClient.make(FrescoRpcGroup, { flatten: true });
type Client = Effect.Success<typeof connect>;

/** The number of the lease that `startEditing` got, as the tab remembers it. */
let fence: bigint | null = null;

const editingUnder = (lease: bigint | null): Record<string, string> => ({
  'x-fresco-editor-tab': TAB,
  ...(lease === null ? {} : { 'x-fresco-editor-fence': String(lease) }),
});

/** Calls the route as a browser would, through `POST` itself. */
const call = <A, E>(
  use: (client: Client) => Effect.Effect<A, E>,
  headers: Record<string, string> = editingUnder(fence),
) =>
  connect.pipe(
    Effect.flatMap(use),
    Effect.scoped,
    Effect.provide(
      RpcClient.layerProtocolHttp({
        url: URL,
        transformClient: HttpClient.mapRequest(
          HttpClientRequest.setHeaders(headers),
        ),
      }).pipe(
        Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson]),
        Layer.provide(
          Layer.succeed(FetchHttpClient.Fetch, (input, init) =>
            send(new Request(input, init)),
          ),
        ),
      ),
    ),
  );

const answer = <A, E>(
  use: (client: Client) => Effect.Effect<A, E>,
  headers?: Record<string, string>,
) => Effect.runPromise(call(use, headers));

const refusal = <A, E>(
  use: (client: Client) => Effect.Effect<A, E>,
  headers?: Record<string, string>,
) => Effect.runPromise(call(use, headers).pipe(Effect.flip));

const watch = (since?: string) =>
  answer((client) =>
    client('WatchProtocol', {
      protocolId,
      ...(since === undefined ? {} : { since }),
    }).pipe(Stream.runCollect),
  );

const acquire = (client: Client) =>
  client('AcquireLease', { protocolId, takeOver: false });

const startEditing = async () => {
  const started = await answer(acquire);
  fence = started.fence;
  return started;
};

const signInAs = async (userId: string, sessionId: string) => {
  const expires = BigInt(Date.now() + 3_600_000);
  await prisma.session.create({
    data: {
      id: sessionId,
      user_id: userId,
      active_expires: expires,
      idle_expires: expires,
    },
  });
  cookie.set('value', sessionId);
};

const createStage = (requestId: string) =>
  answer((client) =>
    client('Create', {
      protocolId,
      requestId,
      kind: 'stage',
      document: Redacted.make(STAGE),
    }),
  );

const historyOf = () =>
  answer((client) => client('GetHistory', { protocolId }));

beforeEach(async () => {
  fence = null;
  responses.length = 0;
  afterwards.length = 0;
  captureEvent.mockClear();
  flushPostHog.mockClear();
  scopes.closed = 0;
  files.clear();
  await prisma.unreferencedFile.deleteMany();
  await clearDrafts();
  await createDraft(LINEAGE);
  await signInAs(ada.userId, LOGIN_SESSION);
});

describe('who may call', () => {
  it.each([
    ['nobody is signed in', undefined, { 'x-fresco-editor-tab': TAB }],
    ['the session is unknown', 'unknown', { 'x-fresco-editor-tab': TAB }],
    ['the tab has no id', LOGIN_SESSION, {}],
    ['the id is too short', LOGIN_SESSION, { 'x-fresco-editor-tab': 'short' }],
    [
      'the id has other characters',
      LOGIN_SESSION,
      { 'x-fresco-editor-tab': 'ada tab:1/2' },
    ],
  ])('runs no handler when %s', async (_name, sessionId, headers) => {
    cookie.clear();
    if (sessionId !== undefined) cookie.set('value', sessionId);

    expect(
      await refusal(
        (client) => client('AcquireLease', { protocolId, takeOver: true }),
        headers,
      ),
    ).toBeInstanceOf(HostUnauthorized);
    expect(
      await refusal(
        (client) => client('ListSections', { protocolId }),
        headers,
      ),
    ).toBeInstanceOf(HostUnauthorized);
    expect(await prisma.protocolEditLease.count()).toBe(0);
  });

  it('runs no handler for an expired session', async () => {
    await prisma.session.update({
      where: { id: LOGIN_SESSION },
      data: { idle_expires: 1n },
    });
    expect(
      await refusal((client) => client('ListSections', { protocolId })),
    ).toBeInstanceOf(HostUnauthorized);
  });

  it('runs no handler while two-factor authentication must be set up', async () => {
    requiresTwoFactorSetup.mockResolvedValueOnce(true);
    expect(
      await refusal((client) => client('ListSections', { protocolId })),
    ).toBeInstanceOf(HostUnauthorized);
  });

  it('takes no identity from the headers inside a message', async () => {
    await prisma.session.create({
      data: {
        id: 'session-of-ben',
        user_id: ben.userId,
        active_expires: 0n,
        idle_expires: BigInt(Date.now() + 3_600_000),
      },
    });

    const response = await send(
      new Request(URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/ndjson',
          'x-fresco-editor-tab': TAB,
        },
        body: `${JSON.stringify({
          _tag: 'Request',
          id: '1',
          tag: 'AcquireLease',
          payload: { protocolId, takeOver: false },
          headers: [
            ['x-fresco-editor-tab', 'forged-tab'],
            ['cookie', `${SESSION_COOKIE_NAME}=session-of-ben`],
            ['userId', ben.userId],
          ],
        })}\n`,
      }),
    );

    expect(response.status).toBe(200);
    expect(await prisma.protocolEditLease.findMany()).toMatchObject([
      { userId: ada.userId, tabId: TAB },
    ]);
  });

  it('never answers with the id of the login session', async () => {
    await startEditing();
    const lock = {
      protocolId,
      sectionId: SETTINGS_SECTION,
    };
    const own = await answer((client) => client('AcquireLock', lock));
    const follower = await answer((client) => client('AcquireLock', lock), {
      'x-fresco-editor-tab': 'ada-tab-2',
    });
    const [presence] = await watch('0');

    expect(own.lock).toBe('held');
    expect(follower).toMatchObject({
      lock: 'readOnly',
      reason: { kind: 'ownOtherTab' },
      holder: { sessionId: `ada:${TAB}` },
    });
    expect(presence).toMatchObject({
      type: 'presence',
      present: [{ sessionId: `ada:${TAB}` }],
    });
    const sent = responses.map(({ body }) => body).join('\n');
    expect(sent).toContain(`ada:${TAB}`);
    expect(sent).not.toContain(LOGIN_SESSION);
  });
});

describe('one request', () => {
  const finish = async () => {
    for (const callback of afterwards.splice(0)) await callback();
  };

  it('closes its scope after an answer, a refusal and a defect', async () => {
    await answer((client) => client('ListSections', { protocolId }));
    expect(scopes.closed).toBe(0);
    await finish();
    expect(scopes.closed).toBe(1);

    cookie.clear();
    await refusal((client) => client('ListSections', { protocolId }));
    await finish();
    expect(scopes.closed).toBe(2);

    cookie.set('value', LOGIN_SESSION);
    await callUnknownProcedure();
    await finish();
    expect(scopes.closed).toBe(3);
  });

  it('answers an unknown procedure with a defect, and then still works', async () => {
    const response = await callUnknownProcedure();

    expect(await response.text()).toContain('"_tag":"Die"');
    await expect(
      answer((client) => client('ListSections', { protocolId })),
    ).resolves.toHaveProperty('sectionIds');
  });

  it('reports a call that failed, without the message, after the answer', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const broken = Object.assign(new Error(`Invalid value "${KEY_VALUE}"`), {
      name: 'PrismaClientValidationError',
    });
    const read = vi
      .spyOn(prisma.protocolDraft, 'findUnique')
      .mockRejectedValue(broken);
    const lists = () =>
      Effect.runPromiseExit(
        Effect.promise(() =>
          answer((client) => client('ListSections', { protocolId })),
        ),
      );
    expect((await lists())._tag).toBe('Failure');
    expect(captureEvent).not.toHaveBeenCalled();
    await finish();
    read.mockRestore();
    log.mockRestore();

    expect(captureEvent.mock.calls).toEqual([
      [
        'protocol_editor_call_failed',
        {
          procedure: 'ListSections',
          error_type: 'PrismaClientValidationError',
          duration_ms: expect.any(Number),
        },
      ],
    ]);
    expect(flushPostHog).toHaveBeenCalledTimes(1);
    expect(responses.at(-1)?.body).not.toContain(KEY_VALUE);
  });

  it('sends a failure only from the request that failed', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await answer((client) => client('ListSections', { protocolId }));
    const [finishOther] = afterwards.splice(0);
    const read = vi
      .spyOn(prisma.protocolDraft, 'findUnique')
      .mockRejectedValue(new RangeError('broken'));
    await Effect.runPromiseExit(
      Effect.promise(() =>
        answer((client) => client('ListSections', { protocolId })),
      ),
    );
    read.mockRestore();
    log.mockRestore();

    await finishOther?.();
    expect(captureEvent).not.toHaveBeenCalled();
    await finish();
    expect(captureEvent).toHaveBeenCalledExactlyOnceWith(
      'protocol_editor_call_failed',
      expect.objectContaining({ error_type: 'RangeError' }),
    );
  });

  it('reports no refusal', async () => {
    await refusal((client) =>
      client('ListSections', { protocolId: 'no-such-protocol' }),
    );
    await finish();
    expect(captureEvent).not.toHaveBeenCalled();
  });

  const callUnknownProcedure = () =>
    send(
      new Request(URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/ndjson',
          'x-fresco-editor-tab': TAB,
        },
        body: `${JSON.stringify({
          _tag: 'Request',
          id: '1',
          tag: 'NoSuchProcedure',
          payload: {},
          headers: [],
        })}\n`,
      }),
    );
});

describe('a protocol without a draft', () => {
  it.each<[string, (client: Client) => Effect.Effect<unknown, unknown>]>([
    ['ListSections', (c) => c('ListSections', { protocolId: 'unknown' })],
    [
      'GetSection',
      (c) =>
        c('GetSection', { protocolId: 'unknown', sectionId: SETTINGS_SECTION }),
    ],
    [
      'WatchProtocol',
      (c) =>
        c('WatchProtocol', { protocolId: 'unknown' }).pipe(Stream.runCollect),
    ],
    [
      'Apply',
      (c) =>
        c('Apply', {
          protocolId: 'unknown',
          requestId: 'r',
          operation: { type: 'setDetails', name: 'New' },
        }),
    ],
    ['GetHistory', (c) => c('GetHistory', { protocolId: 'unknown' })],
    ['ResourcesList', (c) => c('ResourcesList', { protocolId: 'unknown' })],
    [
      'AcquireLease',
      (c) => c('AcquireLease', { protocolId: 'unknown', takeOver: false }),
    ],
    ['RequestLease', (c) => c('RequestLease', { protocolId: 'unknown' })],
  ])('is refused by %s', async (_name, use) => {
    expect(await refusal(use)).toMatchObject({ _tag: 'ProtocolNotFound' });
  });
});

describe('the lease', () => {
  it('gives the number of the lease only to the tab that has it', async () => {
    const mine = await startEditing();
    const other = await answer(acquire, {
      'x-fresco-editor-tab': 'ada-tab-2',
    });

    expect(mine).toMatchObject({
      fence: 1n,
      lease: { holder: { isYou: true, sameTab: true } },
    });
    expect(other).toMatchObject({
      fence: null,
      lease: { holder: { isYou: true, sameTab: false } },
    });
  });

  it('tells others which section is open, and passes to the person who asks', async () => {
    await startEditing();
    await answer((client) =>
      client('RenewLease', {
        protocolId,
        active: true,
        openSectionId: STAGE_ORDER_SECTION,
      }),
    );
    await signInAs(ben.userId, 'session-of-ben');
    const asked = await answer((client) =>
      client('RequestLease', { protocolId }),
    );
    expect(asked.lease).toMatchObject({
      holder: { username: 'ada', isYou: false },
      openSectionId: STAGE_ORDER_SECTION,
      request: { isYou: true, state: 'waiting' },
    });

    const { request } = asked.lease;
    if (request === null) throw new Error('There is no request');

    cookie.set('value', LOGIN_SESSION);
    const given = await answer((client) =>
      client('AnswerLeaseRequest', { protocolId, request, answer: 'handOver' }),
    );
    expect(given).toMatchObject({
      fence: null,
      lease: { holder: { username: 'ben', isYou: false } },
    });
  });

  it('is free after a release', async () => {
    await startEditing();
    expect(
      await answer((client) => client('ReleaseLease', { protocolId })),
    ).toMatchObject({ fence: null, lease: { holder: null } });
  });
});

describe('sections', () => {
  it('are read, and locked only by the tab that has the lease', async () => {
    const input = { protocolId, sectionId: SETTINGS_SECTION };
    const read = await answer((client) => client('GetSection', input));
    expect(Redacted.value(read.document)).toMatchObject({ name: 'Study' });
    expect(read.revision.sequence).toBe(0n);

    expect(
      await answer((client) => client('AcquireLock', input)),
    ).toMatchObject({ lock: 'readOnly', reason: { kind: 'unavailable' } });
    const { status } = await acquireLease(LINEAGE, ben, { takeOver: false });
    expect(status).toBe('acquired');
    const locked = await answer((client) => client('AcquireLock', input));
    expect(locked).toMatchObject({
      lock: 'readOnly',
      reason: { kind: 'person' },
      holder: { userId: 'ben' },
    });
  });

  it('refuses a section that does not exist', async () => {
    const missing = sectionId({ kind: 'stage', stageId: 'missing' });
    for (const procedure of ['GetSection', 'AcquireLock'] as const) {
      expect(
        await refusal((client) =>
          client(procedure, { protocolId, sectionId: missing }),
        ),
      ).toMatchObject({ _tag: 'SectionNotFound', sectionId: missing });
    }
  });

  it('keeps the lease when an editor of one section closes', async () => {
    await startEditing();
    await answer((client) =>
      client('ReleaseLock', { protocolId, sectionId: SETTINGS_SECTION }),
    );
    expect(
      await prisma.protocolEditLease.count({ where: { userId: 'ada' } }),
    ).toBe(1);
  });
});

describe('writes', () => {
  it('creates, submits, deletes, and can undo each', async () => {
    await startEditing();
    const created = await createStage('create-1');
    expect(await createStage('create-1')).toEqual(created);

    const submitted = await answer((client) =>
      client('Submit', {
        protocolId,
        requestId: 'submit-1',
        sectionId: created.sectionId,
        document: Redacted.make({
          ...STAGE,
          id: created.sectionId.replace('stage:', ''),
          label: 'Hello',
        }),
        revision: created.revision,
      }),
    );
    expect(submitted.revision.sequence).toBe(2n);
    const read = await answer((client) =>
      client('GetSection', { protocolId, sectionId: created.sectionId }),
    );
    expect(read.revision).toEqual(submitted.revision);

    const remove = (requestId: string) =>
      answer((client) =>
        client('Delete', {
          protocolId,
          sectionId: created.sectionId,
          requestId,
        }),
      );
    const deleted = await remove('delete-1');
    expect(deleted.changedSections).toContain(created.sectionId);
    expect(await remove('delete-1')).toEqual(deleted);

    const undone = await answer((client) =>
      client('Undo', { protocolId, requestId: 'undo-1' }),
    );
    expect(undone).toMatchObject({
      applied: true,
      canUndo: true,
      canRedo: true,
    });
    expect(undone.changedSections).toContain(created.sectionId);
    expect(await historyOf()).toEqual({ canUndo: true, canRedo: true });
    await answer((client) =>
      client('Redo', { protocolId, requestId: 'redo-1' }),
    );
    expect(await historyOf()).toEqual({ canUndo: true, canRedo: false });
  });

  it('says that there is nothing to undo', async () => {
    await startEditing();
    expect(
      await answer((client) =>
        client('Undo', { protocolId, requestId: 'undo-1' }),
      ),
    ).toEqual({
      applied: false,
      changedSections: [],
      canUndo: false,
      canRedo: false,
    });
  });

  it('applies an operation, and refuses one that the protocol does not allow', async () => {
    await startEditing();
    const apply = (requestId: string, name: string) => (client: Client) =>
      client('Apply', {
        protocolId,
        requestId,
        operation: { type: 'setDetails', name },
      });
    expect(await answer(apply('apply-1', 'New name'))).toMatchObject({
      revision: { sequence: 1n },
      changedSections: [SETTINGS_SECTION],
    });
    expect(await refusal(apply('apply-2', ''))).toMatchObject({
      _tag: 'OperationRefused',
      refusal: { kind: 'invalidDetails' },
    });
  });

  it('refuses a malformed section and a section that is still used', async () => {
    await startEditing();
    expect(
      await refusal((client) =>
        client('Submit', {
          protocolId,
          requestId: 'submit-1',
          sectionId: STAGE_ORDER_SECTION,
          document: Redacted.make({ stages: 'none' }),
          revision: { sequence: 0n, contentHash: 'x' },
        }),
      ),
    ).toMatchObject({ _tag: 'InvalidShape' });
    expect(
      await refusal((client) =>
        client('RefactorDeleteEntityType', {
          protocolId,
          entity: 'node',
          typeId: 'missing',
        }),
      ),
    ).toMatchObject({ _tag: 'SectionNotFound' });
  });

  it('changes nothing without the lease, and says who has it', async () => {
    const lease = await acquireLease(LINEAGE, ben, { takeOver: false });
    const stage = sectionId({ kind: 'stage', stageId: 'a' });

    expect(
      await refusal((client) =>
        client('Submit', {
          protocolId,
          requestId: 'submit-1',
          sectionId: SETTINGS_SECTION,
          document: Redacted.make({}),
          revision: { sequence: 0n, contentHash: 'x' },
        }),
      ),
    ).toMatchObject({ _tag: 'NotLockHolder', holder: { userId: 'ben' } });
    for (const use of [
      (client: Client) =>
        client('Create', {
          protocolId,
          requestId: 'create-1',
          kind: 'stage',
          document: Redacted.make(STAGE),
        }),
      (client: Client) => client('Delete', { protocolId, sectionId: stage }),
      (client: Client) =>
        client('RefactorDeleteVariable', {
          protocolId,
          subject: { entity: 'ego' },
          variableId: 'a',
        }),
      (client: Client) =>
        client('RefactorSetEdgeTypeDirection', {
          protocolId,
          edgeTypeId: 'a',
          directed: true,
        }),
    ]) {
      expect(
        await refusal<unknown, unknown>((client) => use(client)),
      ).toMatchObject({
        _tag: 'SectionsLocked',
        blocked: [{ holder: { userId: 'ben' } }],
      });
    }
    const apply = (client: Client) =>
      client('Apply', {
        protocolId,
        requestId: 'apply-1',
        operation: { type: 'setDetails', name: 'New' },
      });
    const refused = await refusal(apply);
    expect(refused).toMatchObject({
      _tag: 'NotEditing',
      reason: { kind: 'leaseLost' },
    });
    if (lease.status !== 'acquired') throw new Error(lease.status);
    await releaseLease(LINEAGE, lease.editor);
    expect(await refusal(apply)).toMatchObject({
      _tag: 'NotEditing',
      reason: { kind: 'leaseLost' },
    });
    expect((await readDraft(LINEAGE))?.sequence).toBe(0n);
  });

  const rename = (requestId: string, name: string) => (client: Client) =>
    client('Apply', {
      protocolId,
      requestId,
      operation: { type: 'setDetails', name },
    });

  /** The tab of ada gets the lease again after ben renamed the protocol. */
  const loseAndRegainTheLease = async () => {
    await expireLease(LINEAGE);
    await signInAs(ben.userId, 'session-of-ben');
    const lease = await answer(acquire, { 'x-fresco-editor-tab': 'ben-tab-1' });
    const asBen = {
      'x-fresco-editor-tab': 'ben-tab-1',
      'x-fresco-editor-fence': String(lease.fence),
    };
    await answer(rename('ben-1', 'Name of ben'), asBen);
    await answer((client) => client('ReleaseLease', { protocolId }), asBen);
    cookie.set('value', LOGIN_SESSION);
    return answer(acquire);
  };

  it('refuses what was prepared under an earlier lease of the same tab', async () => {
    const first = await startEditing();
    const settings = { protocolId, sectionId: SETTINGS_SECTION };
    const read = await answer((client) => client('AcquireLock', settings));
    const submit = (client: Client) =>
      client('Submit', { ...settings, ...read, requestId: 'submit-1' });
    const again = await loseAndRegainTheLease();
    const stale = editingUnder(first.fence);

    const refused = await refusal(submit, stale);
    expect(refused).toMatchObject({ _tag: 'NotLockHolder' });
    expect(refused).not.toHaveProperty('holder');
    expect(await refusal(rename('apply-1', 'Old'), stale)).toMatchObject({
      _tag: 'NotEditing',
      reason: { kind: 'leaseLost' },
    });
    expect(
      await refusal(
        (client) => client('Undo', { protocolId, requestId: 'undo-1' }),
        stale,
      ),
    ).toMatchObject({ _tag: 'NotEditing' });
    const created = await refusal(
      (client) =>
        client('Create', {
          protocolId,
          requestId: 'create-1',
          kind: 'stage',
          document: Redacted.make(STAGE),
        }),
      stale,
    );
    expect(created).toMatchObject({ _tag: 'SectionsLocked' });
    expect(await readDraft(LINEAGE)).toMatchObject({
      name: 'Name of ben',
      sequence: 1n,
    });

    await answer(rename('apply-2', 'New name'), editingUnder(again.fence));
    expect(await readDraft(LINEAGE)).toMatchObject({ name: 'New name' });
  });

  it('keeps the lease when an earlier lease of the same tab is released', async () => {
    const first = await startEditing();
    await loseAndRegainTheLease();
    const released = await answer(
      (client) => client('ReleaseLease', { protocolId }),
      editingUnder(first.fence),
    );
    expect(released.lease).toMatchObject({ holder: { sameTab: true } });
  });

  it.each(['abc', '-1', '9'.repeat(30)])(
    'changes nothing for a lease with the number %s',
    async (number) => {
      await startEditing();
      expect(
        await refusal(rename('apply-1', 'New'), {
          ...editingUnder(null),
          'x-fresco-editor-fence': number,
        }),
      ).toMatchObject({ _tag: 'NotEditing' });
    },
  );

  it('gives a repeated request its answer after the lease expired', async () => {
    await startEditing();
    const created = await createStage('create-1');
    await expireLease(LINEAGE);
    expect(await createStage('create-1')).toEqual(created);
  });
});

describe('resources', () => {
  const editId = 'edit-1';

  const stageKey = () =>
    answer((client) =>
      client('ResourcesStage', {
        protocolId,
        editId,
        requestId: 'key-1',
        request: {
          kind: 'secret',
          name: Redacted.make('Mapbox'),
          value: Redacted.make(KEY_VALUE),
        },
      }),
    );

  const upload = async (
    key: string,
    source: string,
    contentKind: 'image' | 'network' | 'geojson',
    contents: string,
  ) => {
    files.set(key, new TextEncoder().encode(contents));
    await recordUpload([key]);
    return answer((client) =>
      client('StageUpload', {
        protocolId,
        editId,
        requestId: key,
        key,
        contentKind,
        name: Redacted.make('Resource'),
        source: Redacted.make(source),
        contentType: 'application/octet-stream',
      }),
    );
  };

  const idOf = (staged: Awaited<ReturnType<typeof stageKey>>) => {
    if (staged.status !== 'ok') throw new Error(staged.failure.message);
    return staged.data.descriptor.id;
  };

  const commit = (...[first, ...others]: [string, ...string[]]) =>
    answer((client) =>
      client('Apply', {
        protocolId,
        requestId: `commit-${first}`,
        operation: {
          type: 'commitResources',
          editId,
          resourceIds: [first, ...others],
        },
      }),
    );

  it('never answers with the value of an API key, and never logs it', async () => {
    const logged: unknown[] = [];
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (level) =>
        vi
          .spyOn(console, level)
          .mockImplementation((...values) => logged.push(values)),
    );
    await startEditing();
    const id = idOf(await stageKey());
    const reach = (scoped: { editId?: string }) => [
      answer((client) =>
        client('ResourcesInspect', { protocolId, resourceId: id, ...scoped }),
      ),
      answer((client) =>
        client('ResourcesPreview', { protocolId, resourceId: id, ...scoped }),
      ),
      answer((client) => client('ResourcesList', { protocolId, ...scoped })),
    ];
    const [stagedKey] = await Promise.all(reach({ editId }));
    expect(stagedKey).toMatchObject({ status: 'ok' });
    const created = await answer((client) =>
      client('Create', {
        protocolId,
        requestId: 'create-1',
        kind: 'stage',
        document: Redacted.make(STAGE),
        promote: { editId, resourceIds: [id] },
      }),
    );
    expect(created.promoted).toMatchObject([{ id, kind: 'apikey' }]);
    const [committedKey, preview] = await Promise.all(reach({}));
    expect(committedKey).toMatchObject({
      status: 'ok',
      data: { descriptor: { id, kind: 'apikey', status: 'committed' } },
    });
    expect(preview).toMatchObject({ status: 'failed' });
    await answer((client) =>
      client('GetSection', { protocolId, sectionId: ASSETS_SECTION }),
    );
    await watch();
    // A request that cannot be read must not be repeated in an answer or a log.
    await send(
      new Request(URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/ndjson',
          'x-fresco-editor-tab': TAB,
        },
        body: `${JSON.stringify({
          _tag: 'Request',
          id: '1',
          tag: 'ResourcesStage',
          payload: {
            protocolId,
            editId,
            requestId: 'key-2',
            request: { kind: 'secret', name: '', value: KEY_VALUE },
          },
          headers: [],
        })}\n`,
      }),
    );
    // Postgres cannot store this character, so the write fails.
    await expect(
      answer((client) =>
        client('ResourcesStage', {
          protocolId,
          editId,
          requestId: 'key-3',
          request: {
            kind: 'secret',
            name: Redacted.make('Mapbox'),
            value: Redacted.make(`${KEY_VALUE}\0`),
          },
        }),
      ),
    ).rejects.toThrow('The server could not answer this request');
    for (const spy of spies) spy.mockRestore();
    expect(inspect(logged)).toContain(
      'A request of the protocol editor failed:',
    );

    expect(await prisma.asset.count({ where: { value: KEY_VALUE } })).toBe(1);
    expect(responses.map(({ body }) => body).join('\n')).not.toContain(
      KEY_VALUE,
    );
    expect(inspect(logged, { depth: null })).not.toContain(KEY_VALUE);
  });

  it('ignores the value of an API key in a submitted section', async () => {
    await startEditing();
    const id = idOf(await stageKey());
    await commit(id);
    await answer((client) =>
      client('Submit', {
        protocolId,
        requestId: 'submit-1',
        sectionId: ASSETS_SECTION,
        document: Redacted.make({
          [id]: { type: 'apikey', name: 'Mapbox', value: 'another-value' },
        }),
        revision: { sequence: 1n, contentHash: 'x' },
      }),
    );
    expect(await prisma.asset.findMany()).toMatchObject([{ value: KEY_VALUE }]);
    const events = await prisma.protocolDraftEvent.findMany();
    expect(
      JSON.stringify(events.map(({ changes, result }) => [changes, result])),
    ).not.toContain('another-value');
  });

  it('takes a file by its key, and refuses its bytes', async () => {
    await startEditing();
    const id = idOf(await upload('file-1', 'a.PNG', 'image', 'picture'));
    const listed = await answer((client) =>
      client('ResourcesList', { protocolId, editId, kinds: ['image'] }),
    );
    expect(listed).toMatchObject({
      data: { resources: [{ id, status: 'staged', byteLength: 7 }] },
    });
    const preview = await answer((client) =>
      client('ResourcesPreview', { protocolId, editId, resourceId: id }),
    );
    if (preview.status !== 'ok') throw new Error(preview.failure.message);
    expect(Redacted.value(preview.data.url)).toBe('/api/assets/file-1');

    expect(
      await answer((client) =>
        client('ResourcesStage', {
          protocolId,
          editId,
          requestId: 'bytes',
          request: {
            kind: 'content',
            contentKind: 'image',
            name: Redacted.make('A'),
            source: Redacted.make('a.png'),
            contentType: 'image/png',
            bytes: Redacted.make(new Uint8Array([1])),
          },
        }),
      ),
    ).toMatchObject({ status: 'failed', failure: { retryable: false } });
  });

  it('commits a file with the stage that uses it', async () => {
    await startEditing();
    const id = idOf(await upload('file-1', 'a.png', 'image', 'picture'));
    const created = await answer((client) =>
      client('Create', {
        protocolId,
        requestId: 'create-1',
        kind: 'stage',
        document: Redacted.make(STAGE),
        promote: { editId, resourceIds: [id] },
      }),
    );
    expect(created.promoted).toMatchObject([{ id, status: 'committed' }]);
    expect((await readDraft(LINEAGE))?.assets).toMatchObject([
      { key: 'file-1', assetId: id },
    ]);
    expect(
      await refusal((client) =>
        client('Apply', {
          protocolId,
          requestId: 'again',
          operation: { type: 'commitResources', editId, resourceIds: [id] },
        }),
      ),
    ).toMatchObject({
      _tag: 'PromotionFailed',
      failure: { reason: 'not-found', resourceId: id },
    });
  });

  it('reads the columns of a roster and the properties of a map layer', async () => {
    await startEditing();
    const roster = idOf(
      await upload('file-1', 'people.csv', 'network', 'name,age\nAnn,3\nBo,4'),
    );
    const layer = idOf(
      await upload(
        'file-2',
        'map.geojson',
        'geojson',
        JSON.stringify({
          type: 'FeatureCollection',
          features: [{ properties: { area: 'North' } }, { properties: null }],
        }),
      ),
    );
    const broken = idOf(
      await upload('file-3', 'broken.json', 'network', '{"nodes":'),
    );
    const notALayer = idOf(
      await upload('file-4', 'point.geojson', 'geojson', '{"type":"Point"}'),
    );
    const inspectAs = async (resourceId: string) =>
      answer((client) =>
        client('ResourcesInspect', { protocolId, editId, resourceId }),
      );

    const network = await inspectAs(roster);
    if (network.status !== 'ok') throw new Error(network.failure.message);
    expect(network.data.counts).toEqual({ nodes: 2, edges: 0 });
    expect(network.data.columns).toEqual(
      Redacted.make([
        expect.objectContaining({ heading: 'name' }),
        expect.objectContaining({ heading: 'age' }),
      ]),
    );
    const map = await inspectAs(layer);
    if (map.status !== 'ok') throw new Error(map.failure.message);
    expect(map.data.variableNames).toEqual(Redacted.make(['area']));
    for (const unreadable of [broken, notALayer]) {
      expect(await inspectAs(unreadable)).toMatchObject({
        status: 'failed',
        failure: { reason: 'invalid-content' },
      });
    }
  });

  it('reads the resources of a published version, which nobody can change', async () => {
    const localization = { defaultLocale: 'en', locales: ['en'] };
    files.set('people.csv', new TextEncoder().encode('name\nAda\n'));
    await prisma.protocol.create({
      data: {
        // The first version has the same id as the draft.
        id: LINEAGE,
        hash: 'hash',
        name: 'Study',
        schemaVersion: 9,
        lastModified: new Date(),
        stages: [
          createDefaultFinishSessionStage({
            id: createProtocolObjectId(),
            localization,
          }),
        ],
        codebook: {},
        localization,
        assetManifest: {
          people: { type: 'network', name: 'People', source: 'people.csv' },
          key: { type: 'apikey', name: 'Mapbox' },
        },
        assets: {
          create: [
            { key: 'people.csv', assetId: 'people', type: 'network' },
            { key: 'key', assetId: 'key', type: 'apikey', value: KEY_VALUE },
          ].map((asset) => ({
            ...asset,
            name: asset.key,
            url: `/api/assets/${asset.key}`,
            size: 9,
          })),
        },
      },
    });
    const version = { protocolId: versionProtocolId(LINEAGE) };

    expect(
      await answer((client) => client('ResourcesList', version)),
    ).toMatchObject({
      data: { resources: [{ id: 'key' }, { id: 'people', byteLength: 9 }] },
    });
    expect(
      await answer((client) =>
        client('ResourcesInspect', { ...version, resourceId: 'people' }),
      ),
    ).toMatchObject({ data: { counts: { nodes: 1 } } });
    expect(
      await answer((client) =>
        client('ResourcesPreview', { ...version, resourceId: 'people' }),
      ),
    ).toMatchObject({ status: 'ok' });
    expect(
      await refusal((client) =>
        client('AcquireLease', { ...version, takeOver: true }),
      ),
    ).toMatchObject({ _tag: 'ProtocolNotFound' });
    expect(
      await refusal((client) =>
        client('ResourcesList', { protocolId: versionProtocolId('unknown') }),
      ),
    ).toMatchObject({ _tag: 'ProtocolNotFound' });
    for (const { body } of responses) expect(body).not.toContain(KEY_VALUE);
  });

  it('stages nothing for somebody who is not editing', async () => {
    expect(await stageKey()).toMatchObject({
      status: 'failed',
      failure: { reason: 'read-only' },
    });
    expect(await upload('file-1', 'a.png', 'image', 'picture')).toMatchObject({
      status: 'failed',
      failure: { reason: 'read-only' },
    });
    expect(await prisma.stagedResource.count()).toBe(0);
  });

  it('discards what one edit staged', async () => {
    await startEditing();
    const id = idOf(await stageKey());
    const discard = (input: { editId: string; resourceId?: string }) =>
      answer((client) => client('ResourcesDiscard', { protocolId, ...input }));

    expect(await discard({ editId: 'edit-2', resourceId: id })).toMatchObject({
      status: 'failed',
      failure: { reason: 'not-found' },
    });
    expect(await discard({ editId })).toEqual({ status: 'ok' });
    expect(await prisma.stagedResource.count()).toBe(0);
  });
});
