import { createHash } from 'node:crypto';

import { Toast } from '@base-ui/react/toast';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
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

const {
  inspectImport,
  importProtocol,
  importNextVersion,
  uploadAssets,
  cleanupUploadedFiles,
} = vi.hoisted(() => ({
  inspectImport: vi.fn(),
  importProtocol: vi.fn(),
  importNextVersion: vi.fn(),
  uploadAssets: vi.fn(),
  cleanupUploadedFiles: vi.fn(),
}));
vi.mock('~/actions/importProtocol', () => ({
  inspectImport,
  importProtocol,
  importNextVersion,
}));
vi.mock('~/actions/protocols', () => ({ cleanupUploadedFiles }));
vi.mock('~/lib/uploadAssets', () => ({
  uploadAssets,
}));
// The dialogs load the messages of the protocol editor in this language.
vi.mock('~/i18n/FrescoI18nProvider', () => ({
  useFrescoLocale: () => ({ locale: 'en', setLocale: vi.fn() }),
}));
vi.mock('~/lib/posthog-client', () => ({
  captureClientEvent: vi.fn(),
  captureClientException: vi.fn(),
}));

const onOpenDraft = vi.fn<(lineageId: string) => void>();

const storage = { ready: true };

function ImportButton({
  files,
  target,
}: {
  files: File[];
  target?: { lineageId: string; name: string };
}) {
  const { importProtocols, dialogs } = useProtocolImport({
    storageReady: storage.ready,
    onOpenDraft,
  });
  return (
    <>
      <button onClick={() => importProtocols(files, target)}>
        Start import
      </button>
      {dialogs}
    </>
  );
}
// Loaded up front, so every render and formatter below has Spanish
// synchronously.
await frescoCatalogSource.load('es');

const view = (
  locale: string,
  file: File | File[],
  target?: { lineageId: string; name: string },
) => (
  <AppI18nProvider
    locale={locale}
    locales={frescoLocales}
    messages={frescoCatalogSource.peek(locale)}
  >
    <Toast.Provider>
      <ImportButton
        files={Array.isArray(file) ? file : [file]}
        target={target}
      />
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
  storage.ready = true;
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
      // The retry replaces the notice of the failure.
      await waitFor(() =>
        expect(
          screen.queryByText(
            'No se pudo importar el protocolo. Comprueba tu conexión y la configuración del almacenamiento e inténtalo de nuevo.',
          ),
        ).not.toBeInTheDocument(),
      );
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
  const fileWithImages = (
    storedSource?: string,
    files: Record<string, string> = {
      'fresh.png': 'fresh',
      'stored.png': 'stored',
    },
  ) =>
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
      files,
    );
  const sha256 = (contents: string) =>
    createHash('sha256').update(contents).digest('hex');
  const start = async (storedSource?: string) => {
    render(view('en', await fileWithImages(storedSource)));
    fireEvent.click(screen.getByRole('button', { name: 'Start import' }));
  };
  const uploadedNames: string[][] = [];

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
          { source: 'uploaded', assetId: 'fresh', key: '2' },
          { source: 'uploaded', assetId: 'stored', key: '3' },
        ],
      }),
    );
  });

  it('imports nothing that contains files while Fresco has no storage', async () => {
    storage.ready = false;
    await start();
    expect(
      await screen.findByText(
        'This protocol contains files. Set up file storage first.',
      ),
    ).toBeVisible();
    expect(uploadAssets).not.toHaveBeenCalled();
    expect(importProtocol).not.toHaveBeenCalled();
  });

  it('imports a protocol without files while Fresco has no storage', async () => {
    storage.ready = false;
    inspectImport.mockResolvedValue({ status: 'new', filesToUpload: [] });
    await start();
    expect(
      await screen.findByText('Protocol imported successfully'),
    ).toBeVisible();
    expect(uploadAssets).not.toHaveBeenCalled();
    expect(importProtocol).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        target: {
          kind: 'separate',
          requestId: expect.any(String),
          originalFileKey: undefined,
        },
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

  const HERE = {
    status: 'alreadyHere',
    lineageId: 'stored-lineage',
    name: 'Stored protocol',
    versionNumber: 3,
  };
  const SAME_AS_VERSION_3 =
    '“fixture.netcanvas” is the same as version 3 of “Stored protocol”, so it was not imported again.';
  const stored = {
    lineageId: 'stored-lineage',
    name: 'Stored protocol',
    liveVersion: 3,
    reasons: ['name'],
  };
  const resembles = {
    status: 'resembles',
    candidates: [stored],
    canBeSeparate: true,
    filesToUpload: ['fresh'],
  };
  const nothingMissing = { files: [], issues: [] };
  const importDialog = () =>
    screen.findByRole('dialog', {
      name: 'This file resembles “Stored protocol”',
    });
  const choose = async (option?: RegExp) => {
    const dialog = await importDialog();
    if (option) {
      fireEvent.click(within(dialog).getByRole('option', { name: option }));
    }
    fireEvent.click(within(dialog).getByRole('button', { name: 'Import' }));
  };

  it('says that a file is already here, and uploads nothing', async () => {
    inspectImport.mockResolvedValue(HERE);
    await start();
    expect(await screen.findByText('Already here')).toBeVisible();
    expect(screen.getByText(SAME_AS_VERSION_3)).toBeVisible();
    expect(uploadAssets).not.toHaveBeenCalled();
    expect(importProtocol).not.toHaveBeenCalled();
    expect(captureClientException).not.toHaveBeenCalled();
  });

  it.each([
    [HERE, SAME_AS_VERSION_3],
    [
      { status: 'hashTaken' },
      'A schema 8 protocol with the same content as “fixture.netcanvas” is stored already, so the file was not imported.',
    ],
  ])(
    'deletes its uploads when somebody else was faster: %o',
    async (outcome, notice) => {
      importProtocol.mockResolvedValue(outcome);
      await start();
      expect(await screen.findByText(notice)).toBeVisible();
      expect(cleanupUploadedFiles).toHaveBeenCalledExactlyOnceWith([
        'key of fixture.netcanvas',
        'key of fresh.png',
      ]);
      expect(captureClientException).not.toHaveBeenCalled();
    },
  );

  it('asks how to import a file that resembles a protocol, and makes it the next version', async () => {
    inspectImport.mockResolvedValue(resembles);
    importNextVersion.mockResolvedValue({
      status: 'draftReplaced',
      lineageId: 'stored-lineage',
      missing: nothingMissing,
      savedCopy: { lineageId: 'copy', name: 'Stored protocol (saved copy)' },
    });
    await start();
    expect(await importDialog()).toHaveTextContent(
      'The protocol in “fixture.netcanvas” has the same name as “Stored protocol”, but its content is different.',
    );
    expect(uploadAssets).not.toHaveBeenCalled();
    await choose();

    expect(
      await screen.findByText(
        '“fixture.netcanvas” is now the draft of “Stored protocol”. The changes in the previous draft were saved as “Stored protocol (saved copy)”.',
      ),
    ).toBeVisible();
    expect(importNextVersion).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        lineageId: 'stored-lineage',
        authoringLocale: undefined,
      }),
    );
    // Only a published version keeps the file that it was imported from.
    expect(uploadedNames).toEqual([['fresh.png']]);
    expect(importProtocol).not.toHaveBeenCalled();
  });

  it('lists the problems of a file that becomes the next version by the stage that has them', async () => {
    inspectImport.mockResolvedValue(resembles);
    importNextVersion.mockResolvedValue({
      status: 'draftReplaced',
      lineageId: 'stored-lineage',
      missing: {
        files: [],
        issues: [{ path: ['stages', 0, 'label'], message: 'Required' }],
      },
      savedCopy: null,
    });
    await start();
    await choose();

    const dialog = await screen.findByRole('dialog', {
      name: '“Stored protocol” was imported as a draft',
    });
    expect(
      within(dialog).getByRole('list', { name: 'Stage “Finish Interview”' }),
    ).toBeVisible();
  });

  it('imports a file that resembles a protocol as a separate one', async () => {
    inspectImport.mockResolvedValue(resembles);
    await start();
    await choose(/^As a separate protocol/);
    expect(
      await screen.findByText('Protocol imported successfully'),
    ).toBeVisible();
    expect(importNextVersion).not.toHaveBeenCalled();
    expect(importProtocol).toHaveBeenCalledOnce();
  });

  it('does not offer a separate protocol that cannot be stored', async () => {
    inspectImport.mockResolvedValue({ ...resembles, canBeSeparate: false });
    await start();
    const dialog = await importDialog();
    expect(
      within(dialog).getByRole('option', { name: /^As a separate protocol/ }),
    ).toBeDisabled();
  });

  it('imports nothing when the question is cancelled', async () => {
    inspectImport.mockResolvedValue(resembles);
    await start();
    const dialog = await importDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(screen.queryByText('Importing protocol...')).not.toBeInTheDocument();
    expect(uploadAssets).not.toHaveBeenCalled();
    expect(importProtocol).not.toHaveBeenCalled();
    expect(importNextVersion).not.toHaveBeenCalled();
  });

  it('names the person who is editing the protocol that the file resembles', async () => {
    inspectImport.mockResolvedValue(resembles);
    importNextVersion.mockResolvedValue({
      status: 'held',
      username: 'Ada Lovelace',
      isYou: false,
    });
    await start();
    await choose();
    expect(
      await screen.findByText(
        'Ada Lovelace is editing “Stored protocol”. Import the file again when they finish editing.',
      ),
    ).toBeVisible();
    expect(cleanupUploadedFiles).toHaveBeenCalledExactlyOnceWith([
      'key of fresh.png',
    ]);
  });

  it('asks before it upgrades a file, and sends the language', async () => {
    inspectImport.mockResolvedValue(resembles);
    importNextVersion
      .mockResolvedValueOnce({
        status: 'needsMigration',
        preview: {
          stageChanges: [],
          optionValueChanges: [],
          dataFileAttributes: [],
        },
      })
      .mockResolvedValueOnce({
        status: 'draftReplaced',
        lineageId: 'stored-lineage',
        missing: nothingMissing,
        savedCopy: null,
      });
    await start();
    await choose();
    const dialog = await screen.findByRole('dialog', {
      name: 'Upgrade “fixture.netcanvas”',
    });
    const upgrade = within(dialog).getByRole('button', {
      name: 'Upgrade and import',
    });
    fireEvent.click(upgrade);
    // The language of the interface may not be that of the protocol.
    const language = within(dialog).getByRole('combobox', {
      name: 'Language of the protocol',
    });
    await waitFor(() => expect(language).toBeInvalid());
    expect(importNextVersion).toHaveBeenCalledOnce();

    fireEvent.click(language);
    fireEvent.click(
      await screen.findByRole('option', { name: /^Spanish \(es\)/ }),
    );
    fireEvent.click(upgrade);
    expect(
      await screen.findByText(
        '“fixture.netcanvas” is now the draft of “Stored protocol”.',
      ),
    ).toBeVisible();
    expect(importNextVersion).toHaveBeenLastCalledWith(
      expect.objectContaining({ authoringLocale: 'es' }),
    );
    // The files of the first attempt are used again.
    expect(uploadedNames).toEqual([['fresh.png']]);
  });

  it('makes a corrected file the draft of its protocol without a question, and opens it', async () => {
    // Nothing that is stored resembles the file, and still it has a target.
    inspectImport.mockResolvedValue({ status: 'new', filesToUpload: [] });
    importNextVersion
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValueOnce({
        status: 'draftReplaced',
        lineageId: 'stored-lineage',
        missing: nothingMissing,
        savedCopy: null,
      });
    render(
      view('en', await fileWithImages(undefined, { 'fresh.png': 'fresh' }), {
        lineageId: 'stored-lineage',
        name: 'Stored protocol',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start import' }));
    const retry = await screen.findByRole('button', {
      name: /try again|retry/i,
    });
    expect(onOpenDraft).not.toHaveBeenCalled();
    fireEvent.click(retry);
    await waitFor(() =>
      expect(onOpenDraft).toHaveBeenCalledExactlyOnceWith('stored-lineage'),
    );
    expect(importNextVersion).toHaveBeenCalledTimes(2);
    expect(importNextVersion).toHaveBeenLastCalledWith(
      expect.objectContaining({ lineageId: 'stored-lineage' }),
    );
    expect(importProtocol).not.toHaveBeenCalled();
  });

  it('imports a file without some of its resources as a draft, and lists them', async () => {
    const missing = {
      files: [{ assetId: 'stored', name: 'Map of the town', type: 'image' }],
      issues: [{ path: ['stages', 0, 'label'], message: 'Required' }],
    };
    inspectImport.mockResolvedValue({
      status: 'draftOnly',
      missing,
      candidates: [],
      filesToUpload: ['fresh'],
    });
    importProtocol.mockResolvedValue({
      status: 'draftCreated',
      lineageId: 'new-lineage',
      name: 'Fixture',
      missing,
    });
    render(
      view('en', await fileWithImages(undefined, { 'fresh.png': 'fresh' })),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start import' }));

    const dialog = await screen.findByRole('dialog', {
      name: '“Fixture” was imported as a draft',
    });
    expect(
      within(dialog).getByRole('list', { name: 'Missing files' }),
    ).toHaveTextContent('Map of the town');
    expect(dialog).toHaveTextContent(
      'The content of the protocol has 1 problem.',
    );
    expect(
      within(dialog).getByRole('list', { name: 'Stage “Finish Interview”' }),
    ).toBeVisible();
    expect(inspectImport).toHaveBeenCalledWith(
      expect.objectContaining({
        files: [
          { assetId: 'fresh', sha256: sha256('fresh') },
          { assetId: 'stored', missing: true },
        ],
      }),
    );
    expect(importProtocol).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        files: [
          expect.objectContaining({ assetId: 'fresh' }),
          { source: 'missing', assetId: 'stored' },
        ],
        target: {
          kind: 'separate',
          requestId: expect.any(String),
          originalFileKey: undefined,
        },
      }),
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Open the draft' }),
    );
    expect(onOpenDraft).toHaveBeenCalledExactlyOnceWith('new-lineage');
  });

  it('does not import a schema 8 file without its resources', async () => {
    inspectImport.mockResolvedValue({
      status: 'filesMissing',
      files: [{ assetId: 'stored', name: 'Map of the town', type: 'image' }],
    });
    await start();
    const dialog = await screen.findByRole('dialog', {
      name: '“fixture” was not imported',
    });
    expect(dialog).toHaveTextContent('Map of the town');
    expect(uploadAssets).not.toHaveBeenCalled();
    expect(importProtocol).not.toHaveBeenCalled();
    expect(captureClientEvent).toHaveBeenCalledExactlyOnceWith(
      'ProtocolImportFailed',
      { reason: 'missingNamedAsset' },
    );
    expect(captureClientException).not.toHaveBeenCalled();
  });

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
