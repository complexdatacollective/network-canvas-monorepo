import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import { prisma } from '~/lib/db';
import {
  ada,
  ben,
  clearDrafts,
  createDraft,
} from '~/lib/protocol-draft/__tests__/draftFixture';
import { insertVersion } from '~/lib/protocol/insertVersion';

import { GET } from '../route';

const { requireApiAuth, captureException } = vi.hoisted(() => ({
  requireApiAuth: vi.fn(),
  captureException: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('~/lib/auth/guards', () => ({ requireApiAuth }));
vi.mock('~/lib/posthog-server', () => ({
  captureException,
  flushPostHog: vi.fn(),
}));

const ask = (source: string, lineageId = 'study') =>
  GET(new Request('http://localhost'), {
    params: Promise.resolve({ lineageId, source }),
  });

const storeAssets = (
  ...assets: { id: string; type: string; value?: string }[]
) =>
  prisma.asset.createMany({
    data: assets.map(({ id, type, value }) => ({
      key: `${id}.key`,
      assetId: id,
      name: id,
      type,
      url: type === 'apikey' ? '' : `/api/assets/${id}.key`,
      size: 0,
      value,
    })),
  });

const stage = (person: typeof ada, id: string, value: string) =>
  prisma.stagedResource.create({
    data: {
      id,
      lineageId: 'study',
      userId: person.userId,
      tabId: person.tabId,
      editId: 'edit',
      requestId: id,
      type: 'apikey',
      name: id,
      value,
    },
  });

beforeEach(async () => {
  captureException.mockReset();
  requireApiAuth.mockReset().mockResolvedValue({ user: ada });
  await clearDrafts();
  await storeAssets(
    { id: 'photo', type: 'image' },
    { id: 'old-map', type: 'apikey', value: 'value-of-version' },
    { id: 'new-map', type: 'apikey', value: 'value-of-draft' },
    { id: 'other-map', type: 'apikey', value: 'value-of-other-protocol' },
  );
  await prisma.$transaction((tx) =>
    insertVersion(tx, {
      id: 'study',
      lineageId: 'study',
      versionNumber: 1,
      protocol: createEmptyProtocol({ name: 'Study' }),
      hash: 'hash-1',
      name: 'Study',
      lastModified: new Date(),
      publishedById: ada.userId,
      assets: ['photo.key', 'old-map.key'],
    }),
  );
  await createDraft('study');
  await prisma.protocolDraft.update({
    where: { lineageId: 'study' },
    data: {
      assets: { connect: [{ key: 'photo.key' }, { key: 'new-map.key' }] },
    },
  });
});

describe('the files and keys of a preview', () => {
  it('gives those of the draft, and nothing else', async () => {
    const response = await ask('draft');
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      files: { photo: '/api/assets/photo.key' },
      keys: { 'new-map': 'value-of-draft' },
    });
  });

  it('gives those of a version', async () => {
    const expected = {
      files: { photo: '/api/assets/photo.key' },
      keys: { 'old-map': 'value-of-version' },
    };
    expect(await (await ask('v1')).json()).toEqual(expected);

    // A version that was stored before versions existed has no number.
    await prisma.protocol.update({
      where: { id: 'study' },
      data: { versionNumber: null, lineageId: null },
    });
    expect(await (await ask('v1')).json()).toEqual(expected);
  });

  it('adds what this person chose in a stage that is not saved yet', async () => {
    await stage(ada, 'chosen', 'value-of-ada');
    await stage(ben, 'chosen-by-ben', 'value-of-ben');
    await prisma.stagedResource.create({
      data: {
        id: 'chosen-photo',
        lineageId: 'study',
        userId: ada.userId,
        tabId: ada.tabId,
        editId: 'edit',
        requestId: 'photo',
        type: 'image',
        name: 'Photo',
        key: 'chosen-photo.key',
        url: '/api/assets/chosen-photo.key',
      },
    });
    expect(await (await ask('draft')).json()).toEqual({
      files: {
        'photo': '/api/assets/photo.key',
        'chosen-photo': '/api/assets/chosen-photo.key',
      },
      keys: { 'new-map': 'value-of-draft', 'chosen': 'value-of-ada' },
    });
    expect(await (await ask('v1')).json()).toMatchObject({
      keys: { 'old-map': 'value-of-version' },
    });
    expect(await (await ask('v1')).text()).not.toContain('value-of-ada');
  });

  it('gives nothing to a visitor who is not signed in', async () => {
    requireApiAuth.mockRejectedValue(new Error('Unauthorized'));
    const response = await ask('draft');
    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain('value-of');
  });

  it.each([
    ['v2', 'study'],
    ['latest', 'study'],
    ['draft', 'another'],
  ])('does not find %s of %s', async (source, lineageId) => {
    expect((await ask(source, lineageId)).status).toBe(404);
  });
});
