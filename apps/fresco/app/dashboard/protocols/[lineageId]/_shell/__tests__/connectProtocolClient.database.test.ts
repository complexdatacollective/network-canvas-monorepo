// @vitest-environment jsdom
import { AsyncLocalStorage } from 'node:async_hooks';

import { createId } from '@paralleldrive/cuid2';
import { Redacted } from 'effect';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import type { ProtocolOperation } from '@codaco/protocol-builder-core/operations/types';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import type { Readable } from '@codaco/protocol-builder/host/editorHost';
import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';
import { POST } from '~/app/api/protocol-editing/rpc/route';
import { SESSION_COOKIE_NAME } from '~/lib/auth/session';
import { prisma } from '~/lib/db';
import type { Prisma } from '~/lib/db/generated/client';
import {
  clearDrafts,
  createDraft,
  expireLease,
} from '~/lib/protocol-draft/__tests__/draftFixture';
import { confirmMigration } from '~/lib/protocol-draft/openDraft';
import { recordUpload } from '~/lib/storage/unreferencedFiles';

const { loginOf, files, captureClientEvent, captureClientException } =
  vi.hoisted(() => ({
    captureClientEvent: vi.fn(),
    captureClientException: vi.fn(),
    loginOf: { current: (): string | undefined => undefined },
    files: new Map<string, Uint8Array>(),
  }));

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  cookies: () => {
    const login = loginOf.current();
    return Promise.resolve({
      get: (name: string) =>
        name === SESSION_COOKIE_NAME && login !== undefined
          ? { value: login }
          : undefined,
    });
  },
}));
vi.mock('next/server', () => ({ after: () => undefined }));
vi.mock('~/lib/auth/twoFactorPolicy', () => ({
  requiresTwoFactorSetup: () => Promise.resolve(false),
}));
vi.mock('~/actions/protocolVersions', () => ({}));
vi.mock('~/actions/protocolEditing', () => ({
  readApiKeyOrigins: () => Promise.resolve([['key', 'testing']]),
  isProtocolDeleted: async (lineageId: string) =>
    (await prisma.protocolDraft.count({ where: { lineageId } })) === 0,
}));
vi.mock('~/lib/activityFeed', () => ({ addEvent: () => undefined }));
vi.mock('~/lib/cache', () => ({ safeUpdateTag: () => undefined }));
vi.mock('~/lib/posthog-client', () => ({
  captureClientEvent,
  captureClientException,
}));
vi.mock('~/lib/uploadAssets', () => ({
  uploadAssets: (uploads: File[]) =>
    Promise.all(
      uploads.map(async (file) => {
        const key = `stored-${file.name}`;
        files.set(key, new Uint8Array(await file.arrayBuffer()));
        return { key, name: file.name };
      }),
    ),
}));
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
    confirmAsset: () => Promise.resolve(),
    deleteAssets: () => Promise.resolve(),
    readAsset: (key) => Promise.resolve(files.get(key) ?? new Uint8Array()),
  });
});

const LINEAGE = 'study';
const COPY_ID = '00000000-0000-4000-8000-000000000002';
const logins = new AsyncLocalStorage<string>();
/** The person who is signed in where each tab is open. */
const people = new Map<string, string>();
const signedIn = new Set<string>();
const asleep = new Set<string>();
const addresses = new Set<string>();
let answering = 0;
let bodies: string[] = [];
let cleanups: (() => void)[] = [];

loginOf.current = () => logins.getStore();

const signIn = async (person: string) => {
  const expires = BigInt(Date.now() + 3_600_000);
  await prisma.session.create({
    data: {
      id: `login-${person}`,
      user_id: person,
      active_expires: expires,
      idle_expires: expires,
    },
  });
  signedIn.add(person);
};
const signOut = (person: string) =>
  prisma.session.delete({ where: { id: `login-${person}` } });

/** Opens the draft in a tab of its own, as a browser does. */
const open = async (person: string, { edits = true, slowly = false } = {}) => {
  if (!signedIn.has(person)) await signIn(person);
  vi.resetModules();
  sessionStorage.clear();
  const { tabId } = await import('~/lib/protocol-editing/tabId');
  people.set(await tabId(), person);
  const { connectProtocolClient } = await import('../connectProtocolClient');
  const onReleased = vi.fn();
  const connection = connectProtocolClient({
    userId: person,
    summary: { lineageId: LINEAGE, name: 'Study', versions: [] },
    source: 'draft',
    router: { push: vi.fn(), replace: vi.fn() },
    onReleased,
    intl: createAppIntl({ locale: 'en', messages: {} }),
  });
  const { client } = connection;
  const disconnect = connection.connect();
  await connection.loaded;
  // As in a browser: the page is there only after the draft was loaded.
  if (slowly) {
    wake();
    await vi.waitFor(() => expect(answering).toBe(0));
  }
  if (edits) client.lease.acquire();
  else client.lease.watch();
  cleanups.push(disconnect);
  const host = client.host('draft');
  return {
    ...connection,
    onReleased,
    disconnect,
    client,
    host,
    nameNow: () => host.protocol.getSnapshot().protocol.name,
    leaves: () => {
      disconnect();
      client.lease.release();
    },
  };
};

/** Makes every page that `open` opens the same tab, loaded again. */
const keepOneTab = () => {
  const id = createId();
  vi.doMock('~/lib/protocol-editing/tabId', () => ({
    tabId: () => Promise.resolve(id),
  }));
  onTestFinished(() => {
    vi.doUnmock('~/lib/protocol-editing/tabId');
  });
};

/** Makes a change that the server does, but whose answer is lost. */
const withoutAnswer = async (
  change: () => Promise<unknown>,
  beforeLoss: () => Promise<void> = () => Promise.resolve(),
  procedure: 'Undo' | 'Apply' = 'Undo',
) => {
  const connected = fetch;
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const answer = await connected(input, init);
    if (!bodies.at(-1)?.includes(`"${procedure}"`)) return answer;
    await beforeLoss();
    throw new TypeError('offline');
  });
  await change();
  vi.stubGlobal('fetch', connected);
};

/** Runs `change` while the server cannot be reached. */
const offline = async <T>(change: () => Promise<T>) => {
  const connected = fetch;
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
  try {
    return await change();
  } finally {
    vi.stubGlobal('fetch', connected);
  }
};

const until = <T>(readable: Readable<T>, holds: (value: T) => boolean) =>
  vi.waitFor(() => expect(holds(readable.getSnapshot())).toBe(true), {
    timeout: 15_000,
    interval: 20,
  });
const isStatus = (wanted: string) => (lease: Readonly<{ status: string }>) =>
  lease.status === wanted;
/** What a browser does when a computer wakes or a window comes to the front. */
const wake = () => window.dispatchEvent(new Event('focus'));

beforeEach(async () => {
  captureClientEvent.mockClear();
  captureClientException.mockClear();
  files.clear();
  people.clear();
  signedIn.clear();
  asleep.clear();
  addresses.clear();
  bodies = [];
  cleanups = [];
  await prisma.unreferencedFile.deleteMany();
  await clearDrafts();
  await createDraft(LINEAGE);
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const request = new Request(new URL(input, 'http://localhost'), init);
    addresses.add(new URL(request.url).pathname);
    const person =
      people.get(request.headers.get('x-fresco-editor-tab') ?? '') ?? '';
    if (asleep.has(person)) throw new TypeError('The computer is asleep');
    answering += 1;
    try {
      bodies.push(await request.clone().text());
      return await logins.run(`login-${person}`, () => POST(request));
    } finally {
      answering -= 1;
    }
  });
});
afterEach(() => {
  for (const cleanup of cleanups) cleanup();
  vi.unstubAllGlobals();
});

describe('a call that gets no answer', () => {
  const rename = (host: Awaited<ReturnType<typeof open>>['host'], to: string) =>
    host.edit({ type: 'setDetails', name: to });

  it('is reported once, by its kind, when the server fails', async () => {
    const { client, host } = await open('ada');
    await until(client.lease, isStatus('editing'));
    const { protocolId } = host.protocol.getSnapshot();
    const connected = fetch;
    vi.stubGlobal('fetch', () =>
      Promise.resolve(new Response('a private message', { status: 500 })),
    );
    await rename(host, 'Friends');
    await expect(
      host.adapter.rpcCall('ResourcesList', { protocolId, editId: 'edit' }),
    ).rejects.toThrow();
    vi.stubGlobal('fetch', connected);

    const sent = captureClientEvent.mock.calls.filter(([, { procedure }]) =>
      ['Apply', 'ResourcesList'].includes(procedure),
    );
    expect(sent).toEqual(
      ['Apply', 'ResourcesList'].map((procedure) => [
        'protocol_editor_call_failed',
        {
          procedure,
          error_type: 'RpcClientError',
          duration_ms: expect.any(Number),
        },
      ]),
    );
  });

  it('is reported once, with the type that the error has on the server', async () => {
    const { client, host } = await open('ada');
    await until(client.lease, isStatus('editing'));
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const broken = Object.assign(new Error('Invalid value "a private name"'), {
      name: 'PrismaClientValidationError',
    });
    const write = vi.spyOn(prisma, '$transaction').mockRejectedValue(broken);
    await rename(host, 'Friends');
    write.mockRestore();
    log.mockRestore();

    const sent = captureClientEvent.mock.calls.filter(
      ([, { procedure }]) => procedure === 'Apply',
    );
    expect(sent).toEqual([
      [
        'protocol_editor_call_failed',
        {
          procedure: 'Apply',
          error_type: 'PrismaClientValidationError',
          duration_ms: expect.any(Number),
        },
      ],
    ]);
  });

  it('is not also reported as an exception, which has the message', async () => {
    const { client, host } = await open('ada');
    await until(client.lease, isStatus('editing'));
    await rename(host, 'Friends');
    await until(host.history.state, ({ canUndo }) => canUndo);
    const connected = fetch;
    vi.stubGlobal('fetch', () =>
      Promise.resolve(new Response('a private message', { status: 500 })),
    );
    expect(await host.history.undo()).toMatchObject({ applied: false });
    expect(await client.lease.startNow()).toMatchObject({ data: null });
    vi.stubGlobal('fetch', connected);

    const procedures = captureClientEvent.mock.calls.map(
      ([, { procedure }]) => procedure,
    );
    expect(procedures).toEqual(
      expect.arrayContaining(['Undo', 'AcquireLease']),
    );
    expect(captureClientException).not.toHaveBeenCalled();

    host.reportError(new Error('Something else'), 'copyKeptStage');
    expect(captureClientException).toHaveBeenCalledOnce();
  });

  it('is not reported when the person is offline', async () => {
    const { client, host } = await open('ada');
    await until(client.lease, isStatus('editing'));
    await offline(async () => {
      let listings = 0;
      vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
        const request = new Request(new URL(input, 'http://localhost'), init);
        if ((await request.text()).includes('ResourcesList')) listings += 1;
        throw new TypeError('offline');
      });
      // The page asks for the resources again only when the failure of the
      // call before was handled.
      await vi.waitFor(() => {
        cleanups.push(host.resources.missing.subscribe(() => undefined));
        expect(listings).toBeGreaterThan(1);
      });
      expect(await rename(host, 'Friends')).toMatchObject({ status: 'failed' });
      expect(await host.history.undo()).toMatchObject({ applied: false });
    });
    expect(captureClientEvent).not.toHaveBeenCalled();
    expect(captureClientException).not.toHaveBeenCalled();
  });
});

describe('one person who edits', () => {
  it('has a change, an undo and a redo on the page before each one resolves', async () => {
    const { client, host, nameNow } = await open('ada');
    await until(client.lease, isStatus('editing'));
    expect(host.protocol.getSnapshot().access.state).toBe('editing');

    const saving = host.edit({ type: 'setDetails', name: 'Friends' });
    expect(client.saves.getSnapshot()).toBe('saving');
    expect(await saving).toMatchObject({
      status: 'saved',
      protocol: { name: 'Friends' },
    });
    expect(nameNow()).toBe('Friends');
    expect(await client.saves.settled()).toBe(true);
    await until(host.history.state, ({ canUndo }) => canUndo);

    expect(await host.history.undo()).toEqual({
      applied: true,
      movedTo: { page: 'details' },
    });
    expect(nameNow()).toBe('Study');
    await until(host.history.state, ({ canRedo }) => canRedo);

    expect(await host.history.redo()).toMatchObject({ applied: true });
    expect(nameNow()).toBe('Friends');
  });

  it('says why an operation is refused and changes nothing', async () => {
    const { client, host, nameNow } = await open('ada');
    await until(client.lease, isStatus('editing'));
    expect(await host.edit({ type: 'setDetails', name: '' })).toMatchObject({
      status: 'refused',
      refusal: { kind: 'invalidDetails' },
    });
    expect(nameNow()).toBe('Study');
    expect(client.saves.getSnapshot()).toBe('saved');
  });

  it('keeps a change that got no answer, and saves it when asked again', async () => {
    const { client, host, nameNow } = await open('ada');
    await until(client.lease, isStatus('editing'));
    const connected = fetch;
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    const states: unknown[] = [];
    client.saves.subscribe(() => states.push(client.saves.getSnapshot()));
    const editing = host.edit({ type: 'setDetails', name: 'Friends' });
    expect(await client.saves.settled()).toBe(false);
    expect(await editing).toMatchObject({ status: 'failed', retryable: true });
    expect(states).not.toContain('saved');

    vi.stubGlobal('fetch', connected);
    const failed = client.saves.getSnapshot();
    if (typeof failed === 'string') throw new Error('The change was saved');
    failed.retry();
    expect(await client.saves.settled()).toBe(true);
    expect(nameNow()).toBe('Friends');
  });

  it('saves a change that got no answer before a newer one', async () => {
    const { client, host, nameNow, lost } = await open('ada');
    await until(client.lease, isStatus('editing'));
    const details = () => {
      const { name, description } = host.protocol.getSnapshot().protocol;
      return { name, description };
    };
    await offline(() =>
      host.edit({
        type: 'setDetails',
        name: 'Older',
        description: 'Only in the older change',
      }),
    );
    const failed = client.saves.getSnapshot();
    if (typeof failed === 'string') throw new Error('The change was saved');

    expect(
      await host.edit({ type: 'setDetails', name: 'Newer' }),
    ).toMatchObject({ status: 'saved' });
    expect(client.saves.getSnapshot()).toBe('saved');
    expect(details()).toEqual({
      name: 'Newer',
      description: 'Only in the older change',
    });

    // The button may still be on the screen when it is pressed.
    failed.retry();
    expect(await client.saves.settled()).toBe(true);
    expect(nameNow()).toBe('Newer');
    expect(lost.getSnapshot()).toBe(false);
  });

  it('can undo a change after the tab was loaded again, however slowly', async () => {
    keepOneTab();
    const before = await open('ada');
    await until(before.client.lease, isStatus('editing'));
    await before.host.edit({ type: 'setDetails', name: 'One' });
    before.disconnect();

    const { client, host, nameNow } = await open('ada', { slowly: true });
    await until(client.lease, isStatus('editing'));
    await vi.waitFor(() =>
      expect(host.history.state.getSnapshot().canUndo).toBe(true),
    );
    await host.history.undo();
    expect(nameNow()).toBe('Study');
  });

  it('undoes one step when the answer to the first press was lost', async () => {
    const { client, host, nameNow } = await open('ada');
    await until(client.lease, isStatus('editing'));
    for (const name of ['One', 'Two', 'Three']) {
      await host.edit({ type: 'setDetails', name });
    }
    await withoutAnswer(() => host.history.undo());
    await host.history.undo();
    expect(nameNow()).toBe('Two');
    await host.history.undo();
    expect(nameNow()).toBe('One');
  });

  it('undoes a second step when the page already shows the first one, whose answer was lost', async () => {
    const { client, host, nameNow } = await open('ada');
    await until(client.lease, isStatus('editing'));
    for (const name of ['One', 'Two', 'Three']) {
      await host.edit({ type: 'setDetails', name });
    }
    await withoutAnswer(() => host.history.undo());
    wake();
    await vi.waitFor(() => expect(nameNow()).toBe('Two'));
    await host.history.undo();
    expect(nameNow()).toBe('One');
  });

  it('does so too when the page shows the step before the answer is lost', async () => {
    const { client, host, nameNow } = await open('ada');
    await until(client.lease, isStatus('editing'));
    for (const name of ['One', 'Two', 'Three']) {
      await host.edit({ type: 'setDetails', name });
    }
    await withoutAnswer(
      () => host.history.undo(),
      async () => {
        wake();
        await vi.waitFor(() => expect(nameNow()).toBe('Two'));
      },
    );
    await host.history.undo();
    expect(nameNow()).toBe('One');
  });

  it('makes a new undo after another change, though an earlier one got no answer', async () => {
    const { client, host, nameNow } = await open('ada');
    await until(client.lease, isStatus('editing'));
    for (const name of ['One', 'Two']) {
      await host.edit({ type: 'setDetails', name });
    }
    await withoutAnswer(() => host.history.undo());
    await host.edit({ type: 'setDetails', name: 'Three' });
    await host.history.undo();
    expect(nameNow()).toBe('One');
  });

  it('keeps the order of changes that were made together while offline', async () => {
    const { client, host, nameNow } = await open('ada');
    await until(client.lease, isStatus('editing'));
    await offline(() =>
      Promise.all(
        ['First', 'Second', 'Third'].map((name) =>
          host.edit({ type: 'setDetails', name }),
        ),
      ),
    );
    const failed = client.saves.getSnapshot();
    if (typeof failed === 'string') throw new Error('The changes were saved');
    failed.retry();
    expect(await client.saves.settled()).toBe(true);
    expect(nameNow()).toBe('Third');
    for (const name of ['Second', 'First', 'Study']) {
      await host.history.undo();
      expect(nameNow()).toBe(name);
    }
  });

  it.each<[string, (stageIds: readonly string[]) => ProtocolOperation]>([
    [
      'a move of a stage',
      ([stageId = '']) => ({ type: 'moveStage', stageId, beforeStageId: null }),
    ],
    [
      'a copy of a stage',
      ([stageId = '']) => ({
        type: 'duplicateStage',
        stageId,
        newStageId: COPY_ID,
        label: 'Copy',
      }),
    ],
    ['reviews', () => ({ type: 'enableProtocolReview' })],
    ['a new language', () => ({ type: 'addLocales', locales: ['fr'] })],
  ])(
    'never makes %s after the person was told that it failed',
    async (_, operationFor) => {
      const { client, host, lost, nameNow } = await open('ada');
      await until(client.lease, isStatus('editing'));
      await host.edit({
        type: 'duplicateStage',
        stageId: host.protocol.getSnapshot().protocol.stages[0]?.id ?? '',
        newStageId: '00000000-0000-4000-8000-000000000001',
        label: 'Second',
      });
      const before = host.protocol.getSnapshot().protocol;
      const operation = operationFor(before.stages.map(({ id }) => id));

      const editing = offline(() => host.edit(operation));
      const settled = client.saves.settled();
      expect(await editing).toEqual({ status: 'failed', retryable: true });
      // What waits for the change must not go on as if it had been made.
      expect(await settled).toBe(false);
      expect(client.saves.getSnapshot()).toBe('saved');
      expect(lost.getSnapshot()).toBe(false);

      await host.edit({ type: 'setDetails', name: 'Friends' });
      expect(nameNow()).toBe('Friends');
      expect(host.protocol.getSnapshot().protocol).toEqual({
        ...before,
        name: 'Friends',
      });
      expect(await client.saves.settled()).toBe(true);
    },
  );

  it('shows a change that the server made although its answer was lost, and can undo it', async () => {
    const { client, host } = await open('ada');
    await until(client.lease, isStatus('editing'));
    const isReviewed = () =>
      host.protocol.getSnapshot().protocol.experiments?.protocolReview;
    expect(isReviewed()).toBeUndefined();
    await withoutAnswer(
      () => host.edit({ type: 'enableProtocolReview' }),
      undefined,
      'Apply',
    );
    wake();
    await vi.waitFor(() => expect(isReviewed()).toBeDefined());
    await until(host.history.state, ({ canUndo }) => canUndo);
  });

  it('does not send a typed value again after the person took it back', async () => {
    const { client, host, nameNow } = await open('ada');
    await until(client.lease, isStatus('editing'));
    const outcome = await offline(() =>
      host.edit({ type: 'setDetails', name: 'Taken back' }),
    );
    if (outcome.status !== 'failed') throw new Error('The change was saved');
    expect(client.saves.getSnapshot()).not.toBe('saved');
    outcome.withdraw?.();
    expect(client.saves.getSnapshot()).toBe('saved');
    await host.edit({ type: 'setDetails', description: 'Another change' });
    expect(nameNow()).toBe('Study');
    await host.history.undo();
    expect(host.protocol.getSnapshot().protocol.description).toBeUndefined();
    expect(nameNow()).toBe('Study');
  });

  it('says that a change is lost when it is refused at the next attempt', async () => {
    const { client, host, lost } = await open('ada');
    await until(client.lease, isStatus('editing'));
    await offline(() => host.edit({ type: 'setDetails', name: '' }));
    const failed = client.saves.getSnapshot();
    if (typeof failed === 'string') throw new Error('The change was saved');
    expect(lost.getSnapshot()).toBe(false);
    failed.retry();
    expect(await client.saves.settled()).toBe(false);
    expect(lost.getSnapshot()).toBe(true);
  });
});

describe('discarding the draft', () => {
  const publish = (schemaVersion: number, stages: Prisma.InputJsonArray) =>
    prisma.protocol.create({
      data: {
        id: LINEAGE,
        hash: 'version-1',
        name: 'Published',
        schemaVersion,
        lastModified: new Date(),
        stages,
        codebook: {},
      },
    });
  const discard = async () => {
    const tab = await open('ada');
    const { client, host } = tab;
    await until(client.lease, isStatus('editing'));
    await host.edit({ type: 'setDetails', name: 'Friends' });
    const outcome = await logins.run('login-ada', client.versions.discard);
    return { ...tab, outcome };
  };

  it('shows the live version when Fresco can edit it', async () => {
    await publish(CURRENT_SCHEMA_VERSION, [
      {
        id: '00000000-0000-4000-8000-000000000001',
        type: 'FinishSession',
        mode: 'confirmation',
        label: 'Finish',
        content: { en: 'Finish the interview' },
        finishedContent: { en: 'Thank you' },
        outcome: 'completed',
      },
    ]);
    const { outcome, nameNow } = await discard();
    expect(outcome).toEqual({ data: 'discarded', error: null });
    expect(nameNow()).toBe('Published');
  });

  it('ends when no draft remains, because the live version has an older schema', async () => {
    await publish(8, []);
    const { client, outcome } = await discard();
    expect(outcome).toEqual({ data: 'discarded', error: null });
    expect(
      await prisma.protocolDraft.count({ where: { lineageId: LINEAGE } }),
    ).toBe(1);
    expect(client.lease.getSnapshot().status).toBe('editing');

    // The page no longer asks for a draft that is not stored.
    await vi.waitFor(() => expect(answering).toBe(0));
    bodies = [];
    wake();
    await vi.waitFor(() => expect(bodies.join()).toContain('RenewLease'));
    expect(bodies.join()).not.toContain('WatchProtocol');
  });

  it('tells the other tabs when no draft remains, and keeps the draft for a copy', async () => {
    await publish(8, []);
    const { client, nameNow } = await open('ben');
    await until(client.lease, isStatus('editing'));
    client.lease.release();
    await until(client.lease, isStatus('free'));
    const ada = await discard();
    expect(ada.outcome).toEqual({ data: 'discarded', error: null });
    wake();
    await until(client.lease, isStatus('discarded'));
    expect(nameNow()).toBe('Study');
    client.lease.acquire();
    expect(await client.lease.request()).toMatchObject({ error: null });
    expect(client.lease.getSnapshot().status).toBe('discarded');
    expect(ada.client.lease.getSnapshot().status).toBe('editing');
  });

  it('ends in every tab, and a new connection has the draft that is made later', async () => {
    await publish(8, []);
    const ben = await open('ben');
    await until(ben.client.lease, isStatus('editing'));
    ben.leaves();
    await until(ben.client.lease, isStatus('free'));
    cleanups.push(ben.connect());
    const ada = await discard();
    wake();
    await vi.waitFor(() => expect(ben.hasEnded()).toBe(true));
    expect(ada.hasEnded()).toBe(true);
    ada.disconnect();
    bodies = [];
    ada.client.lease.acquire();
    ada.client.lease.release();
    await Promise.resolve();
    // Calls about the lease are sent in turn, so an earlier one is sent by now.
    await ada.client.lease.request();
    expect(bodies.join()).toContain('RequestLease');
    expect(bodies.join()).not.toMatch(/AcquireLease|ReleaseLease/);
    await expireLease(LINEAGE);

    expect(
      await confirmMigration({ lineageId: LINEAGE, authoringLocale: 'en' }),
    ).toEqual({ status: 'open' });
    for (const person of ['ada', 'ben']) {
      const again = await open(person);
      await until(again.client.lease, isStatus('editing'));
      expect(again.nameNow()).toBe('Published');
      expect(again.hasEnded()).toBe(false);
      again.leaves();
      await until(again.client.lease, isStatus('free'));
    }
  });

  it('leads to the protocol when no draft is stored', async () => {
    await publish(8, []);
    await discard();
    await expect(open('ben')).rejects.toMatchObject({
      digest: expect.stringMatching(
        /^NEXT_REDIRECT;.*;\/dashboard\/protocols\/study;/,
      ),
    });
  });

  it('does not say that somebody deleted a protocol that this tab deleted', async () => {
    const { client, outcome } = await discard();
    expect(outcome).toEqual({ data: 'deleted', error: null });
    const before = bodies.length;
    wake();
    await vi.waitFor(() =>
      expect(bodies.slice(before).join()).toContain('WatchProtocol'),
    );
    await vi.waitFor(() => expect(answering).toBe(0));
    expect(client.lease.getSnapshot().status).not.toBe('deleted');
  });
});

describe('two people', () => {
  it('shows the second person what the first one saves, and nothing to write with', async () => {
    const ada = await open('ada');
    await until(ada.client.lease, isStatus('editing'));
    const ben = await open('ben');
    await until(ben.client.lease, isStatus('following'));
    expect(ben.client.lease.getSnapshot()).toMatchObject({
      editor: { username: 'ada' },
      tab: 'other-user',
    });
    expect(ben.host.protocol.getSnapshot().access).toMatchObject({
      state: 'readOnly',
      reason: { kind: 'person' },
    });
    expect(
      await ben.host.edit({ type: 'setDetails', name: 'Mine' }),
    ).toMatchObject({ status: 'readOnly' });

    await ada.host.edit({ type: 'setDetails', name: 'Friends' });
    wake();
    await vi.waitFor(() => expect(ben.nameNow()).toBe('Friends'));
  });

  it('offers to start editing only while nobody edits', async () => {
    const ada = await open('ada');
    await until(ada.client.lease, isStatus('editing'));
    const ben = await open('ben');
    await until(ben.client.lease, isStatus('following'));
    expect(ben.host.protocol.getSnapshot().access).not.toHaveProperty(
      'startEditing',
    );

    expect(ada.onReleased).not.toHaveBeenCalled();
    ada.leaves();
    await until(ben.client.lease, isStatus('free'));
    await vi.waitFor(() => expect(ada.onReleased).toHaveBeenCalledOnce());
    const access = ben.host.protocol.getSnapshot().access;
    if (access.state !== 'readOnly') throw new Error('Ben may already edit');
    access.startEditing?.();

    await until(ben.client.lease, isStatus('editing'));
    expect(ben.host.protocol.getSnapshot().access.state).toBe('editing');
  });

  it('does not make a person who only looks at the draft its editor', async () => {
    const leases = () => prisma.protocolEditLease.findMany();
    const ben = await open('ben', { edits: false });
    await until(ben.client.lease, isStatus('free'));
    ben.leaves();
    await vi.waitFor(() => expect(answering).toBe(0));
    expect(await leases()).toEqual([]);

    const ada = await open('ada');
    await until(ada.client.lease, isStatus('editing'));
    const again = await open('ben', { edits: false });
    await until(again.client.lease, isStatus('following'));
    ada.leaves();
    await until(again.client.lease, isStatus('free'));
    wake();
    await vi.waitFor(() => expect(answering).toBe(0));
    // Nobody has had it since: the number is still that of Ada's lease.
    expect(await leases()).toMatchObject([{ userId: null, fence: 1n }]);
  });

  it('gives back what a tab still has from before, when it only shows the draft now', async () => {
    keepOneTab();
    const before = await open('ada');
    await until(before.client.lease, isStatus('editing'));
    before.disconnect();
    const after = await open('ada', { edits: false });
    await until(after.client.lease, isStatus('free'));
    expect(await prisma.protocolEditLease.findMany()).toMatchObject([
      { userId: null, fence: 1n },
    ]);
  });

  it('gives a second tab of the same person nothing to write with', async () => {
    const first = await open('ada');
    await until(first.client.lease, isStatus('editing'));
    const second = await open('ada');
    await until(second.client.lease, isStatus('following'));
    expect(second.client.lease.getSnapshot()).toMatchObject({
      tab: 'own-other-tab',
    });
    await first.host.edit({ type: 'setDetails', name: 'Friends' });
    const named: string[] = [];
    second.client.lease.subscribe(() => {
      if (second.client.lease.getSnapshot().status === 'editing') {
        named.push(second.nameNow());
      }
    });
    expect(await second.client.lease.startNow()).toEqual({
      data: null,
      error: null,
    });
    // It can write only when it has what the first tab saved.
    expect(named).toEqual(['Friends']);
    wake();
    await until(first.client.lease, isStatus('following'));
  });

  it('hands the draft over with every saved change', async () => {
    const ada = await open('ada');
    await until(ada.client.lease, isStatus('editing'));
    const ben = await open('ben');
    await until(ben.client.lease, isStatus('following'));
    await ada.host.edit({ type: 'setDetails', name: 'Friends' });

    expect(await ben.client.lease.startNow()).toMatchObject({
      error: 'You cannot start editing now, because ada is active again.',
    });
    expect(await ben.client.lease.request()).toEqual({
      data: null,
      error: null,
    });
    wake();
    await vi.waitFor(() =>
      expect(ada.client.lease.getSnapshot()).toMatchObject({
        request: { person: { username: 'ben' } },
      }),
    );
    const asked = ada.client.lease.getSnapshot();
    if (asked.status !== 'editing' || asked.request === null) {
      throw new Error('Nobody asks');
    }
    const { request } = asked;
    await ada.client.lease.answer(
      { ...request, requestedAt: new Date(0).toISOString() },
      true,
    );
    expect(ada.client.lease.getSnapshot().status).toBe('editing');
    await ada.client.lease.answer(request, true);
    expect(ada.client.lease.getSnapshot().status).toBe('following');

    wake();
    await until(ben.client.lease, isStatus('editing'));
    expect(ben.nameNow()).toBe('Friends');
    expect(
      await ben.host.edit({ type: 'setDetails', name: 'Family' }),
    ).toMatchObject({ status: 'saved' });
  });

  it('writes nothing that was made from the old draft while a new lease begins', async () => {
    const { client, host, nameNow } = await open('ada');
    await until(client.lease, isStatus('editing'));
    const connected = fetch;
    const holding = Promise.withResolvers<void>();
    const caughtUp = Promise.withResolvers<void>();
    // A renewal that is still being answered would bring the new lease too soon.
    await vi.waitFor(() => expect(answering).toBe(0));
    // The lease of this tab ends, and the same tab gets another one.
    await prisma.protocolEditLease.updateMany({
      where: { lineageId: LINEAGE },
      data: { fence: { increment: 1 } },
    });
    let isAcquired = false;
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      const body = await new Request('http://localhost', init).clone().text();
      if (body.includes('"AcquireLease"')) {
        const answer = await connected(input, init);
        isAcquired = true;
        return answer;
      }
      if (isAcquired && body.includes('"WatchProtocol"')) {
        holding.resolve();
        await caughtUp.promise;
      }
      return connected(input, init);
    });
    client.lease.acquire();
    await holding.promise;
    const before = bodies.length;
    const editing = host.edit({ type: 'setDetails', name: 'From before' });
    caughtUp.resolve();
    expect(await editing).toMatchObject({ status: 'readOnly' });
    expect(bodies.slice(before).join()).not.toContain('"Apply"');
    expect(nameNow()).toBe('Study');
  });

  it('says that the protocol was deleted, and keeps the draft for a copy', async () => {
    const { client, host, nameNow } = await open('ada');
    await until(client.lease, isStatus('editing'));
    await host.edit({ type: 'setDetails', name: 'Friends' });
    await prisma.protocolDraft.delete({ where: { lineageId: LINEAGE } });
    wake();
    await until(client.lease, isStatus('deleted'));
    expect(nameNow()).toBe('Friends');
    expect(await host.edit({ type: 'setDetails', name: 'Mine' })).toMatchObject(
      { status: 'readOnly' },
    );
    wake();
    client.lease.acquire();
    await client.lease.request();
    expect(client.lease.getSnapshot().status).toBe('deleted');
  });

  it('never overwrites what somebody saved while a computer was asleep', async () => {
    const ada = await open('ada');
    await until(ada.client.lease, isStatus('editing'));
    const [stage] = ada.host.protocol.getSnapshot().protocol.stages;
    if (stage === undefined) throw new Error('There is no stage');
    const section = {
      protocolId: LINEAGE,
      sectionId: sectionId({ kind: 'stage', stageId: stage.id }),
    };
    const opened = await ada.host.adapter.rpcCall('AcquireLock', section);
    expect(opened.lock).toBe('held');
    const submit = (label: string) =>
      ada.host.adapter.rpcCall('Submit', {
        ...section,
        requestId: `submit-${label}`,
        revision: opened.revision,
        document: Redacted.make({
          ...Redacted.value(opened.document),
          label,
        }),
      });

    asleep.add('ada');
    await vi.waitFor(() => expect(answering).toBe(0));
    await expireLease(LINEAGE);
    const ben = await open('ben');
    await until(ben.client.lease, isStatus('editing'));
    await ben.host.adapter.rpcCall('AcquireLock', section);
    await ben.host.adapter.rpcCall('Submit', {
      ...section,
      requestId: 'submit-ben',
      revision: opened.revision,
      document: Redacted.make({
        ...Redacted.value(opened.document),
        label: 'Written by Ben',
      }),
    });

    // The first computer wakes, and still believes that it has the lease.
    asleep.delete('ada');
    expect(ada.client.lease.getSnapshot().status).toBe('editing');
    // The editor keeps the text of a stage that is refused like this.
    await expect(submit('stale')).rejects.toMatchObject({
      _tag: 'SectionsLocked',
      blocked: [{ holder: { userId: 'ben' } }],
    });
    await until(ada.client.lease, isStatus('following'));

    // It gets the right again, but its open stage is older than the draft.
    ben.leaves();
    await vi.waitFor(
      () => {
        wake();
        expect(ada.client.lease.getSnapshot().status).toBe('free');
      },
      { timeout: 15_000, interval: 100 },
    );
    ada.client.lease.acquire();
    await until(ada.client.lease, isStatus('editing'));
    await expect(submit('older')).rejects.toMatchObject({
      _tag: 'SectionsLocked',
    });
    expect(ada.host.protocol.getSnapshot().protocol.stages[0]?.label).toBe(
      'Written by Ben',
    );

    // A stage that is opened again can be saved.
    await ada.host.adapter.rpcCall('ReleaseLock', section);
    await ada.host.adapter.rpcCall('AcquireLock', section);
    await submit('Written by Ada');
    expect(ada.host.protocol.getSnapshot().protocol.stages[0]?.label).toBe(
      'Written by Ada',
    );
  });
});

describe('a change without an answer when the lease ends', () => {
  it('says that the change is lost until the person dismisses it', async () => {
    const { client, host, nameNow, lost } = await open('ada');
    await until(client.lease, isStatus('editing'));
    await offline(() => host.edit({ type: 'setDetails', name: 'Friends' }));
    expect(lost.getSnapshot()).toBe(false);
    await vi.waitFor(() => expect(answering).toBe(0));
    await expireLease(LINEAGE);
    wake();
    await until(client.lease, isStatus('free'));

    expect(lost.getSnapshot()).toBe(true);
    expect(nameNow()).toBe('Study');

    // It stays after the person edits again, and the change is not sent.
    client.lease.acquire();
    await until(client.lease, isStatus('editing'));
    await host.edit({ type: 'setDetails', description: 'Later' });
    expect(nameNow()).toBe('Study');
    expect(lost.getSnapshot()).toBe(true);
    lost.dismiss();
    expect(lost.getSnapshot()).toBe(false);
  });

  it('says so when the lease ends before the change fails', async () => {
    const { client, host, lost } = await open('ada');
    await until(client.lease, isStatus('editing'));
    const connected = fetch;
    let fail = () => undefined as void;
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      const body = await new Request('http://localhost', init).clone().text();
      if (!body.includes('"Apply"')) return connected(input, init);
      return new Promise((_, reject) => {
        fail = () => reject(new TypeError('offline'));
      });
    });
    const editing = host.edit({ type: 'setDetails', name: 'Friends' });
    const settled = client.saves.settled();
    await expireLease(LINEAGE);
    wake();
    await until(client.lease, isStatus('free'));
    fail();
    expect(await editing).toEqual({ status: 'failed', retryable: true });
    expect(await settled).toBe(false);
    expect(client.saves.getSnapshot()).toBe('saved');
    expect(lost.getSnapshot()).toBe(true);
  });
});

describe('the connection', () => {
  it('calls the address that Next.js does not redirect', async () => {
    await open('ada');
    expect(Array.from(addresses)).toEqual(['/api/protocol-editing/rpc']);
  });

  it('says once that the person is signed out, and goes on after they sign in', async () => {
    const { signedOut, client, host, nameNow } = await open('ada');
    await until(client.lease, isStatus('editing'));
    const states: boolean[] = [];
    signedOut.subscribe(() => states.push(signedOut.getSnapshot()));

    await signOut('ada');
    for (let polls = 0; polls < 3; polls += 1) {
      const before = bodies.length;
      wake();
      await vi.waitFor(() => expect(bodies.length).toBeGreaterThan(before));
      await until(signedOut, Boolean);
    }
    expect(await host.edit({ type: 'setDetails', name: 'Kept' })).toMatchObject(
      { status: 'failed', retryable: true },
    );
    expect(states).toEqual([true]);
    expect(nameNow()).toBe('Study');

    await signIn('ada');
    const failed = client.saves.getSnapshot();
    if (typeof failed === 'string') throw new Error('The change was saved');
    failed.retry();
    expect(await client.saves.settled()).toBe(true);
    expect(states).toEqual([true, false]);
    expect(nameNow()).toBe('Kept');
  });

  it('sends the contents of a file to the storage and not through the server', async () => {
    const { client, host } = await open('ada');
    await until(client.lease, isStatus('editing'));
    const contents = 'name\nthe-contents-of-the-file';
    const bytes = Uint8Array.from(Buffer.from(contents));
    for (const name of ['people.csv', 'more.csv']) {
      await recordUpload([`stored-${name}`]);
    }

    const unsubscribe = host.resources.missing.subscribe(() => undefined);
    const outcome = await host.resources.importFile({
      file: new File([contents], 'people.csv', { type: 'text/csv' }),
    });
    expect(outcome).toMatchObject({ status: 'imported' });
    expect(files.get('stored-people.csv')).toEqual(bytes);
    const { assetManifest = {} } = host.protocol.getSnapshot().protocol;
    expect(Object.values(assetManifest)).toMatchObject([
      { name: 'people.csv', type: 'network' },
    ]);
    await until(host.resources.apiKeyOrigins, (origins) => origins.has('key'));
    expect(host.resources.missing.getSnapshot().size).toBe(0);
    unsubscribe();

    expect(
      await host.adapter.rpcCall('ResourcesStage', {
        protocolId: LINEAGE,
        editId: 'edit-1',
        requestId: 'stage-1',
        request: {
          kind: 'content',
          contentKind: 'network',
          name: Redacted.make('more'),
          source: Redacted.make('more.csv'),
          contentType: 'text/csv',
          bytes: Redacted.make(bytes),
        },
      }),
    ).toMatchObject({ status: 'ok' });
    expect(files.get('stored-more.csv')).toEqual(bytes);

    const sent = bodies.join('\n');
    expect(sent).toContain('StageUpload');
    expect(sent).not.toContain('the-contents-of-the-file');
    expect(sent).not.toContain(btoa(contents).slice(8, 24));
  });
});
