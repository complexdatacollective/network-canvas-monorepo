import { Effect, Layer } from 'effect';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { withSuppliedWording } from '@codaco/interview/supplied-wording';
import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import { assembledCurrentProtocol } from '@codaco/protocol-builder-core/planning/assembledCurrentProtocol';
import {
  ASSETS_SECTION,
  SETTINGS_SECTION,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  type CurrentProtocol,
  validateProtocol,
} from '@codaco/protocol-validation';
import { prisma, type TransactionClient } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { deleteLineages } from '~/lib/protocol/deleteLineages';
import { withLineageLock } from '~/lib/protocol/lineageLock';
import { AssetStorageError } from '~/lib/storage/errors';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

import {
  applyToDraft,
  planContextOf,
  readDraft,
  readEventsAfter,
  undoState,
} from '../draftStore';
import { acquireLease, releaseLease } from '../lease';
import {
  confirmMigration,
  copyDraft,
  createProtocol,
  discardDraft,
  openDraft,
} from '../openDraft';
import type { Editor } from '../types';
import { ada, ben, clearDrafts, wait } from './draftFixture';

vi.mock('server-only', () => ({}));

const { readFromStorage } = vi.hoisted(() => ({
  readFromStorage: vi.fn<(key: string) => Promise<Uint8Array>>(),
}));

vi.mock('~/lib/storage/layers/StorageLayer', () => ({
  getStorageLayer: () =>
    Promise.resolve(
      Layer.mock(AssetStorage, {
        readAsset: (key) =>
          Effect.tryPromise({
            try: () => readFromStorage(key),
            catch: (cause) =>
              new AssetStorageError({ cause, userMessage: 'Failed' }),
          }),
      }),
    ),
}));

const files = new Map<string, string>();

const storeAsset = (
  assetId: string,
  data: Partial<Prisma.AssetCreateInput> = {},
) =>
  prisma.asset.create({
    data: {
      key: `key-${assetId}`,
      assetId,
      name: assetId,
      type: 'image',
      url: '',
      size: 1,
      ...data,
    },
  });

type VersionData = Partial<
  Omit<Prisma.ProtocolUncheckedCreateInput, 'interviews'>
>;

const versionRow = (
  { localization, codebook, stages, name }: CurrentProtocol,
  data: VersionData,
): Prisma.ProtocolUncheckedCreateInput => ({
  hash: 'hash',
  name,
  ownName: name,
  schemaVersion: 9,
  lastModified: new Date('2026-01-02T03:04:05.678Z'),
  stages: stages as Prisma.InputJsonValue,
  codebook,
  localization,
  assetManifest: {},
  ...data,
});

const storeVersion = (protocol: CurrentProtocol, data: VersionData = {}) =>
  prisma.protocol.create({ data: versionRow(protocol, data) });

const LEGACY_CODEBOOK = {
  node: {
    person: {
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: {
        name: { name: 'name', type: 'text', component: 'Text' },
        support: {
          name: 'support',
          type: 'categorical',
          component: 'CheckboxGroup',
          options: [
            { label: 'Money', value: 'money ' },
            { label: 'Advice', value: 'advice' },
          ],
        },
      },
    },
  },
};

const LEGACY_STAGES = [
  {
    id: 'welcome',
    type: 'Information',
    label: 'Welcome',
    title: 'Welcome',
    items: [{ id: 'picture', type: 'asset', content: 'map', size: 'SMALL' }],
  },
  {
    id: 'people',
    type: 'NameGeneratorRoster',
    label: 'People',
    subject: { entity: 'node', type: 'person' },
    dataSource: 'roster',
    prompts: [{ id: 'prompt', text: 'Who do you know?' }],
  },
];

/** A schema 8 protocol with an image, a data file and an API key. */
async function storeLegacyVersion(data: VersionData = {}) {
  await storeAsset('map');
  await storeAsset('roster', { type: 'network', name: 'roster.csv' });
  await storeAsset('token', { type: 'apikey', value: 'secret-value' });
  files.set('key-roster', 'name\nAnna\nBert\n');
  return prisma.protocol.create({
    data: {
      hash: 'legacy',
      name: 'Old study.netcanvas',
      ownName: 'Old study',
      schemaVersion: 8,
      lastModified: new Date('2026-01-02T03:04:05.678Z'),
      stages: LEGACY_STAGES,
      codebook: LEGACY_CODEBOOK,
      assetManifest: {
        map: { id: 'map', type: 'image', name: 'map.png', source: 'map.png' },
        roster: {
          id: 'roster',
          type: 'network',
          name: 'roster.csv',
          source: 'roster.csv',
        },
        token: { id: 'token', type: 'apikey', name: 'Token' },
      },
      assets: {
        connect: [
          { assetId: 'map' },
          { assetId: 'roster' },
          { assetId: 'token' },
        ],
      },
      ...data,
    },
  });
}

const draftOf = async (lineageId: string) => {
  const draft = await readDraft(lineageId);
  if (!draft) throw new Error('No draft');
  return draft;
};

const protocolOf = async (lineageId: string) => {
  const { documents } = planContextOf(await draftOf(lineageId));
  return documents;
};

const edit = async (lineageId: string): Promise<Editor> => {
  const lease = await acquireLease(lineageId, ada, { takeOver: false });
  if (lease.status !== 'acquired') throw new Error(lease.status);
  return lease.editor;
};

const rename = (lineageId: string, editor: Editor, name: string) =>
  applyToDraft({
    lineageId,
    editor,
    operation: 'submit',
    requestId: `rename to ${name}`,
    plan: ({ sections }) => ({
      status: 'ok',
      writes: [
        [
          SETTINGS_SECTION,
          { ...sections[SETTINGS_SECTION]?.document, name },
        ] as const,
      ],
    }),
  });

beforeEach(async () => {
  await clearDrafts();
  await prisma.unreferencedFile.deleteMany();
  files.clear();
  readFromStorage.mockReset();
  readFromStorage.mockImplementation((key) => {
    const file = files.get(key);
    return file === undefined
      ? Promise.reject(new Error('No file'))
      : Promise.resolve(new TextEncoder().encode(file));
  });
});

describe('a new protocol', () => {
  it('is a draft without a version, and without the wording supplied by Network Canvas', async () => {
    const empty = createEmptyProtocol({ name: 'Study' });
    const worded = withSuppliedWording(empty);
    expect(worded).not.toEqual(empty);

    const { lineageId } = await createProtocol({ document: worded });

    const draft = await draftOf(lineageId);
    expect(draft).toMatchObject({
      name: 'Study',
      sequence: 0n,
      cleanSequence: 0n,
      baseVersionId: null,
    });
    expect(JSON.stringify(draft.sections)).toBe(
      JSON.stringify(
        (await draftOf((await createProtocol({ document: empty })).lineageId))
          .sections,
      ),
    );
    expect(await prisma.protocol.count()).toBe(0);
  });

  it('uses the stored resources that it names, and stores no value of an API key', async () => {
    await storeAsset('map');
    await storeAsset('other');
    await storeAsset('token', { type: 'apikey', value: 'secret-value' });
    const { lineageId } = await createProtocol({
      document: {
        ...createEmptyProtocol({ name: 'Study' }),
        assetManifest: {
          map: { id: 'map', type: 'image', name: 'Map', source: 'map.png' },
          token: {
            id: 'token',
            type: 'apikey',
            name: 'Token',
            value: 'secret-value',
          },
        },
      },
    });

    const { assets, sections } = await draftOf(lineageId);
    expect(assets.map(({ assetId }) => assetId)).toEqual(['map', 'token']);
    expect(sections[ASSETS_SECTION]?.document).toHaveProperty('token');
    expect(JSON.stringify(sections)).not.toContain('secret-value');
  });
});

describe('opening a draft', () => {
  it('starts from the live version', async () => {
    const root = await storeVersion(createEmptyProtocol({ name: 'First' }));
    const live = await storeVersion(createEmptyProtocol({ name: 'Second' }), {
      lineageId: root.id,
      versionNumber: 2,
      liveSince: new Date(Date.now() + 1000),
    });

    expect(await openDraft(root.id)).toEqual({ status: 'open' });

    const draft = await draftOf(root.id);
    expect(draft).toMatchObject({ name: 'Second', baseVersionId: live.id });
    expect(draft.sequence).toBe(draft.cleanSequence);
  });

  it('starts from another version of the protocol when asked, but not from another protocol', async () => {
    const root = await storeVersion(createEmptyProtocol({ name: 'First' }));
    const second = await storeVersion(createEmptyProtocol({ name: 'Second' }), {
      lineageId: root.id,
      versionNumber: 2,
      liveSince: new Date(Date.now() + 1000),
    });
    const other = await storeVersion(createEmptyProtocol({ name: 'Other' }));

    expect(await openDraft(root.id, other.id)).toMatchObject({
      status: 'refused',
    });
    // The id of a later version is not the id of the protocol.
    expect(await openDraft(second.id)).toMatchObject({ status: 'refused' });
    expect(await prisma.protocolDraft.count()).toBe(0);

    expect(await openDraft(root.id, root.id)).toEqual({ status: 'open' });
    expect(await draftOf(root.id)).toMatchObject({
      name: 'First',
      baseVersionId: root.id,
    });
  });

  it('refuses a protocol that does not exist', async () => {
    expect(await openDraft('nothing')).toMatchObject({
      status: 'refused',
      refusal: { kind: 'other' },
    });
  });

  it('keeps a draft that exists', async () => {
    const { id } = await storeVersion(createEmptyProtocol({ name: 'Study' }));
    await openDraft(id);
    await rename(id, await edit(id), 'Changed');
    const before = await draftOf(id);

    expect(await openDraft(id, id)).toEqual({ status: 'open' });
    expect(
      await confirmMigration({ lineageId: id, authoringLocale: 'es' }),
    ).toEqual({ status: 'open' });

    expect(await draftOf(id)).toEqual(before);
  });

  describe('while there is a draft without changes', () => {
    /** Version 2 is live, and the draft was made from it. */
    const storeUnchanged = async () => {
      const root = await storeLegacyVersion({ versionNumber: 1 });
      const second = await storeVersion(
        createEmptyProtocol({ name: 'Second' }),
        {
          lineageId: root.id,
          versionNumber: 2,
          liveSince: new Date(Date.now() + 1000),
        },
      );
      await openDraft(root.id);
      return { root, second };
    };
    const upgrade = (id: string) =>
      confirmMigration({
        lineageId: id,
        versionId: id,
        authoringLocale: 'en',
      });

    it('offers and makes the upgrade of an earlier version, in place of that draft', async () => {
      const { root, second } = await storeUnchanged();
      expect(await openDraft(root.id, root.id)).toMatchObject({
        status: 'needsMigration',
      });
      expect(await draftOf(root.id)).toMatchObject({
        baseVersionId: second.id,
      });

      expect(await upgrade(root.id)).toMatchObject({ status: 'open' });
      const draft = await draftOf(root.id);
      expect(draft).toMatchObject({
        name: 'Old study',
        baseVersionId: root.id,
        // A tab that shows the earlier draft reads this one as a whole.
        sequence: 1n,
        cleanSequence: 1n,
      });
      expect(draft.assets.map(({ assetId }) => assetId)).toEqual([
        'map',
        'roster',
        'token',
      ]);
    });

    it('starts from the version that is live by now', async () => {
      const { root, second } = await storeUnchanged();
      const third = await storeVersion(createEmptyProtocol({ name: 'Third' }), {
        lineageId: root.id,
        versionNumber: 3,
        liveSince: new Date(Date.now() + 2000),
      });
      await prisma.protocolDraft.update({
        where: { lineageId: root.id },
        data: { baseVersionId: third.id },
      });
      await prisma.protocol.update({
        where: { id: second.id },
        data: { liveSince: new Date(Date.now() + 3000) },
      });
      await openDraft(root.id);
      expect(await draftOf(root.id)).toMatchObject({
        name: 'Second',
        baseVersionId: second.id,
      });
    });

    it('starts from the live version in place of a draft from an earlier one', async () => {
      const { root, second } = await storeUnchanged();
      const third = await storeVersion(createEmptyProtocol({ name: 'Third' }), {
        lineageId: root.id,
        versionNumber: 3,
        liveSince: new Date(Date.now() + 2000),
      });
      expect(await draftOf(root.id)).toMatchObject({
        baseVersionId: second.id,
      });
      expect(await openDraft(root.id)).toEqual({ status: 'open' });
      expect(await draftOf(root.id)).toMatchObject({
        name: 'Third',
        baseVersionId: third.id,
      });
    });

    it('keeps an upgrade to the current schema', async () => {
      const { root } = await storeUnchanged();
      await upgrade(root.id);
      expect(await openDraft(root.id)).toEqual({ status: 'open' });
      expect(await draftOf(root.id)).toMatchObject({
        name: 'Old study',
        baseVersionId: root.id,
      });
    });

    it('keeps the draft while somebody has it open to edit it', async () => {
      const { root, second } = await storeUnchanged();
      await edit(root.id);
      expect(await upgrade(root.id)).toEqual({ status: 'open' });
      expect(await draftOf(root.id)).toMatchObject({
        baseVersionId: second.id,
      });
    });

    it('keeps a draft with changes', async () => {
      const { root, second } = await storeUnchanged();
      const editor = await edit(root.id);
      await rename(root.id, editor, 'Changed');
      await releaseLease(root.id, editor);
      expect(await upgrade(root.id)).toEqual({ status: 'open' });
      expect(await draftOf(root.id)).toMatchObject({
        name: 'Changed',
        baseVersionId: second.id,
      });
    });
  });

  it('gives one draft when two people open it at once', async () => {
    const { id } = await storeVersion(createEmptyProtocol({ name: 'Study' }));
    let opened: Promise<unknown> | undefined;
    await withLineageLock(id, async () => {
      opened = Promise.all([openDraft(id), openDraft(id)]);
      // Long enough for both to have read the version.
      await wait(300);
    });
    expect(await opened).toEqual([{ status: 'open' }, { status: 'open' }]);
    // A second creation would have increased it.
    expect(await draftOf(id)).toMatchObject({ sequence: 0n });
  });
});

describe('a version without the names of its resources', () => {
  const storeNameless = (data: VersionData = {}) =>
    storeLegacyVersion({ assetManifest: Prisma.DbNull, ...data });

  it('says before and after the migration that they are lost, but not for a draft that exists', async () => {
    const { id } = await storeNameless();
    const request = { lineageId: id, authoringLocale: 'es' };

    expect(await openDraft(id)).toMatchObject({
      status: 'needsMigration',
      namesLost: true,
    });
    const opened = { status: 'open', namesLost: true };
    expect(await confirmMigration(request)).toEqual(opened);
    expect(await openDraft(id)).toEqual({ status: 'open' });
  });

  it('gets no draft while storage cannot give its original file', async () => {
    const { id } = await storeNameless({ originalFileKey: 'original' });
    const request = { lineageId: id, authoringLocale: 'es' };

    await expect(openDraft(id)).rejects.toThrow('could not be read now');
    await expect(confirmMigration(request)).rejects.toThrow(
      'could not be read now',
    );
    expect(await prisma.protocolDraft.count()).toBe(0);
  });
});

describe('opening a schema 8 protocol', () => {
  it('says what the migration changes, and stores nothing', async () => {
    const { id } = await storeLegacyVersion();
    expect(await openDraft(id)).toEqual({
      status: 'needsMigration',
      preview: {
        stageChanges: [],
        optionValueChanges: [
          {
            owner: 'Person',
            attribute: 'support',
            from: 'money ',
            to: 'money',
          },
        ],
        dataFileAttributes: [],
      },
    });
    expect(await prisma.protocolDraft.count()).toBe(0);
  });

  it('reads the data files only', async () => {
    const { id } = await storeLegacyVersion();
    await openDraft(id);
    expect(readFromStorage.mock.calls).toEqual([['key-roster']]);
  });

  it('stores a valid protocol in the chosen language, and leaves the version as it is', async () => {
    const { id } = await storeLegacyVersion();
    const rowText = () =>
      prisma.$queryRaw`SELECT p::text FROM "Protocol" p WHERE id = ${id}`;
    const before = await rowText();

    expect(
      await confirmMigration({ lineageId: id, authoringLocale: 'es' }),
    ).toEqual({ status: 'open' });

    const draft = await draftOf(id);
    expect(draft).toMatchObject({ name: 'Old study', baseVersionId: id });
    expect(draft.assets.map(({ assetId }) => assetId)).toEqual([
      'map',
      'roster',
      'token',
    ]);
    const stored = JSON.stringify(draft.sections);
    expect(draft.sections[SETTINGS_SECTION]?.document.localization).toEqual({
      defaultLocale: 'es',
      locales: ['es'],
    });
    expect(stored).toContain('"es":');
    expect(stored).not.toContain('"en":');
    expect(stored).not.toContain('secret-value');
    expect(await rowText()).toEqual(before);
  });

  it('keeps English when that is the chosen language', async () => {
    const { id } = await storeLegacyVersion();
    await confirmMigration({ lineageId: id, authoringLocale: 'en' });
    const { sections } = await draftOf(id);
    expect(sections[SETTINGS_SECTION]?.document.localization).toEqual({
      defaultLocale: 'en',
      locales: ['en'],
    });
  });

  it('is refused when a data file cannot be read, and works when it can', async () => {
    const { id } = await storeLegacyVersion();
    files.clear();
    const refused = {
      status: 'refused',
      refusal: {
        kind: 'file',
        problem: { kind: 'missing', file: 'roster.csv' },
      },
    };
    expect(await openDraft(id)).toMatchObject(refused);
    expect(
      await confirmMigration({ lineageId: id, authoringLocale: 'es' }),
    ).toMatchObject(refused);
    expect(await prisma.protocolDraft.count()).toBe(0);

    files.set('key-roster', 'name\nAnna\n');
    expect(await openDraft(id)).toMatchObject({ status: 'needsMigration' });
  });

  it('is refused when the protocol names a file that Fresco does not have', async () => {
    const { id } = await storeLegacyVersion();
    await prisma.asset.delete({ where: { assetId: 'map' } });
    expect(await openDraft(id)).toMatchObject({
      status: 'refused',
      refusal: { kind: 'file', problem: { kind: 'missing', file: 'map.png' } },
    });
  });

  it('is refused for content that the migration may not invent', async () => {
    const { id } = await storeLegacyVersion({
      codebook: {
        node: { person: { ...LEGACY_CODEBOOK.node.person, name: ' ' } },
      },
    });
    expect(await openDraft(id)).toMatchObject({
      status: 'refused',
      refusal: {
        kind: 'content',
        problems: [{ place: expect.any(String), message: expect.any(String) }],
      },
    });
  });

  it('is refused for anything else, without a draft', async () => {
    const { id } = await storeLegacyVersion();
    expect(
      await confirmMigration({ lineageId: id, authoringLocale: '?' }),
    ).toEqual({
      status: 'refused',
      refusal: {
        kind: 'other',
        message: expect.any(String),
        reason: expect.any(String),
      },
    });
    expect(await prisma.protocolDraft.count()).toBe(0);
  });
});

describe.each([
  {
    operation: 'openDraft',
    storeFirst: () => storeVersion(createEmptyProtocol({ name: 'First' })),
    open: (lineageId: string) => openDraft(lineageId),
  },
  {
    operation: 'confirmMigration',
    storeFirst: () => storeLegacyVersion(),
    open: (lineageId: string) =>
      confirmMigration({ lineageId, authoringLocale: 'es' }),
  },
])('a change of the protocol during $operation', ({ storeFirst, open }) => {
  const openDuring = async (
    lineageId: string,
    change: (tx: TransactionClient) => Promise<unknown>,
  ) => {
    let opened: ReturnType<typeof open> | undefined;
    await withLineageLock(lineageId, async (tx) => {
      opened = open(lineageId);
      // Long enough for it to have read the first version.
      await wait(300);
      await change(tx);
    });
    return opened;
  };

  it('starts from the version that became live', async () => {
    const root = await storeFirst();
    const opened = await openDuring(root.id, (tx) =>
      tx.protocol.create({
        data: versionRow(createEmptyProtocol({ name: 'Second' }), {
          id: 'second',
          lineageId: root.id,
          versionNumber: 2,
          liveSince: new Date(Date.now() + 1000),
        }),
      }),
    );
    expect(opened).toEqual({ status: 'open' });
    expect(await draftOf(root.id)).toMatchObject({
      name: 'Second',
      baseVersionId: 'second',
    });
  });

  it('is refused, without a draft, when the protocol is deleted', async () => {
    const root = await storeFirst();
    const opened = await openDuring(root.id, (tx) =>
      deleteLineages(tx, [root.id]),
    );
    expect(opened).toEqual({
      status: 'refused',
      refusal: {
        kind: 'other',
        message: expect.any(String),
        reason: expect.any(String),
      },
    });
    expect(await prisma.protocolDraft.count()).toBe(0);
  });
});

describe('discarding a draft', () => {
  it('returns to the live version, with nothing to undo', async () => {
    const root = await storeVersion(createEmptyProtocol({ name: 'First' }));
    await openDraft(root.id);
    const opened = await draftOf(root.id);
    const editor = await edit(root.id);
    await rename(root.id, editor, 'Changed');
    const live = await storeVersion(createEmptyProtocol({ name: 'Second' }), {
      lineageId: root.id,
      versionNumber: 2,
      liveSince: new Date(Date.now() + 1000),
    });
    expect((await undoState(root.id, ada)).canUndo).toBe(true);

    const request = { lineageId: root.id, editor, requestId: 'discard' };
    expect(await discardDraft(request)).toMatchObject({ status: 'discarded' });

    const draft = await draftOf(root.id);
    expect(draft).toMatchObject({ name: 'Second', baseVersionId: live.id });
    expect(draft.sequence).toBe(opened.sequence + 2n);
    expect(draft.cleanSequence).toBe(draft.sequence);
    expect(await undoState(root.id, ada)).toEqual({
      canUndo: false,
      canRedo: false,
    });
    const { events, gap } = await readEventsAfter(
      root.id,
      opened.sequence + 1n,
    );
    expect(gap).toBe(false);
    expect(events).toMatchObject([{ operation: 'discard' }]);
    expect(events[0]?.changes).toContainEqual({
      sectionId: SETTINGS_SECTION,
      before: expect.objectContaining({ name: 'Changed' }),
      after: expect.objectContaining({ name: 'Second' }),
    });

    expect(await discardDraft(request)).toMatchObject({ status: 'repeated' });
    expect(await draftOf(root.id)).toEqual(draft);
  });

  it('returns to a version that becomes live at the same time', async () => {
    const root = await storeVersion(createEmptyProtocol({ name: 'First' }));
    await openDraft(root.id);
    const editor = await edit(root.id);
    const second = createEmptyProtocol({ name: 'Second' });
    let discarded: ReturnType<typeof discardDraft> | undefined;
    await withLineageLock(root.id, async (tx) => {
      discarded = discardDraft({
        lineageId: root.id,
        editor,
        requestId: 'discard',
      });
      // Long enough for it to have read the first version.
      await wait(300);
      await tx.protocol.create({
        data: versionRow(second, {
          lineageId: root.id,
          versionNumber: 2,
          liveSince: new Date(Date.now() + 1000),
        }),
      });
    });
    expect(await discarded).toMatchObject({ status: 'discarded' });
    expect(await draftOf(root.id)).toMatchObject({ name: 'Second' });
  });

  it('uses the resources of the live version again, and no others', async () => {
    await storeAsset('map');
    await storeAsset('added');
    const { id } = await storeVersion(createEmptyProtocol({ name: 'Study' }), {
      assetManifest: {
        map: { id: 'map', type: 'image', name: 'Map', source: 'map.png' },
      },
      assets: { connect: { assetId: 'map' } },
    });
    await openDraft(id);
    const editor = await edit(id);
    await applyToDraft({
      lineageId: id,
      editor,
      operation: 'apply',
      requestId: 'swap',
      plan: () => ({
        status: 'ok',
        writes: [
          [
            ASSETS_SECTION,
            {
              added: { id: 'added', type: 'image', name: 'A', source: 'a.png' },
            },
          ] as const,
        ],
        assets: ['key-added'],
      }),
    });

    await discardDraft({ lineageId: id, editor, requestId: 'discard' });

    const { assets } = await draftOf(id);
    expect(assets.map(({ assetId }) => assetId)).toEqual(['map']);
    expect(
      await prisma.unreferencedFile.findMany({ select: { key: true } }),
    ).toEqual([{ key: 'key-added' }]);
  });

  it('leaves no draft when the live version has schema 8, which can then be opened again', async () => {
    const { id } = await storeLegacyVersion();
    await confirmMigration({ lineageId: id, authoringLocale: 'es' });
    const editor = await edit(id);
    await rename(id, editor, 'Changed');

    expect(
      await discardDraft({ lineageId: id, editor, requestId: 'discard' }),
    ).toMatchObject({ status: 'discarded' });

    expect(await readDraft(id)).toBeNull();
    const row = await prisma.protocolDraft.findUniqueOrThrow({
      where: { lineageId: id },
      include: { assets: true },
    });
    expect(row).toMatchObject({ sections: null, sequence: 2n, assets: [] });
    expect(await openDraft(id)).toMatchObject({ status: 'needsMigration' });

    await confirmMigration({ lineageId: id, authoringLocale: 'en' });
    const draft = await draftOf(id);
    // A sequence never repeats, so nobody takes this draft for the earlier one.
    expect(draft).toMatchObject({
      name: 'Old study',
      sequence: 3n,
      cleanSequence: 3n,
    });
    expect(draft.sections[SETTINGS_SECTION]?.sequence).toBe('3');
    expect((await readEventsAfter(id, 2n)).gap).toBe(true);

    // The editor still has the lease, and undo works from here on.
    await rename(id, editor, 'Changed again');
    expect((await undoState(id, ada)).canUndo).toBe(true);
  });

  it('deletes a protocol that was never published', async () => {
    await storeAsset('map');
    const { lineageId } = await createProtocol({
      document: {
        ...createEmptyProtocol({ name: 'Study' }),
        assetManifest: {
          map: { id: 'map', type: 'image', name: 'Map', source: 'map.png' },
        },
      },
    });
    const editor = await edit(lineageId);

    expect(
      await discardDraft({ lineageId, editor, requestId: 'discard' }),
    ).toEqual({ status: 'deleted', name: 'Study' });

    expect(await prisma.protocolDraft.count()).toBe(0);
    expect(await prisma.protocolDraftEvent.count()).toBe(0);
    expect(await prisma.protocolEditLease.count()).toBe(0);
    expect(await prisma.asset.count()).toBe(0);
    expect(await prisma.unreferencedFile.findMany()).toMatchObject([
      { key: 'key-map' },
    ]);
  });

  it.each([true, false])(
    'needs the lease (published: %s)',
    async (published) => {
      const document = createEmptyProtocol({ name: 'Study' });
      const lineageId = published
        ? (await storeVersion(document)).id
        : (await createProtocol({ document })).lineageId;
      await openDraft(lineageId);
      const editor = await edit(lineageId);
      await rename(lineageId, editor, 'Changed');
      const before = await draftOf(lineageId);

      expect(
        await discardDraft({
          lineageId,
          editor: { ...ben, fence: editor.fence },
          requestId: 'discard',
        }),
      ).toMatchObject({ status: 'leaseLost' });
      expect(await draftOf(lineageId)).toEqual(before);
    },
  );
});

describe('copying a draft', () => {
  it('makes a separate protocol that uses the same resources', async () => {
    const { id } = await storeLegacyVersion();
    await confirmMigration({ lineageId: id, authoringLocale: 'es' });
    const source = await draftOf(id);

    const copied = await copyDraft({ lineageId: id, name: 'A copy' });
    if (copied.status !== 'copied') throw new Error(copied.status);
    expect(copied.lineageId).not.toBe(id);

    const copy = await draftOf(copied.lineageId);
    expect(copy).toMatchObject({
      name: 'A copy',
      baseVersionId: null,
      sequence: 0n,
    });
    expect(copy.assets).toEqual(source.assets);
    const { [SETTINGS_SECTION]: settings, ...others } = await protocolOf(id);
    expect(await protocolOf(copied.lineageId)).toEqual({
      ...others,
      [SETTINGS_SECTION]: { ...settings, name: 'A copy' },
    });
    expect(await draftOf(id)).toEqual(source);

    const editor = await edit(copied.lineageId);
    await rename(copied.lineageId, editor, 'Changed');
    expect(await draftOf(id)).toEqual(source);
  });

  it('does not take the file that another protocol has under the id of a missing one', async () => {
    const { lineageId } = await createProtocol({
      document: {
        ...createEmptyProtocol({ name: 'Study' }),
        assetManifest: {
          map: { id: 'map', type: 'image', name: 'Map', source: 'map.png' },
        },
      },
    });
    await storeAsset('map');

    const copied = await copyDraft({ lineageId, name: 'A copy' });
    if (copied.status !== 'copied') throw new Error(copied.status);
    expect((await draftOf(copied.lineageId)).assets).toEqual([]);
  });

  it('copies nothing when there is no draft', async () => {
    const { id } = await storeVersion(createEmptyProtocol({ name: 'Study' }));
    expect(await copyDraft({ lineageId: id, name: 'A copy' })).toEqual({
      status: 'noDraft',
    });
    expect(await prisma.protocolDraft.count()).toBe(0);
  });
});

it('a migrated draft is a valid protocol', async () => {
  const { id } = await storeLegacyVersion();
  await confirmMigration({ lineageId: id, authoringLocale: 'es' });
  const document = assembledCurrentProtocol(await protocolOf(id));
  const { token: _token, ...assetManifest } = document.assetManifest ?? {};
  expect(await validateProtocol({ ...document, assetManifest })).toMatchObject({
    success: true,
  });
});
