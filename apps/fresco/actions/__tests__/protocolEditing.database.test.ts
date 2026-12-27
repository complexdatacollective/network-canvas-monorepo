import { beforeEach, expect, it, vi } from 'vitest';

import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import { ASSETS_SECTION } from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  createDefaultFinishSessionStage,
  createProtocolObjectId,
} from '@codaco/protocol-validation';
import { TESTING_MAPBOX_TOKEN } from '@codaco/shared-consts';
import {
  isProtocolDeleted,
  readApiKeyOrigins,
  readVersionForEditor,
} from '~/actions/protocolEditing';
import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { createProtocol } from '~/lib/protocol-draft/openDraft';

const { requireApiAuth } = vi.hoisted(() => ({ requireApiAuth: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('~/lib/auth/guards', () => ({ requireApiAuth }));

const OWN_KEY = 'pk.own-secret-value';
const assetManifest = {
  own: { type: 'apikey' as const, name: 'Own key' },
  testing: { type: 'apikey' as const, name: 'Testing key' },
};

const localization = { defaultLocale: 'en', locales: ['en'] };
const name = 'Friends';

const storeVersion = (schemaVersion: number) =>
  prisma.protocol.create({
    data: {
      id: 'one',
      hash: 'hash',
      name,
      ownName: name,
      schemaVersion,
      lastModified: new Date(),
      stages:
        schemaVersion === 9
          ? [
              createDefaultFinishSessionStage({
                id: createProtocolObjectId(),
                localization,
              }),
            ]
          : [],
      codebook: {},
      ...(schemaVersion === 9 && { localization }),
      assetManifest,
      assets: { connect: [{ key: 'own' }, { key: 'testing' }] },
    },
  });

beforeEach(async () => {
  requireApiAuth.mockReset().mockResolvedValue({ user: { userId: 'u' } });
  await prisma.protocolDraft.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.asset.createMany({
    data: [
      { key: 'own', value: OWN_KEY },
      { key: 'testing', value: TESTING_MAPBOX_TOKEN },
    ].map(({ key, value }) => ({
      key,
      value,
      assetId: key,
      name: key,
      type: 'apikey',
      url: '',
      size: 0,
    })),
  });
});

const ORIGINS = [
  ['own', 'own'],
  ['testing', 'testing'],
];

it('reads a version without the value of any API key', async () => {
  await storeVersion(9);
  const version = await readVersionForEditor('one');

  expect(version?.sections?.[ASSETS_SECTION]).toEqual(assetManifest);
  expect(version?.apiKeyOrigins).toEqual(ORIGINS);
  const sent = JSON.stringify(version);
  expect(sent).toContain('Friends');
  expect(sent).not.toContain(OWN_KEY);
  expect(sent).not.toContain(TESTING_MAPBOX_TOKEN);
});

it('has no sections for a version of an older schema', async () => {
  await storeVersion(8);
  expect(await readVersionForEditor('one')).toMatchObject({ sections: null });
});

it('finds no version that does not exist', async () => {
  expect(await readVersionForEditor('two')).toBeNull();
});

it('says where each API key of a draft came from', async () => {
  const { lineageId } = await createProtocol({
    document: {
      ...createEmptyProtocol({ name: 'Friends' }),
      assetManifest: {
        own: { ...assetManifest.own, value: 'not used' },
        testing: { ...assetManifest.testing, value: 'not used' },
      },
    },
  });
  expect(await readApiKeyOrigins(lineageId)).toEqual(ORIGINS);
  expect(await readApiKeyOrigins('unknown')).toEqual([]);
});

it('tells a deleted protocol from one whose draft was discarded', async () => {
  const { lineageId } = await createProtocol({
    document: createEmptyProtocol({ name }),
  });
  expect(await isProtocolDeleted(lineageId)).toBe(false);
  await prisma.protocolDraft.update({
    where: { lineageId },
    data: { sections: Prisma.DbNull },
  });
  expect(await isProtocolDeleted(lineageId)).toBe(false);
  await prisma.protocolDraft.delete({ where: { lineageId } });
  expect(await isProtocolDeleted(lineageId)).toBe(true);
});

it('reads nothing for somebody who is not signed in', async () => {
  await storeVersion(9);
  requireApiAuth.mockRejectedValue(new Error('Unauthorized'));
  await expect(readVersionForEditor('one')).rejects.toThrow('Unauthorized');
  await expect(readApiKeyOrigins('one')).rejects.toThrow('Unauthorized');
  await expect(isProtocolDeleted('one')).rejects.toThrow('Unauthorized');
});
