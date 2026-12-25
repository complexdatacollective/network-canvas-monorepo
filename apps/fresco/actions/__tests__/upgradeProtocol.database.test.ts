import { Effect, Layer } from 'effect';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  checkDataFile,
  createUpgradedDraft,
  listDataFiles,
  previewUpgrade,
} from '~/actions/upgradeProtocol';
import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { readDraft } from '~/lib/protocol-draft/draftStore';
import { AssetStorageError } from '~/lib/storage/errors';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

const { requireApiAuth, isStorageReady, readFromStorage } = vi.hoisted(() => ({
  requireApiAuth: vi.fn(),
  isStorageReady: vi.fn<() => Promise<boolean>>(),
  readFromStorage: vi.fn<(key: string) => Promise<Uint8Array>>(),
}));

vi.mock('server-only', () => ({}));
vi.mock('~/lib/auth/guards', () => ({ requireApiAuth }));
vi.mock('~/queries/storageProvider', () => ({ isStorageReady }));
vi.mock('~/lib/storage/layers/StorageLayer', () => ({
  getStorageLayer: () =>
    Promise.resolve(
      Layer.mock(AssetStorage, {
        readAsset: (key) =>
          Effect.tryPromise({
            try: () => readFromStorage(key),
            catch: (cause) =>
              new AssetStorageError({
                cause,
                userMessage: 'The file could not be read',
              }),
          }),
      }),
    ),
}));

const person = {
  name: 'Person',
  color: 'node-color-seq-1',
  shape: { default: 'circle' },
  variables: {
    name: { name: 'name', type: 'text', component: 'Text' },
    near: { name: 'near', type: 'layout' },
    far: { name: 'far', type: 'layout' },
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
};

const subject = { entity: 'node', type: 'person' };

const stages = [
  {
    id: 'people',
    type: 'NameGeneratorRoster',
    label: 'People',
    subject,
    dataSource: 'roster',
    prompts: [{ id: 'prompt', text: 'Who do you know?' }],
  },
  {
    id: 'details',
    type: 'AlterForm',
    label: 'About each person',
    subject,
    introductionPanel: { title: 'Some questions', text: 'About each person.' },
    form: { fields: [{ variable: 'support', prompt: 'How do they help?' }] },
  },
  {
    id: 'map',
    type: 'Sociogram',
    label: 'Your network',
    subject,
    background: { concentricCircles: 3, skewedTowardCenter: true },
    prompts: [
      { id: 'one', text: 'Who is near?', layout: { layoutVariable: 'near' } },
      { id: 'two', text: 'Who is far?', layout: { layoutVariable: 'far' } },
    ],
  },
];

const storeAsset = (assetId: string, type: string, name: string) =>
  prisma.asset.create({
    data: { key: `key-${assetId}`, assetId, name, type, url: '', size: 1 },
  });

/** Version 1 with an interview, an image and two data files. */
async function storeStudy(
  data: Partial<Omit<Prisma.ProtocolUncheckedCreateInput, 'interviews'>> = {},
) {
  await storeAsset('photo', 'image', 'photo.png');
  await storeAsset('roster', 'network', 'roster.csv');
  await storeAsset('unused', 'network', 'unused.csv');
  const { id } = await prisma.protocol.create({
    data: {
      hash: 'legacy',
      name: 'Health study.netcanvas',
      ownName: 'Health study',
      schemaVersion: 8,
      lastModified: new Date('2026-01-02T03:04:05.678Z'),
      stages,
      codebook: { node: { person } },
      assetManifest: {
        photo: {
          id: 'photo',
          type: 'image',
          name: 'photo.png',
          source: 'photo.png',
        },
        roster: {
          id: 'roster',
          type: 'network',
          name: 'People in the clinic',
          source: 'roster.csv',
        },
        unused: {
          id: 'unused',
          type: 'network',
          name: 'unused.csv',
          source: 'unused.csv',
        },
      },
      assets: {
        connect: [
          { assetId: 'photo' },
          { assetId: 'roster' },
          { assetId: 'unused' },
        ],
      },
      ...data,
    },
  });
  await prisma.interview.create({
    data: {
      network: { nodes: [], edges: [], ego: { _uid: 'ego', attributes: {} } },
      participant: { create: { identifier: 'P1' } },
      protocol: { connect: { id } },
    },
  });
  return { lineageId: id, versionId: id };
}

const storedText = () =>
  Promise.all([
    prisma.$queryRaw`SELECT p::text FROM "Protocol" p ORDER BY id`,
    prisma.$queryRaw`SELECT i::text FROM "Interview" i ORDER BY id`,
  ]);

beforeEach(async () => {
  vi.clearAllMocks();
  requireApiAuth.mockResolvedValue({
    user: { userId: 'ada', username: 'ada' },
  });
  isStorageReady.mockResolvedValue(true);
  readFromStorage.mockResolvedValue(
    new TextEncoder().encode('name\nAnna\nBert\n'),
  );
  await prisma.interview.deleteMany();
  await prisma.participant.deleteMany();
  await prisma.protocolDraft.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
});

it('needs a person who is signed in', async () => {
  const version = await storeStudy();
  requireApiAuth.mockRejectedValue(new Error('Unauthorized'));
  await expect(listDataFiles(version)).rejects.toThrow('Unauthorized');
  await expect(
    checkDataFile({ ...version, assetId: 'roster' }),
  ).rejects.toThrow('Unauthorized');
  await expect(previewUpgrade(version)).rejects.toThrow('Unauthorized');
  await expect(
    createUpgradedDraft({ ...version, authoringLocale: 'es' }),
  ).rejects.toThrow('Unauthorized');
  expect(readFromStorage).not.toHaveBeenCalled();
  expect(await prisma.protocolDraft.count()).toBe(0);
});

describe('the data files of a version', () => {
  it('are the ones that a stage uses, with the names that a researcher gave them', async () => {
    const version = await storeStudy();
    expect(await listDataFiles(version)).toEqual({
      status: 'ok',
      files: [{ assetId: 'roster', name: 'People in the clinic' }],
      storageReady: true,
    });
    expect(readFromStorage).not.toHaveBeenCalled();
  });

  it('are read one at a time, and can be read again after a failure', async () => {
    const version = await storeStudy();
    const roster = { ...version, assetId: 'roster' };
    readFromStorage.mockRejectedValueOnce(new Error('No connection'));
    expect(await checkDataFile(roster)).toEqual({ status: 'failed' });
    expect(await checkDataFile(roster)).toEqual({ status: 'ok' });
    expect(readFromStorage.mock.calls).toEqual([
      ['key-roster'],
      ['key-roster'],
    ]);
  });

  it('do not include a file of another protocol', async () => {
    const version = await storeStudy();
    await storeAsset('elsewhere', 'network', 'elsewhere.csv');
    expect(await checkDataFile({ ...version, assetId: 'elsewhere' })).toEqual({
      status: 'failed',
    });
    expect(readFromStorage).not.toHaveBeenCalled();
  });

  it('cannot be listed for a version that does not exist', async () => {
    expect(
      await listDataFiles({ lineageId: 'none', versionId: 'none' }),
    ).toMatchObject({
      status: 'refused',
      refusal: { kind: 'other', message: expect.any(String) },
      storageReady: true,
    });
  });
});

describe('an upgrade', () => {
  it('can be tried again when the original file could not be read', async () => {
    const version = await storeStudy({
      assetManifest: Prisma.DbNull,
      originalFileKey: 'original',
    });
    readFromStorage.mockRejectedValue(new Error('No connection'));
    // The dialog offers another attempt when a request fails.
    await expect(listDataFiles(version)).rejects.toThrow('read now');
    await expect(previewUpgrade(version)).rejects.toThrow('read now');
    await expect(
      createUpgradedDraft({ ...version, authoringLocale: 'es' }),
    ).rejects.toThrow('read now');
    expect(await prisma.protocolDraft.count()).toBe(0);
  });

  it('names the stages, the option values and the data files that it changes, and writes nothing before it is confirmed', async () => {
    const version = await storeStudy();
    readFromStorage.mockResolvedValue(
      new TextEncoder().encode('name,site\nAnna,North\n'),
    );
    const before = await storedText();
    expect(await previewUpgrade(version)).toEqual({
      status: 'needsMigration',
      preview: {
        stageChanges: [
          { kind: 'introduction', stage: 'About each person' },
          { kind: 'layouts', stage: 'Your network', count: 2 },
        ],
        optionValueChanges: [
          {
            owner: 'Person',
            attribute: 'support',
            from: 'money ',
            to: 'money',
          },
        ],
        dataFileAttributes: [
          { file: 'People in the clinic', type: 'Person', columns: ['site'] },
        ],
      },
    });
    expect(await prisma.protocolDraft.count()).toBe(0);
    expect(await storedText()).toEqual(before);
  });

  it('makes a draft in the chosen language, and changes neither the version nor its interviews', async () => {
    const version = await storeStudy();
    const before = await storedText();
    expect(
      await createUpgradedDraft({ ...version, authoringLocale: 'es' }),
    ).toEqual({ status: 'open' });
    const draft = await readDraft(version.lineageId);
    expect(JSON.stringify(draft?.sections)).toContain('"defaultLocale":"es"');
    expect(await storedText()).toEqual(before);
  });

  const codebookWith = (type: object) => ({
    codebook: { node: { person: { ...person, ...type } } },
  });
  it.each([
    {
      cause: 'two attributes with one name',
      data: codebookWith({
        variables: {
          ...person.variables,
          other: { name: 'support', type: 'text', component: 'Text' },
        },
      }),
      refusal: {
        kind: 'other',
        message: expect.stringContaining('support'),
        reason: expect.any(String),
      },
    },
    {
      cause: 'content that the upgrade may not invent',
      data: codebookWith({ name: ' ' }),
      refusal: {
        kind: 'content',
        problems: [
          expect.objectContaining({
            place: expect.any(String),
            message: expect.any(String),
          }),
        ],
      },
    },
    {
      cause: 'a data file that Fresco does not have',
      data: { assets: { connect: [{ assetId: 'photo' }] } },
      refusal: {
        kind: 'file',
        problem: expect.objectContaining({
          kind: 'missing',
          file: 'People in the clinic',
        }),
        message: expect.stringContaining('People in the clinic'),
      },
    },
  ])('is refused for $cause, and changes nothing', async (example) => {
    const version = await storeStudy(example.data);
    const before = await storedText();
    const refused = { status: 'refused', refusal: example.refusal };
    // The dialog goes on to the refusal, because each listed file is readable.
    const listed = await listDataFiles(version);
    expect(listed.status).toBe('ok');
    expect(await previewUpgrade(version)).toMatchObject(refused);
    expect(
      await createUpgradedDraft({ ...version, authoringLocale: 'es' }),
    ).toMatchObject(refused);
    expect(await prisma.protocolDraft.count()).toBe(0);
    expect(await storedText()).toEqual(before);
  });
});
