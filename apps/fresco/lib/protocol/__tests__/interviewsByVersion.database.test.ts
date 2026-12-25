import { NextRequest } from 'next/server';
import { SuperJSON } from 'superjson';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { withInterfaceText } from '@codaco/interview/supplied-wording';
import {
  createDefaultFinishSessionStage,
  createProtocolObjectId,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import {
  createInterview,
  getIncompleteInterviewUrlData,
} from '~/actions/interviews';
import { mapInterviewPayload } from '~/app/(interview)/interview/[interviewId]/mapInterviewPayload';
import { GET } from '~/app/(interview)/onboard/[protocolId]/route';
import { searchParamsCache } from '~/app/dashboard/_components/InterviewsTable/searchParams';
import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { setLimitInterviewsCookie } from '~/lib/limitInterviewsCookie';
import {
  getInterviewById,
  getProtocolVersionOptions,
  getInterviews,
  type GetInterviewByIdQuery,
  type GetInterviewsQuery,
} from '~/queries/interviews';
import { getProtocols, type GetProtocolsQuery } from '~/queries/protocols';
import { hasProtocols } from '~/queries/storageProvider';
import { getSummaryStatistics } from '~/queries/summaryStatistics';

const { cookieValues, settings } = vi.hoisted(() => ({
  cookieValues: new Map<string, string>(),
  settings: { allowAnonymousRecruitment: true, limitInterviews: false },
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }));
vi.mock('next/headers', () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) => {
        const value = cookieValues.get(name);
        return value === undefined ? undefined : { name, value };
      },
      set: (name: string, value: string) => cookieValues.set(name, value),
    }),
}));
vi.mock('~/lib/auth/guards', () => ({
  requireApiAuth: () =>
    Promise.resolve({ user: { userId: 'u', username: 'ada' } }),
}));
vi.mock('~/lib/activityFeed', () => ({ addEvent: vi.fn() }));
vi.mock('~/lib/cache', () => ({
  safeCacheTag: vi.fn(),
  safeRevalidateTag: vi.fn(),
  safeUpdateTag: vi.fn(),
}));
vi.mock('~/queries/appSettings', () => ({
  getAppSetting: (key: keyof typeof settings) => Promise.resolve(settings[key]),
}));

const localization = { defaultLocale: 'en', locales: ['en'] };
const design = CurrentProtocolSchema.parse(
  withInterfaceText({
    schemaVersion: 9,
    name: 'Fixture',
    stages: [
      createDefaultFinishSessionStage({
        id: createProtocolObjectId(),
        localization,
      }),
    ],
    codebook: { node: {}, edge: {}, ego: {} },
    localization,
    assetManifest: {},
  }),
);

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
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- validated stages are plain JSON; only the compile-time brand differs
      stages: design.stages as Prisma.InputJsonValue,
      codebook: design.codebook,
      localization: design.localization,
      interfaceText: design.interfaceText ?? Prisma.DbNull,
      ...columns,
    },
  });

/** A protocol stored before versions existed, with a second version. */
const createTwoVersions = async () => {
  await createVersion('first');
  await createVersion('second', {
    lineageId: 'first',
    versionNumber: 2,
    ownName: 'Second name',
    liveSince: day(2),
    publishedAt: day(2),
  });
};

const createStoredInterview = (
  protocolId: string,
  identifier: string,
  finishTime: Date | null = null,
) =>
  prisma.interview.create({
    data: {
      network: { nodes: [], edges: [], ego: { _uid: 'ego', attributes: {} } },
      finishTime,
      protocol: { connect: { id: protocolId } },
      participant: { create: { identifier } },
    },
  });

const onboard = async (protocolId: string) => {
  const response = await GET(
    new NextRequest(`http://localhost:3000/onboard/${protocolId}`),
    { params: Promise.resolve({ protocolId }) },
  );
  return new URL(response.headers.get('location') ?? '').pathname;
};

beforeEach(async () => {
  await prisma.interview.deleteMany();
  await prisma.participant.deleteMany();
  await prisma.protocolDraft.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.user.deleteMany();
  cookieValues.clear();
  settings.limitInterviews = false;
});

describe('a new interview', () => {
  it.each(['first', 'second'])(
    'uses the live version when its link has the id %s',
    async (protocolId) => {
      await createTwoVersions();

      const { createdInterviewId } = await createInterview({ protocolId });

      const interview = await prisma.interview.findUniqueOrThrow({
        where: { id: createdInterviewId ?? '' },
      });
      expect(interview.protocolId).toBe('second');
    },
  );

  it('has no protocol when the id in its link names no version', async () => {
    await createTwoVersions();
    expect(await createInterview({ protocolId: 'gone' })).toMatchObject({
      errorType: 'no-protocol',
    });
  });
});

describe('the limit of one interview for each browser', () => {
  beforeEach(() => {
    settings.limitInterviews = true;
  });

  it.each(['first', 'second'])(
    'still applies to a cookie from before versions existed, for a link with the id %s',
    async (protocolId) => {
      await createVersion('first');
      const { id } = await createStoredInterview('first', 'p', day(1));
      cookieValues.set('first', id);
      await createVersion('second', {
        lineageId: 'first',
        versionNumber: 2,
        liveSince: day(2),
      });

      expect(await onboard(protocolId)).toBe(`/interview/${id}`);
      expect(await prisma.interview.count()).toBe(1);
    },
  );

  it('applies to an interview of a later version', async () => {
    await createTwoVersions();
    const { id } = await createStoredInterview('second', 'p', day(3));
    await setLimitInterviewsCookie('first', id);

    expect(await onboard('first')).toBe(`/interview/${id}`);
  });

  it('does not apply to an interview of another protocol, or to one in progress', async () => {
    await createTwoVersions();
    await createVersion('other');
    const other = await createStoredInterview('other', 'p', day(3));
    const unfinished = await createStoredInterview('first', 'q');

    cookieValues.set('first', other.id);
    expect(await onboard('first')).not.toBe(`/interview/${other.id}`);
    cookieValues.set('first', unfinished.id);
    expect(await onboard('first')).not.toBe(`/interview/${unfinished.id}`);
  });
});

describe('the interview that a participant opens', () => {
  it('has the design of its own version, and nothing about its publication', async () => {
    await prisma.user.create({ data: { id: 'publisher', username: 'ada' } });
    await createVersion('first', {
      versionNote: 'private note',
      publishedById: 'publisher',
      publishedAt: day(1),
      ownName: 'private name',
      assetManifest: { secret: { type: 'image', name: 'private resource' } },
      originalFileKey: 'private-key',
      originalFileUrl: '/api/assets/private-key',
    });
    await createVersion('second', {
      lineageId: 'first',
      versionNumber: 2,
      liveSince: day(2),
    });
    const { id } = await createStoredInterview('first', 'p');

    const stored = await getInterviewById(id);
    expect(stored).not.toMatch(/private|publisher|assetManifest|versionNote/);

    const mapped = mapInterviewPayload(
      SuperJSON.parse<NonNullable<GetInterviewByIdQuery>>(stored ?? ''),
    );
    if (!mapped.success) throw new Error('Expected a readable interview');
    expect(mapped.payload.protocol).toMatchObject({
      id: 'first',
      hash: 'hash-first',
      stages: design.stages,
    });
  });
});

describe('the lists of the dashboard', () => {
  it('have each protocol once, with its versions', async () => {
    await createTwoVersions();
    await createVersion('other');
    await createStoredInterview('first', 'p');
    await createStoredInterview('second', 'q', day(3));

    const protocols = SuperJSON.parse<GetProtocolsQuery>(await getProtocols());

    expect(protocols.map(({ id }) => id).toSorted()).toEqual([
      'first',
      'other',
    ]);
    const protocol = protocols.find(({ id }) => id === 'first');
    expect(protocol).toMatchObject({
      name: 'Second name',
      liveVersionId: 'second',
      versionNumber: 2,
    });
    expect(protocol?.interviews).toHaveLength(2);
    expect(
      protocol?.versions.map(({ id, versionNumber, name, interviews }) => [
        id,
        versionNumber,
        name,
        interviews.length,
      ]),
    ).toEqual([
      ['second', 2, 'Second name', 1],
      ['first', 1, 'first.netcanvas', 1],
    ]);
  });

  it('follow the version that was made live again', async () => {
    await createTwoVersions();
    await prisma.protocol.update({
      where: { id: 'first' },
      data: { liveSince: day(3) },
    });
    const [protocol] = SuperJSON.parse<GetProtocolsQuery>(await getProtocols());
    expect(protocol).toMatchObject({ liveVersionId: 'first' });
  });

  it('count the interviews and the participants of every version', async () => {
    await createTwoVersions();
    await createStoredInterview('first', 'p', day(3));
    await createStoredInterview('second', 'q');
    await prisma.participant.create({ data: { identifier: 'waiting' } });
    expect(await getSummaryStatistics()).toEqual({
      interviewCount: 2,
      completedCount: 1,
      participantCount: 3,
      notStartedCount: 1,
    });
  });

  it('give the links of the interviews in progress of every version', async () => {
    await createTwoVersions();
    await createVersion('other');
    await createStoredInterview('first', 'p');
    await createStoredInterview('second', 'q');
    await createStoredInterview('second', 'finished', day(3));
    await createStoredInterview('other', 'r');

    for (const id of ['first', 'second']) {
      const { data } = await getIncompleteInterviewUrlData(id);
      expect(data.map(({ identifier }) => identifier).toSorted()).toEqual([
        'p',
        'q',
      ]);
    }
  });

  it('show the version of each interview, and filter by protocol', async () => {
    await createTwoVersions();
    await createVersion('other');
    await createStoredInterview('first', 'p');
    await createStoredInterview('second', 'q');
    await createStoredInterview('other', 'r');

    const { rows } = await getInterviews(
      searchParamsCache.parse({ iv_protocol: 'first' }),
    );
    expect(
      SuperJSON.parse<GetInterviewsQuery>(rows)
        .map(({ participant, protocol }) => [
          participant.identifier,
          protocol.lineageId,
          protocol.versionNumber,
          protocol.name,
        ])
        .toSorted(([a], [b]) => String(a).localeCompare(String(b))),
    ).toEqual([
      ['p', 'first', 1, 'first.netcanvas'],
      ['q', 'first', 2, 'Second name'],
    ]);
  });

  it('filter by some versions of a protocol, or by all of them', async () => {
    await createTwoVersions();
    await createVersion('other');
    await createStoredInterview('first', 'p');
    await createStoredInterview('second', 'q');
    await createStoredInterview('other', 'r');

    const participants = async (protocol: string) => {
      const { rows } = await getInterviews(
        searchParamsCache.parse({ iv_protocol: protocol }),
      );
      return SuperJSON.parse<GetInterviewsQuery>(rows)
        .map(({ participant }) => participant.identifier)
        .toSorted();
    };
    expect(await participants('first.1')).toEqual(['p']);
    expect(await participants('first.2,other')).toEqual(['q', 'r']);
    expect(await participants('first.1.2')).toEqual(['p', 'q']);

    // A version that is published later belongs to all versions.
    await createVersion('third', { lineageId: 'first', versionNumber: 3 });
    await createStoredInterview('third', 's');
    expect(await participants('first')).toEqual(['p', 'q', 's']);
    expect(await participants('first.1.2')).toEqual(['p', 'q']);
  });

  it('give the schema of the version of an interview', async () => {
    await createVersion('old', { schemaVersion: 8 });
    await createStoredInterview('old', 'p');
    const { rows } = await getInterviews(searchParamsCache.parse({}));
    expect(SuperJSON.parse<GetInterviewsQuery>(rows)).toMatchObject([
      { protocol: { versionNumber: 1, schemaVersion: 8 } },
    ]);
  });

  it('offer each protocol once in the filter, with its versions', async () => {
    await createTwoVersions();
    await createVersion('other', { schemaVersion: 8 });
    await createStoredInterview('first', 'p');
    await createStoredInterview('first', 'q');
    expect(await getProtocolVersionOptions()).toEqual([
      {
        lineageId: 'other',
        name: 'other',
        liveVersion: 1,
        versions: [{ versionNumber: 1, schemaVersion: 8, interviews: 0 }],
      },
      {
        lineageId: 'first',
        name: 'Second name',
        liveVersion: 2,
        versions: [
          { versionNumber: 2, schemaVersion: 9, interviews: 0 },
          { versionNumber: 1, schemaVersion: 9, interviews: 2 },
        ],
      },
    ]);
  });
});

describe('hasProtocols', () => {
  it('is true for a protocol that was never published', async () => {
    expect(await hasProtocols()).toBe(false);
    await prisma.protocolDraft.create({ data: { lineageId: 'closed' } });
    expect(await hasProtocols()).toBe(false);
    await prisma.protocolDraft.create({
      data: { lineageId: 'draft', sections: {} },
    });
    expect(await hasProtocols()).toBe(true);
  });
});
