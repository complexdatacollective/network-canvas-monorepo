import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod/mini';

import { GET as getInterview } from '~/app/api/[version]/interview/[interviewId]/route';
import { GET as listInterviews } from '~/app/api/[version]/interview/route';
import { GET as listProtocols } from '~/app/api/[version]/protocols-meta/route';
import { prisma } from '~/lib/db';
import { type Prisma } from '~/lib/db/generated/client';

vi.mock('server-only', () => ({}));
vi.mock('~/queries/appSettings', () => ({
  getAppSetting: () => Promise.resolve(true),
}));
vi.mock('~/app/api/_helpers/auth', () => ({
  createCorsHeaders: () => ({}),
  requireApiTokenAuth: () => Promise.resolve({ valid: true }),
}));

const day = (dayOfMonth: number) => new Date(Date.UTC(2026, 0, dayOfMonth));

const createVersion = (
  id: string,
  columns: Partial<Prisma.ProtocolUncheckedCreateInput> = {},
) =>
  prisma.protocol.create({
    data: {
      id,
      hash: `hash-${id}`,
      name: `${id}.netcanvas`,
      schemaVersion: 9,
      importedAt: day(1),
      lastModified: day(1),
      stages: [],
      codebook: { node: {}, edge: {} },
      ...columns,
    },
  });

const createInterview = (id: string, protocolId: string) =>
  prisma.interview.create({
    data: {
      id,
      startTime: day(1),
      network: { nodes: [], edges: [], ego: { _uid: 'ego', attributes: {} } },
      protocol: { connect: { id: protocolId } },
      participant: { create: { id: `participant-${id}`, identifier: id } },
    },
  });

const request = (path: string) =>
  new NextRequest(`http://localhost/api/v1/${path}`);

const List = z.object({
  data: z.array(z.looseObject({ id: z.string() })),
  meta: z.looseObject({ total: z.number() }),
});

const list = async (query = '') => {
  const response = await listInterviews(request(`interview${query}`), {
    params: Promise.resolve({ version: 'v1' }),
  });
  return List.parse(await response.json());
};

const idsOf = async (query: string) => {
  const { data, meta } = await list(query);
  expect(meta.total).toBe(data.length);
  return data.map(({ id }) => id).toSorted();
};

beforeEach(async () => {
  await prisma.interview.deleteMany();
  await prisma.participant.deleteMany();
  await prisma.protocol.deleteMany();

  await createVersion('first');
  await createInterview('one', 'first');
});

const createSecondVersion = async () => {
  await createVersion('second', {
    lineageId: 'first',
    versionNumber: 2,
    ownName: 'Second',
    name: 'Second',
    importedAt: day(2),
    liveSince: day(2),
    publishedAt: day(2),
  });
  await createInterview('two', 'second');
  await createVersion('other');
  await createInterview('three', 'other');
};

describe('an interview of a protocol with one version', () => {
  const participant = { id: 'participant-one', identifier: 'one', label: null };

  it('has only the version added in the list', async () => {
    const { data } = await list();
    expect(data).toEqual([
      {
        id: 'one',
        startTime: day(1).toISOString(),
        finishTime: null,
        finishStageId: null,
        finishOutcome: null,
        lastUpdated: expect.any(String),
        currentStep: 0,
        protocolId: 'first',
        participantId: 'participant-one',
        participant,
        protocol: { id: 'first', name: 'first.netcanvas' },
        protocolVersion: 1,
      },
    ]);
  });

  it('has only the version added on its own', async () => {
    const response = await getInterview(request('interview/one'), {
      params: Promise.resolve({ version: 'v1', interviewId: 'one' }),
    });
    expect(await response.json()).toEqual({
      data: {
        id: 'one',
        startTime: day(1).toISOString(),
        finishTime: null,
        exportTime: null,
        finishStageId: null,
        finishOutcome: null,
        lastUpdated: expect.any(String),
        currentStep: 0,
        isSynthetic: false,
        syncRevision: 0,
        network: { nodes: [], edges: [], ego: { _uid: 'ego', attributes: {} } },
        stageMetadata: null,
        protocolId: 'first',
        participantId: 'participant-one',
        participant,
        protocol: {
          id: 'first',
          name: 'first.netcanvas',
          schemaVersion: 9,
          description: null,
          codebook: { node: {}, edge: {} },
        },
        protocolVersion: 1,
      },
    });
  });

  it('keeps the name of its protocol after the own name was filled in', async () => {
    await prisma.protocol.update({
      where: { id: 'first' },
      data: { ownName: 'First' },
    });
    const { data } = await list();
    expect(data[0]).toMatchObject({ protocol: { name: 'first.netcanvas' } });
  });
});

describe('interviews of two versions', () => {
  beforeEach(createSecondVersion);

  it('have the same protocol id, and their own version', async () => {
    const { data } = await list('?protocolId=first');
    expect(data).toHaveLength(2);
    expect(data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'one',
          protocolId: 'first',
          protocol: { id: 'first', name: 'first.netcanvas' },
          protocolVersion: 1,
        }),
        expect.objectContaining({
          id: 'two',
          protocolId: 'first',
          protocol: { id: 'first', name: 'Second' },
          protocolVersion: 2,
        }),
      ]),
    );

    const response = await getInterview(request('interview/two'), {
      params: Promise.resolve({ version: 'v1', interviewId: 'two' }),
    });
    expect(await response.json()).toMatchObject({
      data: {
        protocolId: 'first',
        protocol: { id: 'first', name: 'Second' },
        protocolVersion: 2,
      },
    });
  });

  it.each([
    ['?protocolId=first', ['one', 'two']],
    ['?protocolId=second', ['one', 'two']],
    ['?protocolId=first&protocolVersion=1', ['one']],
    ['?protocolId=first&protocolVersion=2', ['two']],
    ['?protocolId=first&protocolVersion=3', []],
    ['?protocolVersion=1', ['one', 'three']],
    ['?protocolId=gone', []],
  ])('are selected by %s', async (query, expected) => {
    expect(await idsOf(query)).toEqual(expected);
  });

  it.each(['0', '-1', '1.5', 'two', '', '1e1', '99999999999'])(
    'cannot be selected by the version "%s"',
    async (version) => {
      const response = await listInterviews(
        request(`interview?protocolVersion=${version}`),
        { params: Promise.resolve({ version: 'v1' }) },
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: 'protocolVersion must be a positive integer',
      });
    },
  );
});

it('lists each protocol once, with its versions', async () => {
  await createSecondVersion();
  const response = await listProtocols(request('protocols-meta'), {
    params: Promise.resolve({ version: 'v1' }),
  });
  expect(await response.json()).toEqual([
    {
      id: 'first',
      name: 'Second',
      importedAt: day(2).toISOString(),
      lastModified: day(1).toISOString(),
      protocolVersion: 2,
      versions: [
        { protocolVersion: 2, publishedAt: day(2).toISOString() },
        { protocolVersion: 1, publishedAt: day(1).toISOString() },
      ],
    },
    {
      id: 'other',
      name: 'other.netcanvas',
      importedAt: day(1).toISOString(),
      lastModified: day(1).toISOString(),
      protocolVersion: 1,
      versions: [{ protocolVersion: 1, publishedAt: day(1).toISOString() }],
    },
  ]);
});
