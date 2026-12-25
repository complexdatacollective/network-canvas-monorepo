import { Effect, Layer } from 'effect';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import type { SectionWrite } from '@codaco/protocol-builder-core/planning/types';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  ASSETS_SECTION,
  SETTINGS_SECTION,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import type { ProtocolSectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  type CurrentProtocol,
  hashProtocol,
} from '@codaco/protocol-validation';
import { prisma } from '~/lib/db';
import { insertVersion } from '~/lib/protocol/insertVersion';
import { resolveLiveVersion } from '~/lib/protocol/liveVersion';
import { readVersionDocument } from '~/lib/protocol/versionDocument';
import { AssetStorageError } from '~/lib/storage/errors';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

import { applyToDraft, readDraft, undoDraft, undoState } from '../draftStore';
import { acquireLease } from '../lease';
import { createProtocol, openDraft } from '../openDraft';
import { publishDraft, reviewDraft } from '../publish';
import type { Editor, Person } from '../types';
import { ada, ben, clearDrafts, expireLease } from './draftFixture';

vi.mock('server-only', () => ({}));

const { readFromStorage } = vi.hoisted(() => ({
  readFromStorage: vi.fn<(key: string) => Promise<Uint8Array>>(),
}));

vi.mock('~/lib/storage/layers/StorageLayer', () => ({
  getStorageLayer: () =>
    Promise.resolve(
      Layer.succeed(AssetStorage, {
        generatePresignedUploadUrls: () => Effect.die('not used'),
        writeAsset: () => Effect.die('not used'),
        deleteAssets: () => Effect.die('not used'),
        copyAsset: () => Effect.die('not used'),
        confirmAsset: (key) =>
          Effect.tryPromise({
            try: () => readFromStorage(key),
            catch: (cause) =>
              new AssetStorageError({ cause, userMessage: 'Failed' }),
          }).pipe(Effect.asVoid),
        readAsset: (key) =>
          Effect.tryPromise({
            try: () => readFromStorage(key),
            catch: (cause) =>
              new AssetStorageError({ cause, userMessage: 'Failed' }),
          }),
      }),
    ),
}));

const edit = async (
  lineageId: string,
  person: Person = ada,
): Promise<Editor> => {
  const lease = await acquireLease(lineageId, person, { takeOver: false });
  if (lease.status !== 'acquired') throw new Error(lease.status);
  return lease.editor;
};

const sequenceOf = async (lineageId: string) => {
  const draft = await readDraft(lineageId);
  if (!draft) throw new Error('No draft');
  return draft.sequence;
};

let requests = 0;

const write = (
  lineageId: string,
  editor: Editor,
  section: ProtocolSectionId,
  changes: SectionDoc,
  assets?: string[],
) =>
  applyToDraft({
    lineageId,
    editor,
    operation: 'submit',
    requestId: `write ${(requests += 1)}`,
    plan: ({ sections }) => {
      const after: SectionWrite = [
        section,
        { ...sections[section]?.document, ...changes },
      ];
      return { status: 'ok', writes: [after], assets };
    },
  });

const describeAs = (lineageId: string, editor: Editor, description: string) =>
  write(lineageId, editor, SETTINGS_SECTION, { description });

const publish = async (
  lineageId: string,
  editor: Editor,
  requestId = 'publish',
  note?: string,
) =>
  publishDraft({
    lineageId,
    editor,
    requestId,
    note,
    reviewedSequence: await sequenceOf(lineageId),
  });

const versionsOf = (lineageId: string) =>
  prisma.protocol.findMany({
    where: { lineageId },
    orderBy: { versionNumber: 'asc' },
    include: { assets: { orderBy: { key: 'asc' } } },
  });

const newProtocol = async () => {
  const { lineageId } = await createProtocol({
    document: createEmptyProtocol({ name: 'Study' }),
  });
  return { lineageId, editor: await edit(lineageId) };
};

const storeVersion = (
  protocol: CurrentProtocol,
  version: { id: string; lineageId: string; versionNumber: number },
) =>
  prisma.$transaction((tx) =>
    insertVersion(tx, {
      ...version,
      protocol,
      name: protocol.name,
      hash: hashProtocol(protocol),
      lastModified: new Date('2026-01-01'),
      publishedById: 'ada',
      assets: [],
    }),
  );

/** A row as a server without versions stores it, and an interview of it. */
const storeOldRow = async (codebook: CurrentProtocol['codebook'] = {}) => {
  const id = `old-${(requests += 1)}`;
  await storeVersion(
    { ...createEmptyProtocol({ name: 'Old' }), codebook },
    { id, lineageId: id, versionNumber: 1 },
  );
  await prisma.protocol.update({
    where: { id },
    data: {
      importedAt: new Date('2026-01-02'),
      lineageId: null,
      versionNumber: null,
      publishedAt: null,
      publishedById: null,
      liveSince: null,
      interviews: {
        create: {
          network: {},
          participant: { create: { identifier: `p${requests}` } },
        },
      },
    },
  });
  return id;
};

beforeEach(async () => {
  await prisma.interview.deleteMany();
  await clearDrafts();
  readFromStorage.mockReset();
  readFromStorage.mockRejectedValue(new Error('No file'));
});

describe('publishing', () => {
  it('makes the first version, which has the id of the protocol and is live', async () => {
    const { lineageId, editor } = await newProtocol();

    expect(await publish(lineageId, editor, 'one', 'The first')).toEqual({
      status: 'published',
      versionId: lineageId,
      versionNumber: 1,
      name: 'Study',
    });

    const [version] = await versionsOf(lineageId);
    expect(version).toMatchObject({
      id: lineageId,
      versionNumber: 1,
      name: 'Study',
      ownName: 'Study',
      schemaVersion: 9,
      assetManifest: {},
      publishedById: 'ada',
      versionNote: 'The first',
    });
    const read = await readVersionDocument(lineageId);
    expect(read.status === 'ok' && hashProtocol(read.document)).toBe(
      version?.hash,
    );
    expect(Math.abs(Date.now() - Number(version?.liveSince))).toBeLessThan(
      60_000,
    );
    const draft = await readDraft(lineageId);
    expect(draft).toMatchObject({ sequence: 1n, cleanSequence: 1n });
    expect(draft?.baseVersionId).toBe(lineageId);
  });

  it('gives the version again when the answer to the request was lost', async () => {
    const { lineageId, editor } = await newProtocol();
    const request = {
      lineageId,
      editor,
      requestId: 'one',
      reviewedSequence: await sequenceOf(lineageId),
    };
    const first = await publishDraft(request);
    const repeated = {
      status: 'repeated',
      versionId: lineageId,
      versionNumber: 1,
    };

    expect(first.status).toBe('published');
    expect(await publishDraft(request)).toEqual(repeated);

    // Also after more changes, and after somebody else started to edit.
    await describeAs(lineageId, editor, 'More');
    await expireLease(lineageId);
    await edit(lineageId, ben);
    expect(await publishDraft(request)).toEqual(repeated);
    expect(await versionsOf(lineageId)).toHaveLength(1);
  });

  it('makes one version of a request that arrives three times at once', async () => {
    const { lineageId, editor } = await newProtocol();
    const answers = await Promise.all(
      [1, 2, 3].map(() => publish(lineageId, editor, 'same')),
    );

    expect(answers.map(({ status }) => status).toSorted()).toEqual([
      'published',
      'repeated',
      'repeated',
    ]);
    for (const answer of answers) {
      expect(answer).toMatchObject({ versionId: lineageId, versionNumber: 1 });
    }
    expect(await versionsOf(lineageId)).toHaveLength(1);
  });

  it('makes one version of two different requests at once', async () => {
    const { lineageId, editor } = await newProtocol();
    const answers = await Promise.all([
      publish(lineageId, editor, 'one'),
      publish(lineageId, editor, 'two'),
    ]);

    expect(answers.map(({ status }) => status).toSorted()).toEqual([
      'changed',
      'published',
    ]);
    expect(await versionsOf(lineageId)).toHaveLength(1);
  });

  it('refuses a draft that changed after the review', async () => {
    const { lineageId, editor } = await newProtocol();
    const reviewedSequence = await sequenceOf(lineageId);
    await describeAs(lineageId, editor, 'Later');

    expect(
      await publishDraft({
        lineageId,
        editor,
        requestId: 'one',
        reviewedSequence,
      }),
    ).toEqual({ status: 'changed', sequence: reviewedSequence + 1n });
    expect(await versionsOf(lineageId)).toEqual([]);
  });

  it('refuses an editor who lost the lease, and a protocol without a draft', async () => {
    const { lineageId, editor } = await newProtocol();
    await expireLease(lineageId);
    await edit(lineageId, ben);

    expect(await publish(lineageId, editor)).toMatchObject({
      status: 'leaseLost',
      lease: { holder: { username: 'ben' } },
    });
    expect(await versionsOf(lineageId)).toEqual([]);
    expect(
      await publishDraft({
        lineageId: 'nothing',
        editor,
        requestId: 'one',
        reviewedSequence: 0n,
      }),
    ).toEqual({ status: 'noDraft' });
  });

  it('publishes a new description, although the hash stays the same', async () => {
    const { lineageId, editor } = await newProtocol();
    await publish(lineageId, editor, 'one');
    await describeAs(lineageId, editor, 'About friends');

    expect(await publish(lineageId, editor, 'two')).toMatchObject({
      status: 'published',
      versionNumber: 2,
    });

    const [first, second] = await versionsOf(lineageId);
    expect(second).toMatchObject({ description: 'About friends' });
    expect(second?.hash).toBe(first?.hash);
    expect(second?.liveSince?.getTime()).toBeGreaterThan(
      Number(first?.liveSince),
    );
    expect(await resolveLiveVersion(lineageId)).toMatchObject({
      versionNumber: 2,
    });
  });

  it('makes no version of a draft without changes', async () => {
    const { lineageId, editor } = await newProtocol();
    await describeAs(lineageId, editor, 'About friends');
    await publish(lineageId, editor, 'one');

    expect(await publish(lineageId, editor, 'two')).toEqual({
      status: 'unchanged',
    });
    // The same again after a change that was taken back.
    await describeAs(lineageId, editor, 'Something else');
    await describeAs(lineageId, editor, 'About friends');
    expect(await publish(lineageId, editor, 'three')).toEqual({
      status: 'unchanged',
    });
    expect(await versionsOf(lineageId)).toHaveLength(1);
  });

  it('fills in a first version that has no version number, and leaves its interview on it', async () => {
    const lineageId = await storeOldRow();
    expect(await openDraft(lineageId)).toEqual({ status: 'open' });
    const editor = await edit(lineageId);
    expect(await publish(lineageId, editor, 'one')).toEqual({
      status: 'unchanged',
    });
    await describeAs(lineageId, editor, 'New');

    expect(await publish(lineageId, editor, 'two')).toMatchObject({
      status: 'published',
      versionNumber: 2,
    });

    const [first, second] = await versionsOf(lineageId);
    const importedAt = new Date('2026-01-02');
    expect(first).toMatchObject({
      id: lineageId,
      versionNumber: 1,
      publishedAt: importedAt,
      liveSince: importedAt,
    });
    expect(await prisma.interview.findMany()).toMatchObject([
      { protocolId: lineageId },
    ]);
    expect((await resolveLiveVersion(lineageId))?.id).toBe(second?.id);
  });

  it('becomes live after a version whose time is in the future', async () => {
    const future = new Date(Date.now() + 86_400_000);
    const lineageId = await storeOldRow();
    await prisma.protocol.update({
      where: { id: lineageId },
      data: { lineageId, versionNumber: 1, liveSince: future },
    });
    expect(await openDraft(lineageId)).toEqual({ status: 'open' });
    const editor = await edit(lineageId);
    await describeAs(lineageId, editor, 'New');
    await publish(lineageId, editor);

    const [, second] = await versionsOf(lineageId);
    expect(second?.liveSince).toEqual(new Date(future.getTime() + 1));
  });

  it('keeps what can be undone', async () => {
    const { lineageId, editor } = await newProtocol();
    await describeAs(lineageId, editor, 'About friends');
    await publish(lineageId, editor);

    expect(await undoState(lineageId, editor)).toMatchObject({ canUndo: true });
    await undoDraft({ lineageId, editor, requestId: 'undo' });
    const draft = await readDraft(lineageId);
    expect(draft?.sections[SETTINGS_SECTION]?.document).not.toHaveProperty(
      'description',
    );
    const [version] = await versionsOf(lineageId);
    expect(version?.description).toBe('About friends');
  });

  it('refuses a draft that is not valid, and says why', async () => {
    const { lineageId, editor } = await newProtocol();
    await write(lineageId, editor, SETTINGS_SECTION, { name: '' });

    expect(await publish(lineageId, editor)).toMatchObject({
      status: 'invalid',
      issues: [{ path: ['name'] }],
    });
    expect(await versionsOf(lineageId)).toEqual([]);
  });

  it('keeps the name of a publisher whose account was deleted', async () => {
    const { lineageId, editor } = await newProtocol();
    await publish(lineageId, editor);
    await prisma.user.delete({ where: { id: 'ada' } });

    expect(await versionsOf(lineageId)).toMatchObject([
      { publishedById: null },
    ]);
    expect(
      await prisma.protocolDraftEvent.findMany({ where: { lineageId } }),
    ).toMatchObject([
      { operation: 'publish', authorId: null, authorName: 'ada' },
    ]);
  });
});

describe('the resources of a publication', () => {
  const MAP = { id: 'map', type: 'image', name: 'Map', source: 'map.png' };
  const TOKEN = { id: 'token', type: 'apikey', name: 'Token' };

  const storeAsset = (assetId: string, data: { value?: string } = {}) =>
    prisma.asset.create({
      data: {
        key: `key-${assetId}`,
        assetId,
        name: assetId,
        type: data.value === undefined ? 'image' : 'apikey',
        url: '',
        size: 1,
        ...data,
      },
    });

  it('are connected to the version, without the value of an API key in it', async () => {
    readFromStorage.mockResolvedValue(new TextEncoder().encode('a map'));
    await storeAsset('map');
    await storeAsset('token', { value: 'secret-value' });
    const { lineageId, editor } = await newProtocol();
    await write(lineageId, editor, ASSETS_SECTION, { map: MAP, token: TOKEN }, [
      'key-map',
      'key-token',
    ]);

    expect(await publish(lineageId, editor)).toMatchObject({
      status: 'published',
    });

    const [version] = await versionsOf(lineageId);
    expect(version?.assets.map(({ key }) => key)).toEqual([
      'key-map',
      'key-token',
    ]);
    expect(version?.assetManifest).toEqual({ map: MAP, token: TOKEN });
    const events = await prisma.protocolDraftEvent.findMany();
    expect(
      JSON.stringify([{ ...version, assets: [] }, events], (_, value) =>
        typeof value === 'bigint' ? String(value) : value,
      ),
    ).not.toContain('secret-value');
  });

  it('block it when a file cannot be read', async () => {
    await storeAsset('map');
    const { lineageId, editor } = await newProtocol();
    await write(lineageId, editor, ASSETS_SECTION, { map: MAP }, ['key-map']);

    const assets = [{ assetId: 'map', name: 'Map', type: 'image' }];
    expect(await publish(lineageId, editor)).toEqual({
      status: 'missingFiles',
      assets,
    });
    expect(await reviewDraft(lineageId)).toMatchObject({
      missingFiles: assets,
    });
    expect(await versionsOf(lineageId)).toEqual([]);
  });

  it('block it when a file that was read before is gone from storage', async () => {
    readFromStorage.mockResolvedValue(new TextEncoder().encode('a map'));
    await storeAsset('map');
    const { lineageId, editor } = await newProtocol();
    await write(lineageId, editor, ASSETS_SECTION, { map: MAP }, ['key-map']);
    expect(await reviewDraft(lineageId)).toMatchObject({ missingFiles: [] });
    readFromStorage.mockRejectedValue(new Error('No file'));

    const assets = [{ assetId: 'map', name: 'Map', type: 'image' }];
    expect(await reviewDraft(lineageId)).toMatchObject({
      missingFiles: assets,
    });
    expect(await publish(lineageId, editor)).toEqual({
      status: 'missingFiles',
      assets,
    });
    expect(await versionsOf(lineageId)).toEqual([]);
  });

  it('block it when a resource, or the value of an API key, is not stored', async () => {
    const { lineageId, editor } = await newProtocol();
    await write(lineageId, editor, ASSETS_SECTION, { map: MAP, token: TOKEN });

    expect(await publish(lineageId, editor)).toMatchObject({
      status: 'missingFiles',
      assets: [{ assetId: 'map' }, { assetId: 'token' }],
    });
  });

  it('are a change when only the contents of a file are different', async () => {
    readFromStorage.mockImplementation((key) =>
      Promise.resolve(new TextEncoder().encode(key)),
    );
    await storeAsset('map');
    await storeAsset('map2');
    const { lineageId, editor } = await newProtocol();
    await write(lineageId, editor, ASSETS_SECTION, { map: MAP }, ['key-map']);
    await publish(lineageId, editor, 'one');
    expect(await reviewDraft(lineageId)).toMatchObject({ unchanged: true });

    await applyToDraft({
      lineageId,
      editor,
      operation: 'submit',
      requestId: 'replace the file',
      plan: () => ({
        status: 'ok',
        writes: [
          [
            ASSETS_SECTION,
            { map2: { ...MAP, id: 'map2' } },
          ] satisfies SectionWrite,
        ],
        assets: ['key-map2'],
      }),
    });

    expect(await publish(lineageId, editor, 'two')).toMatchObject({
      status: 'published',
      versionNumber: 2,
    });
    // The first file is kept for an undo, but the version does not use it.
    const [, second] = await versionsOf(lineageId);
    expect(second?.assets.map(({ key }) => key)).toEqual(['key-map2']);
  });
});

describe('the review of a draft', () => {
  const nodeType = (name: string) => ({
    name,
    color: 'node-color-seq-1' as const,
    shape: { default: 'circle' as const },
    label: { en: name },
  });
  const person = { [crypto.randomUUID()]: nodeType('Person') };
  const venueId = crypto.randomUUID();

  it('describes the versions, their interviews and the data that would change', async () => {
    const lineageId = await storeOldRow({ node: person });
    expect(await openDraft(lineageId)).toEqual({ status: 'open' });
    const editor = await edit(lineageId);
    expect(await reviewDraft(lineageId)).toMatchObject({
      nextVersion: 2,
      live: { versionId: lineageId, versionNumber: 1 },
      based: { versionId: lineageId, versionNumber: 1 },
      basedOnOlderThanLive: false,
      dataChanges: [],
      staying: [{ versionNumber: 1, inProgress: 1, completed: 0 }],
    });
    await storeVersion(
      {
        ...createEmptyProtocol({ name: 'Second' }),
        codebook: { node: { ...person, [venueId]: nodeType('Venue') } },
      },
      { id: 'second', lineageId, versionNumber: 2 },
    );
    await describeAs(lineageId, editor, 'New');

    expect(await reviewDraft(lineageId)).toMatchObject({
      sequence: await sequenceOf(lineageId),
      nextVersion: 3,
      live: { versionId: 'second', versionNumber: 2 },
      based: { versionNumber: 1 },
      basedOnOlderThanLive: true,
      unchanged: false,
      dataChanges: [{ kind: 'typeRemoved', typeId: venueId }],
    });
  });

  it('does not say that no data changes when the live version cannot be read', async () => {
    const lineageId = await storeOldRow({ node: person });
    await openDraft(lineageId);
    await prisma.protocol.update({
      where: { id: lineageId },
      data: { codebook: 'damaged' },
    });

    expect(await reviewDraft(lineageId)).toMatchObject({
      live: { versionId: lineageId, versionNumber: 1 },
      dataChanges: null,
    });
  });

  it('has no version to describe for a new protocol', async () => {
    const { lineageId } = await newProtocol();

    expect(await reviewDraft(lineageId)).toEqual({
      sequence: 0n,
      nextVersion: 1,
      live: null,
      based: null,
      basedOnOlderThanLive: false,
      unchanged: false,
      issues: [],
      missingFiles: [],
      dataChanges: [],
      staying: [],
    });
    expect(await reviewDraft('nothing')).toBeNull();
  });
});
