import { Effect, Layer, Queue } from 'effect';
import { unzipSync } from 'fflate';
import { exportPipeline as legacyExportPipeline } from 'fresco-schema-8/network-exporters/pipeline';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { makeLegacyFileStreamOutputLayer } from '~/lib/export/FileStreamOutput';
import { runBatchedExport } from '~/lib/export/runBatchedExport';
import { consumeBatchStream } from '~/lib/export/streamProtocol';
import { LegacyPrismaInterviewRepository } from '~/lib/schema-8/export/InterviewRepository';
import { LegacyPrismaProtocolRepository } from '~/lib/schema-8/export/ProtocolRepository';
import { AssetStorageError } from '~/lib/storage/errors';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';
import type { FrescoExportOptions } from '~/schemas/export';

const { access, captureException, storedFiles } = vi.hoisted(() => ({
  access: { allowed: true },
  captureException: vi.fn<(error: unknown) => Promise<void>>(() =>
    Promise.resolve(),
  ),
  storedFiles: new Map<string, Uint8Array>(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }));
vi.mock('next/server', () => ({ after: vi.fn() }));
vi.mock('~/lib/cache', () => ({ safeCacheTag: vi.fn() }));
vi.mock('~/lib/auth/guards', () => ({
  requireApiAuth: () =>
    access.allowed
      ? Promise.resolve()
      : Promise.reject(new Error('Unauthorized')),
}));
vi.mock('~/lib/posthog-server', () => ({
  captureException,
  flushPostHog: () => Promise.resolve(),
}));
vi.mock('~/lib/storage/layers/StorageLayer', () => ({
  getStorageLayer: () =>
    Promise.resolve(
      Layer.succeed(AssetStorage, {
        generatePresignedUploadUrls: () => Effect.die('not used'),
        writeAsset: () => Effect.die('not used'),
        deleteAssets: () => Effect.die('not used'),
        copyAsset: () => Effect.die('not used'),
        confirmAsset: () => Effect.die('not used'),
        readAsset: (key) => {
          const file = storedFiles.get(key);
          return file
            ? Effect.succeed(file)
            : Effect.fail(
                new AssetStorageError({
                  cause: new Error('No file'),
                  userMessage: 'Failed',
                }),
              );
        },
      }),
    ),
}));

const KEY_VALUE = 'not-a-real-key-value';
const utf8 = new TextEncoder();
const text = new TextDecoder();
const day = (dayOfMonth: number) => new Date(Date.UTC(2026, 0, dayOfMonth));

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

const createVersion = (
  id: string,
  columns: Partial<Prisma.ProtocolUncheckedCreateInput> = {},
) =>
  prisma.protocol.create({
    data: {
      id,
      hash: 'shared-hash',
      name: id,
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

/** Two versions whose content differs only in what the hash leaves out. */
const createTwoVersions = async () => {
  await createVersion('first', { name: 'Study.netcanvas' });
  await createVersion('second', {
    name: 'Renamed, study',
    lineageId: 'first',
    versionNumber: 2,
  });
};

const createInterview = (
  id: string,
  protocolId: string,
  columns: { isSynthetic?: boolean } = {},
) =>
  prisma.interview.create({
    data: {
      id,
      startTime: day(3),
      network: {
        nodes: [],
        edges: [],
        ego: { _uid: `ego-${id}`, attributes: {} },
      },
      protocol: { connect: { id: protocolId } },
      participant: { create: { identifier: `case-${id}` } },
      ...columns,
    },
  });

const exportOptions: FrescoExportOptions = {
  exportGraphML: true,
  exportCSV: true,
  globalOptions: {
    useScreenLayoutCoordinates: false,
    screenLayoutHeight: 1080,
    screenLayoutWidth: 1920,
  },
};

const readFile = (versionId: string, search = '') =>
  GET(new Request(`http://localhost/${search}`), {
    params: Promise.resolve({ versionId }),
  });

const runExport = async (
  interviewIds: string[],
  options: Partial<FrescoExportOptions> = {},
) => {
  const result = await runBatchedExport(
    interviewIds,
    { ...exportOptions, ...options },
    new AbortController().signal,
    () => undefined,
  );
  const files = unzipSync(new Uint8Array(await result.blob.arrayBuffer()));
  return { ...result, files };
};

const cellsOf = (file: Uint8Array | undefined) =>
  text
    .decode(file)
    .trim()
    .split('\r\n')
    .map((line) => line.split(','));

beforeEach(async () => {
  await prisma.interview.deleteMany();
  await prisma.participant.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
  storedFiles.clear();
  access.allowed = true;
  captureException.mockClear();
  // Only the network between the browser and the two routes is replaced.
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    const versionId = /^\/api\/protocol-versions\/([^/]+)\/file$/.exec(
      url,
    )?.[1];
    return versionId
      ? readFile(decodeURIComponent(versionId))
      : POST(new Request(`http://localhost${url}`, init));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('an export of interviews with several versions', () => {
  it('gives two versions with one hash their own names and versions', async () => {
    await createTwoVersions();
    await createInterview('a', 'first');
    await createInterview('b', 'second');

    const { files, exportedIds } = await runExport(['b', 'a']);

    expect(exportedIds).toEqual(['b', 'a']);
    const names = Object.keys(files);
    const ego = (id: string) => {
      const name = names.find((file) => file.includes(`_${id}_ego`));
      const [header, row] = cellsOf(files[name ?? '']);
      return { name: row?.[3], lastColumn: header?.at(-1), last: row?.at(-1) };
    };
    expect(ego('a')).toEqual({
      name: 'Study.netcanvas',
      lastColumn: 'networkCanvasProtocolVersion',
      last: '1',
    });
    expect(text.decode(files['protocols.csv'])).toBe(
      [
        'networkCanvasSessionID,protocolId,networkCanvasProtocolVersion,networkCanvasProtocolName,schemaVersion,protocolUID',
        'b,first,2,"Renamed, study",9,shared-hash',
        'a,first,1,Study.netcanvas,9,shared-hash',
      ].join('\r\n'),
    );
    const graph = (id: string) =>
      text.decode(
        files[names.find((file) => file.endsWith(`_${id}.graphml`)) ?? ''],
      );
    expect(graph('a')).toContain('nc:protocolVersion="1"');
    expect(graph('a')).toContain('Study.netcanvas');
    expect(graph('b')).toContain('nc:protocolVersion="2"');
    expect(graph('b')).toContain('Renamed, study');
  });

  it('leaves the files of a schema 8 interview as the schema 8 exporter writes them', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: day(5) });
    await createVersion('old', {
      hash: 'old-hash',
      schemaVersion: 8,
      stages: [],
      codebook: { node: {}, edge: {}, ego: { variables: {} } },
    });
    await createInterview('a', 'old');

    const { readable, writable } = new TransformStream<
      Uint8Array,
      Uint8Array
    >();
    const writer = writable.getWriter();
    const direct = consumeBatchStream(readable, () => undefined);
    await Effect.gen(function* () {
      yield* legacyExportPipeline(
        ['a'],
        exportOptions,
        yield* Queue.unbounded(),
      );
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          LegacyPrismaInterviewRepository,
          LegacyPrismaProtocolRepository,
          makeLegacyFileStreamOutputLayer(writer),
        ),
      ),
      Effect.runPromise,
    );
    await writer.write(
      utf8.encode('data: {"type":"complete","failedSessionIds":[]}\n\n'),
    );
    await writer.close();
    const expected = Object.fromEntries((await direct).files);

    const { files } = await runExport(['a']);
    const { 'protocols.csv': protocols, ...interviewFiles } = files;

    expect(Object.keys(expected).length).toBeGreaterThan(1);
    expect(interviewFiles).toEqual(expected);
    expect(cellsOf(protocols)[1]).toEqual([
      'a',
      'old',
      '1',
      'old',
      '8',
      'old-hash',
    ]);
  });

  it('leaves out test interviews only when it is asked to', async () => {
    await createTwoVersions();
    await createInterview('real', 'first');
    await createInterview('test', 'second', { isSynthetic: true });

    const without = await runExport(['real', 'test'], {
      excludeTestInterviews: true,
    });
    expect(without.exportedIds).toEqual(['real']);
    expect(without.excludedIds).toEqual(['test']);
    expect(without.failedIds).toEqual([]);
    expect(
      Object.keys(without.files).filter((name) => name.includes('case-test')),
    ).toEqual([]);
    expect(cellsOf(without.files['protocols.csv'])).toHaveLength(2);

    const all = await runExport(['real', 'test']);
    expect(all.exportedIds).toEqual(['real', 'test']);
    expect(all.excludedIds).toEqual([]);
    expect(cellsOf(all.files['protocols.csv'])).toHaveLength(3);
  });

  it('adds one file for each version that the interviews used', async () => {
    await createTwoVersions();
    await createVersion('unused', { lineageId: 'first', versionNumber: 3 });
    const original = Uint8Array.from([80, 75, 1, 2, 3]);
    storedFiles.set('original', original);
    await prisma.protocol.update({
      where: { id: 'first' },
      data: { originalFileKey: 'original', originalFileUrl: '' },
    });
    await createInterview('a', 'first');
    await createInterview('b', 'second');
    await createInterview('c', 'first');

    const withFiles = await runExport(['a', 'b', 'c'], {
      includeProtocolFiles: true,
    });
    expect(
      Object.keys(withFiles.files).filter((name) =>
        name.endsWith('.netcanvas'),
      ),
    ).toEqual(['Study_v1.netcanvas', 'Renamed, study_v2.netcanvas']);
    expect(withFiles.files['Study_v1.netcanvas']).toEqual(original);

    const withoutFiles = await runExport(['a']);
    expect(
      Object.keys(withoutFiles.files).some((name) =>
        name.endsWith('.netcanvas'),
      ),
    ).toBe(false);
  });
});

describe('the file of a version', () => {
  const storeAsset = (assetId: string, type = 'image') =>
    prisma.asset.create({
      data: {
        key: `key-${assetId}`,
        assetId,
        name: 'map.png',
        type,
        url: '',
        size: 1,
        value: type === 'apikey' ? KEY_VALUE : null,
      },
    });

  const createVersionWithResources = async () => {
    await storeAsset('one');
    await storeAsset('two');
    await storeAsset('token', 'apikey');
    await createVersion('published', {
      assetManifest: {
        one: { type: 'image', name: 'First', source: 'map.png' },
        two: { type: 'image', name: 'Second', source: 'map.png' },
        token: { type: 'apikey', name: 'Map token' },
      },
      assets: {
        connect: [{ assetId: 'one' }, { assetId: 'two' }, { assetId: 'token' }],
      },
    });
  };

  it('is made from the stored protocol, with every resource', async () => {
    await createVersionWithResources();
    storedFiles.set('key-one', utf8.encode('first picture'));
    storedFiles.set('key-two', utf8.encode('second picture'));
    storedFiles.set('key-token', utf8.encode(KEY_VALUE));

    const response = await readFile('published');

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const bytes = new Uint8Array(await response.arrayBuffer());
    const protocol = CurrentProtocolSchema.parse(
      await createNetcanvasReader(
        await loadNetcanvasArchive(bytes),
      ).readProtocol(),
    );
    expect(protocol.stages).toEqual(design.stages);
    expect(protocol.assetManifest?.token).toMatchObject({ value: KEY_VALUE });
    const zip = await JSZip.loadAsync(bytes);
    const contentOf = async (assetId: string) => {
      const entry = protocol.assetManifest?.[assetId];
      return entry && 'source' in entry
        ? zip.file(`assets/${entry.source}`)?.async('string')
        : undefined;
    };
    expect(await contentOf('one')).toBe('first picture');
    expect(await contentOf('two')).toBe('second picture');
    // The value of the API key is in the manifest only.
    expect(zip.file(/^assets\//).map(({ name }) => name)).toEqual([
      'assets/one.png',
      'assets/two.png',
    ]);
  });

  it('is refused when a resource cannot be read, without giving the key', async () => {
    await createVersionWithResources();
    storedFiles.set('key-one', utf8.encode('first picture'));

    const response = await readFile('published');

    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain(KEY_VALUE);
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(String(captureException.mock.calls[0]?.[0])).not.toContain(
      KEY_VALUE,
    );
  });

  it('is refused with the names of the resources whose rows are missing', async () => {
    await createVersion('published', {
      assetManifest: {
        one: { type: 'image', name: 'First', source: 'map.png' },
      },
    });

    const response = await readFile('published');
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      status: 'missingFiles',
      names: ['First'],
    });
  });

  it('lacks a missing file when that was asked for, and still names it', async () => {
    await storeAsset('two');
    // An API key has no file, and its key can equal the name of any object.
    await storeAsset('one', 'apikey');
    storedFiles.set('key-one', utf8.encode('not for this protocol'));
    storedFiles.set('key-two', utf8.encode('second picture'));
    await createVersion('published', {
      assetManifest: {
        one: { type: 'image', name: 'First', source: 'map.png' },
        two: { type: 'image', name: 'Second', source: 'map.png' },
        three: { type: 'image', name: 'Third', source: 'map.png' },
      },
      assets: { connect: [{ assetId: 'one' }, { assetId: 'two' }] },
    });

    const response = await readFile('published', '?withoutMissingFiles=true');

    expect(response.status).toBe(200);
    const reader = createNetcanvasReader(
      await loadNetcanvasArchive(new Uint8Array(await response.arrayBuffer())),
    );
    const { assets, missingAssets } = await reader.readAssets();
    expect(assets.map(({ id }) => id)).toEqual(['two']);
    expect(missingAssets.map(({ name }) => name)).toEqual(['First', 'Third']);
  });

  it('is refused when a stored file cannot be read, also without its missing files', async () => {
    await createVersionWithResources();
    const response = await readFile('published', '?withoutMissingFiles=true');
    expect(response.status).toBe(500);
  });

  it('is not found for a version that does not exist', async () => {
    expect((await readFile('nothing')).status).toBe(404);
  });

  it('is given only to somebody who is signed in', async () => {
    await createVersion('published');
    access.allowed = false;

    expect((await readFile('published')).status).toBe(401);
  });
});
