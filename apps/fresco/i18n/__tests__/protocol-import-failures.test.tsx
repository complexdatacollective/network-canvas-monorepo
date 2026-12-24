import { createHash } from 'node:crypto';

import { Toast } from '@base-ui/react/toast';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppI18nProvider } from '@codaco/app-i18n/react';
import { Toaster } from '@codaco/fresco-ui/Toast';
import { withInterfaceText } from '@codaco/interview/supplied-wording';
import {
  createDefaultFinishSessionStage,
  createProtocolObjectId,
} from '@codaco/protocol-validation';
import { useProtocolImport } from '~/hooks/useProtocolImport';
import { frescoLocales } from '~/i18n/locales';
import {
  captureClientEvent,
  captureClientException,
} from '~/lib/posthog-client';
import { frescoCatalogSource } from '~/src/locales/catalogs';

const { inspectImport, importProtocol, uploadAssets, cleanupUploadedFiles } =
  vi.hoisted(() => ({
    inspectImport: vi.fn(),
    importProtocol: vi.fn(),
    uploadAssets: vi.fn(),
    cleanupUploadedFiles: vi.fn(),
  }));
vi.mock('~/actions/importProtocol', () => ({ inspectImport, importProtocol }));
vi.mock('~/actions/protocols', () => ({ cleanupUploadedFiles }));
vi.mock('~/lib/uploadAssets', () => ({
  uploadAssets,
}));
vi.mock('~/lib/posthog-client', () => ({
  captureClientEvent: vi.fn(),
  captureClientException: vi.fn(),
}));

function ImportButton({ files }: { files: File[] }) {
  const { importProtocols } = useProtocolImport();
  return <button onClick={() => importProtocols(files)}>Start import</button>;
}
// Loaded up front, so every render and formatter below has Spanish
// synchronously.
await frescoCatalogSource.load('es');

const view = (locale: string, file: File | File[]) => (
  <AppI18nProvider
    locale={locale}
    locales={frescoLocales}
    messages={frescoCatalogSource.peek(locale)}
  >
    <Toast.Provider>
      <ImportButton files={Array.isArray(file) ? file : [file]} />
      <Toaster />
    </Toast.Provider>
  </AppI18nProvider>
);

async function archiveFile(
  contents: string,
  fileName = 'fixture.netcanvas',
  files: Record<string, string> = {},
) {
  const zip = new JSZip();
  zip.file('protocol.json', contents);
  for (const [name, fileContents] of Object.entries(files)) {
    zip.file(`assets/${name}`, fileContents);
  }
  return new File([await zip.generateAsync({ type: 'arraybuffer' })], fileName);
}

beforeEach(() => {
  vi.clearAllMocks();
  inspectImport.mockResolvedValue({ status: 'new', filesToUpload: [] });
  importProtocol.mockResolvedValue({ status: 'imported' });
  uploadAssets.mockResolvedValue([
    {
      name: 'fixture.netcanvas',
      key: 'fixture-key',
    },
  ]);
});

describe('truthful protocol import failure messages', () => {
  it.each(['lookup', 'upload', 'save'])(
    'does not blame a valid protocol for a rejected %s request and permits retry',
    async (operation) => {
      const file = await archiveFile(
        JSON.stringify(
          withInterfaceText({
            schemaVersion: 9,
            name: 'Fixture',
            lastModified: '2026-09-05T00:00:00.000Z',
            // A schema-9 protocol ends at a finish stage.
            stages: [
              createDefaultFinishSessionStage({
                id: createProtocolObjectId(),
                localization: { defaultLocale: 'en', locales: ['en'] },
              }),
            ],
            codebook: { node: {}, edge: {}, ego: {} },
            localization: { defaultLocale: 'en', locales: ['en'] },
            assetManifest: {},
          }),
        ),
      );
      const failing =
        operation === 'lookup'
          ? inspectImport
          : operation === 'upload'
            ? uploadAssets
            : importProtocol;
      failing.mockRejectedValueOnce(new Error('Network request failed'));
      const { rerender } = render(view('en', file));
      fireEvent.click(screen.getByRole('button', { name: 'Start import' }));
      await waitFor(() => expect(failing).toHaveBeenCalledTimes(1));
      expect(
        await screen.findByText(
          'The protocol could not be imported. Check your connection and storage configuration, then try again.',
        ),
      ).toBeVisible();
      expect(
        screen.queryByText(
          'The uploaded file does not contain a valid protocol.',
        ),
      ).not.toBeInTheDocument();
      rerender(view('es', file));
      expect(
        screen.getByText(
          'No se pudo importar el protocolo. Comprueba tu conexión y la configuración del almacenamiento e inténtalo de nuevo.',
        ),
      ).toBeVisible();
      fireEvent.click(
        screen.getByRole('button', { name: 'Volver a intentarlo' }),
      );
      expect(
        await screen.findByText('Protocolo importado correctamente'),
      ).toBeVisible();
      await waitFor(() => expect(failing).toHaveBeenCalledTimes(2));
    },
  );

  it.each([
    [
      'non-archive',
      async () => new File(['not a zip archive'], 'fixture.netcanvas'),
      "This file isn't a Network Canvas protocol. Check that you chose the right file, and that it finished downloading.",
    ],
    [
      'damaged JSON',
      () => archiveFile('{broken json'),
      "This protocol's contents are damaged and cannot be read. Try a backup, or the copy you originally downloaded.",
    ],
  ])(
    'uses the owning-package explanation for %s before making server calls',
    async (_name, fileFactory, message) => {
      render(view('en', await fileFactory()));
      fireEvent.click(screen.getByRole('button', { name: 'Start import' }));
      expect(await screen.findByText(message)).toBeVisible();
      expect(inspectImport).not.toHaveBeenCalled();
      expect(uploadAssets).not.toHaveBeenCalled();
    },
  );

  it('reports a damaged file as a refusal only', async () => {
    render(view('en', await archiveFile('{broken json')));
    fireEvent.click(screen.getByRole('button', { name: 'Start import' }));
    expect(
      await screen.findByText(
        "This protocol's contents are damaged and cannot be read. Try a backup, or the copy you originally downloaded.",
      ),
    ).toBeVisible();
    expect(captureClientEvent).toHaveBeenCalledWith('ProtocolImportFailed', {
      reason: 'damagedJson',
    });
    expect(captureClientException).not.toHaveBeenCalled();
  });

  // A protocol as schema 8's own validation accepts it; at schema 7 it has
  // no name, which the upgrade to schema 8 adds.
  const legacyProtocol = (schemaVersion: 7 | 8) => ({
    schemaVersion,
    ...(schemaVersion === 8 ? { name: 'Fixture' } : {}),
    lastModified: '2026-09-05T00:00:00.000Z',
    assetManifest: {},
    codebook: {
      node: {
        person: {
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {},
        },
      },
      edge: {},
      ego: {},
    },
    stages: [
      {
        id: 'stage-info',
        type: 'Information',
        label: 'Information',
        title: 'Information',
        items: [{ id: 'item', type: 'text', content: 'Hello' }],
      },
    ],
  });
  const schema8Protocol = () => archiveFile(JSON.stringify(legacyProtocol(8)));

  it('imports a schema 8 protocol unchanged, at schema 8, without asking', async () => {
    render(view('en', await schema8Protocol()));
    fireEvent.click(screen.getByRole('button', { name: 'Start import' }));

    await waitFor(() => expect(importProtocol).toHaveBeenCalledTimes(1));
    const [{ protocol }] = importProtocol.mock.calls[0] as [
      { protocol: { schemaVersion: number; stages: { id: string }[] } },
    ];
    expect(protocol.schemaVersion).toBe(8);
    // Kept as it was: an upgrade would have added a finish stage.
    expect(protocol.stages.map((stage) => stage.id)).toEqual(['stage-info']);
    expect(captureClientException).not.toHaveBeenCalled();
  });

  it('brings a schema 7 protocol up to schema 8, and no further, without asking', async () => {
    const file = await archiveFile(JSON.stringify(legacyProtocol(7)));
    render(view('en', file));
    fireEvent.click(screen.getByRole('button', { name: 'Start import' }));

    await waitFor(() => expect(importProtocol).toHaveBeenCalledTimes(1));
    const [{ protocol }] = importProtocol.mock.calls[0] as [
      { protocol: { schemaVersion: number; name: string } },
    ];
    expect(protocol.schemaVersion).toBe(8);
    // Schema 8 requires a name, which the upgrade takes from the file name.
    expect(protocol.name).toBe('fixture');
    expect(captureClientException).not.toHaveBeenCalled();
  });

  it('refuses a protocol older than schema 7', async () => {
    const file = await archiveFile(
      JSON.stringify({
        schemaVersion: 6,
        lastModified: '2026-09-05T00:00:00.000Z',
        assetManifest: {},
        codebook: { node: {}, edge: {}, ego: {} },
        stages: [],
      }),
    );
    render(view('en', file));
    fireEvent.click(screen.getByRole('button', { name: 'Start import' }));

    expect(
      await screen.findByText(
        'Protocol version not supported. Fresco supports versions 7, 8, and 9.',
      ),
    ).toBeVisible();
    expect(inspectImport).not.toHaveBeenCalled();
    expect(importProtocol).not.toHaveBeenCalled();
  });

  it('imports a protocol at the current schema as it is', async () => {
    const file = await archiveFile(
      JSON.stringify(
        withInterfaceText({
          schemaVersion: 9,
          name: 'Fixture',
          lastModified: '2026-09-05T00:00:00.000Z',
          stages: [
            createDefaultFinishSessionStage({
              id: createProtocolObjectId(),
              localization: { defaultLocale: 'en', locales: ['en'] },
            }),
          ],
          codebook: { node: {}, edge: {}, ego: {} },
          localization: { defaultLocale: 'en', locales: ['en'] },
          assetManifest: {},
        }),
      ),
    );
    render(view('en', file));
    fireEvent.click(screen.getByRole('button', { name: 'Start import' }));

    await waitFor(() => expect(importProtocol).toHaveBeenCalledTimes(1));
    const [{ protocol }] = importProtocol.mock.calls[0] as [
      { protocol: { schemaVersion: number } },
    ];
    expect(protocol.schemaVersion).toBe(9);
  });
});

describe('importing a protocol with files', () => {
  const image = (id: string, source = `${id}.png`) => ({
    id,
    type: 'image',
    name: id,
    source,
  });
  const fileWithImages = (storedSource?: string) =>
    archiveFile(
      JSON.stringify(
        withInterfaceText({
          schemaVersion: 9,
          name: 'Fixture',
          lastModified: '2026-09-05T00:00:00.000Z',
          stages: [
            createDefaultFinishSessionStage({
              id: createProtocolObjectId(),
              localization: { defaultLocale: 'en', locales: ['en'] },
            }),
          ],
          codebook: { node: {}, edge: {}, ego: {} },
          localization: { defaultLocale: 'en', locales: ['en'] },
          assetManifest: {
            fresh: image('fresh'),
            stored: image('stored', storedSource),
            token: { id: 'token', type: 'apikey', name: 'Key', value: 'value' },
          },
        }),
      ),
      'fixture.netcanvas',
      { 'fresh.png': 'fresh', 'stored.png': 'stored' },
    );
  const sha256 = (contents: string) =>
    createHash('sha256').update(contents).digest('hex');
  const start = async (storedSource?: string) => {
    render(view('en', await fileWithImages(storedSource)));
    fireEvent.click(screen.getByRole('button', { name: 'Start import' }));
  };
  const uploadedNames: string[][] = [];
  const EXISTS =
    'Protocol already exists. Delete the existing protocol first before importing again.';

  beforeEach(() => {
    vi.stubGlobal('isSecureContext', true);
    uploadedNames.length = 0;
    uploadAssets.mockImplementation((files: File[]) => {
      uploadedNames.push(files.map(({ name }) => name));
      return Promise.resolve(
        files.map(({ name }) => ({ name, key: `key of ${name}`, size: 5 })),
      );
    });
    cleanupUploadedFiles.mockResolvedValue({ error: null });
    inspectImport.mockResolvedValue({
      status: 'resembles',
      candidates: [],
      canBeSeparate: true,
      filesToUpload: ['fresh'],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('uploads only the files that Fresco does not have', async () => {
    await start();
    expect(
      await screen.findByText('Protocol imported successfully'),
    ).toBeVisible();

    const protocol = expect.objectContaining({ name: 'Fixture' });
    expect(inspectImport).toHaveBeenCalledExactlyOnceWith({
      protocol,
      files: [
        { assetId: 'fresh', sha256: sha256('fresh') },
        { assetId: 'stored', sha256: sha256('stored') },
      ],
    });
    expect(uploadedNames).toEqual([['fixture.netcanvas'], ['fresh.png']]);
    expect(importProtocol).toHaveBeenCalledExactlyOnceWith({
      protocol,
      files: [
        {
          source: 'uploaded',
          assetId: 'fresh',
          key: 'key of fresh.png',
          size: 5,
        },
        { source: 'stored', assetId: 'stored', sha256: sha256('stored') },
      ],
      target: {
        kind: 'separate',
        requestId: expect.any(String),
        originalFileKey: 'key of fixture.netcanvas',
      },
    });
    expect(cleanupUploadedFiles).not.toHaveBeenCalled();
  });

  it('gives each resource its own upload when two have the same file name', async () => {
    inspectImport.mockResolvedValue({
      status: 'new',
      filesToUpload: ['fresh', 'stored'],
    });
    let uploads = 0;
    uploadAssets.mockImplementation((files: File[]) =>
      Promise.resolve(
        files.map(({ name }) => ({ name, key: `${(uploads += 1)}`, size: 5 })),
      ),
    );
    await start('fresh.png');
    expect(
      await screen.findByText('Protocol imported successfully'),
    ).toBeVisible();
    expect(importProtocol).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        files: [
          { source: 'uploaded', assetId: 'fresh', key: '2', size: 5 },
          { source: 'uploaded', assetId: 'stored', key: '3', size: 5 },
        ],
      }),
    );
  });

  it('says nothing about the contents where the browser cannot hash', async () => {
    vi.stubGlobal('isSecureContext', false);
    inspectImport.mockResolvedValue({
      status: 'new',
      filesToUpload: ['fresh', 'stored'],
    });
    await start();
    expect(
      await screen.findByText('Protocol imported successfully'),
    ).toBeVisible();
    expect(inspectImport).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        files: [
          { assetId: 'fresh', sha256: null },
          { assetId: 'stored', sha256: null },
        ],
      }),
    );
  });

  it.each([
    { status: 'alreadyHere' },
    { status: 'resembles', canBeSeparate: false },
  ])('uploads nothing for a protocol that is here: %o', async (inspection) => {
    inspectImport.mockResolvedValue(inspection);
    await start();
    expect(await screen.findByText(EXISTS)).toBeVisible();
    expect(uploadAssets).not.toHaveBeenCalled();
    expect(importProtocol).not.toHaveBeenCalled();
  });

  it.each(['alreadyHere', 'hashTaken'])(
    'deletes its uploads when somebody else was faster: %s',
    async (status) => {
      importProtocol.mockResolvedValue({ status });
      await start();
      expect(await screen.findByText(EXISTS)).toBeVisible();
      expect(cleanupUploadedFiles).toHaveBeenCalledExactlyOnceWith([
        'key of fixture.netcanvas',
        'key of fresh.png',
      ]);
      expect(captureClientException).not.toHaveBeenCalled();
    },
  );

  it('does not say that a protocol was imported when it was not', async () => {
    importProtocol.mockResolvedValue({ status: 'filesGone' });
    await start();
    expect(
      await screen.findByText(
        'The protocol could not be imported. Check your connection and storage configuration, then try again.',
      ),
    ).toBeVisible();
    expect(cleanupUploadedFiles).toHaveBeenCalledOnce();
    expect(captureClientException).toHaveBeenCalledOnce();
  });
});
