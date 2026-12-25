// @vitest-environment jsdom
import { Blob as NodeBlob } from 'node:buffer';

import { fireEvent, render, screen } from '@testing-library/react';
import { Layer } from 'effect';
import { strFromU8, unzipSync } from 'fflate';
import { beforeEach, expect, it, vi } from 'vitest';

import { withInterfaceText } from '@codaco/interview/supplied-wording';
import {
  createDefaultFinishSessionStage,
  createNetcanvasReader,
  createProtocolObjectId,
  CurrentProtocolSchema,
  loadNetcanvasArchive,
} from '@codaco/protocol-validation';
import { POST } from '~/app/api/export-interviews/batch/route';
import { GET } from '~/app/api/protocol-versions/[versionId]/file/route';
import ShowInFresco from '~/app/dashboard/protocols/_components/testing/ShowInFresco';
import { ExportProgressProvider } from '~/components/ExportProgressProvider';
import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';

import '../../../../../vitest.setup';
import { ExportInterviewsDialog } from '../ExportInterviewsDialog';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
vi.mock('next/server', () => ({ after: vi.fn() }));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/lib/activityFeed', () => ({ addEvent: vi.fn() }));
vi.mock('~/lib/cache', () => ({
  safeCacheTag: vi.fn(),
  safeRevalidateTag: vi.fn(),
  safeUpdateTag: vi.fn(),
}));
vi.mock('~/lib/auth/guards', () => ({
  requireApiAuth: () =>
    Promise.resolve({ user: { userId: 'u', username: 'ada' } }),
}));
vi.mock('~/lib/posthog-client', () => ({ captureClientException: vi.fn() }));
vi.mock('~/lib/posthog-server', () => ({
  captureException: vi.fn(),
  flushPostHog: vi.fn(),
}));
vi.mock('~/lib/storage/layers/StorageLayer', () => ({
  getStorageLayer: () => Promise.resolve(Layer.empty),
}));

const KEY_VALUE = 'not-a-real-key-value';
const localization = { defaultLocale: 'en', locales: ['en'] };
const design = CurrentProtocolSchema.parse(
  withInterfaceText({
    schemaVersion: 9,
    name: 'Study',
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

const createVersion = (id: string, versionNumber: number) =>
  prisma.protocol.create({
    data: {
      id,
      lineageId: 'first',
      versionNumber,
      hash: `hash-${id}`,
      name: 'Study',
      schemaVersion: 9,
      lastModified: new Date(),
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- validated stages are plain JSON; only the compile-time brand differs
      stages: design.stages as Prisma.InputJsonValue,
      codebook: design.codebook,
      localization: design.localization,
      interfaceText: design.interfaceText ?? Prisma.DbNull,
      assetManifest: { token: { type: 'apikey', name: 'Map token' } },
      assets: {
        connectOrCreate: {
          where: { assetId: 'token' },
          create: {
            key: 'key-token',
            assetId: 'token',
            name: 'Map token',
            type: 'apikey',
            url: '',
            size: 0,
            value: KEY_VALUE,
          },
        },
      },
    },
  });

const createInterview = (id: string, protocolId: string, isSynthetic = false) =>
  prisma.interview.create({
    data: {
      id,
      isSynthetic,
      network: {
        nodes: [],
        edges: [],
        ego: { _uid: `ego-${id}`, attributes: {} },
      },
      protocol: { connect: { id: protocolId } },
      participant: { create: { identifier: `case-${id}` } },
    },
  });

const downloads: { name: string; blob: Blob | undefined }[] = [];

beforeEach(async () => {
  await prisma.interview.deleteMany();
  await prisma.participant.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
  await createVersion('first', 1);
  await createVersion('second', 2);
  await createInterview('real', 'first');
  await createInterview('test', 'second', true);

  localStorage.clear();
  downloads.length = 0;
  let latest: Blob | undefined;
  URL.createObjectURL = (blob) => {
    if (blob instanceof Blob) latest = blob;
    return 'blob:export';
  };
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push({ name: this.download, blob: latest });
  });
  // The Blob of jsdom has no stream(), which the route of a protocol file uses.
  vi.stubGlobal('Blob', NodeBlob);
  // Only the network between the browser and the two routes is replaced.
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    const versionId = /^\/api\/protocol-versions\/([^/]+)\/file$/.exec(
      url,
    )?.[1];
    // jsdom's AbortSignal is not the one that Request accepts.
    const { signal: _signal, ...request } = init ?? {};
    return versionId
      ? GET(new Request(`http://localhost${url}`), {
          params: Promise.resolve({ versionId }),
        })
      : POST(new Request(`http://localhost${url}`, request));
  });
});

/** Makes the choices in the dialog, and gives the files that are downloaded. */
const exportWith = async (...switches: string[]) => {
  render(
    <ShowInFresco>
      <ExportProgressProvider>
        <ExportInterviewsDialog
          open
          handleCancel={vi.fn()}
          interviewIds={['real', 'test']}
        />
      </ExportProgressProvider>
    </ShowInFresco>,
  );
  for (const name of switches) {
    fireEvent.click(screen.getByRole('switch', { name }));
  }
  fireEvent.click(screen.getByRole('button', { name: 'Start export process' }));
  await screen.findByText(/^Your export has downloaded\./, undefined, {
    timeout: 5_000,
  });
  expect(downloads).toHaveLength(1);
  expect(downloads[0]?.name).toMatch(/^fresco-export-.*\.zip$/);
  const bytes = await downloads[0]?.blob?.arrayBuffer();
  if (!bytes) throw new Error('Expected an archive');
  return unzipSync(new Uint8Array(bytes));
};

const protocolFiles = (files: Record<string, Uint8Array>) =>
  Object.keys(files).filter((name) => name.endsWith('.netcanvas'));

const exportedInterviews = async () =>
  (
    await prisma.interview.findMany({
      where: { exportTime: { not: null } },
      orderBy: { id: 'asc' },
    })
  ).map(({ id }) => id);

it('downloads the protocol file of each version when a person asks for it', async () => {
  const files = await exportWith(
    'Include protocol files',
    'Leave out test interviews',
  );

  expect(protocolFiles(files)).toEqual([
    'Study_v1.netcanvas',
    'Study_v2.netcanvas',
  ]);
  const file = files['Study_v1.netcanvas'];
  if (!file) throw new Error('Expected the file of version 1');
  const protocol = await createNetcanvasReader(
    await loadNetcanvasArchive(file),
  ).readProtocol();
  expect(protocol).toMatchObject({
    name: 'Study',
    // The dialog says that the values of API keys are in these files.
    assetManifest: { token: { value: KEY_VALUE } },
  });
  expect(await exportedInterviews()).toEqual(['real', 'test']);
});

it('downloads neither protocol files nor test interviews until a person asks', async () => {
  const files = await exportWith();

  expect(protocolFiles(files)).toEqual([]);
  expect(strFromU8(files['protocols.csv'] ?? new Uint8Array())).toMatch(
    /^networkCanvasSessionID[^\n]*\nreal,first,1,[^\n]*$/,
  );
  expect(Object.keys(files).some((name) => name.includes('test'))).toBe(false);
  expect(screen.getByText(/1 test interview was left out\.$/)).toBeTruthy();
  expect(await exportedInterviews()).toEqual(['real']);
});
