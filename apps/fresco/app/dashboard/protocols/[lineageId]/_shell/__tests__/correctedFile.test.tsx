import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import JSZip from 'jszip';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { beforeEach, expect, it, vi } from 'vitest';

import { fixtureProtocol } from '@codaco/protocol-builder/testing/protocolFixture';
import ShowInFresco from '~/app/dashboard/protocols/_components/testing/ShowInFresco';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';

import ConnectedWorkspace from '../ConnectedWorkspace';
import { fakeConnection } from './fakeConnection';
import { studySummary } from './summaries';

// Only the requests to the server are replaced: the dialogs of the upgrade and
// those of the import are the real ones.
const {
  replace,
  connectProtocolClient,
  listDataFiles,
  previewUpgrade,
  inspectImport,
  importNextVersion,
  cleanupUploadedFiles,
} = vi.hoisted(() => ({
  replace: vi.fn(),
  connectProtocolClient: vi.fn(),
  listDataFiles: vi.fn(),
  previewUpgrade: vi.fn(),
  inspectImport: vi.fn(),
  importNextVersion: vi.fn(),
  cleanupUploadedFiles: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/protocols/study/v1/stages',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('../connectProtocolClient', () => ({
  connectProtocolClient,
}));
vi.mock('~/actions/upgradeProtocol', () => ({
  listDataFiles,
  checkDataFile: vi.fn(),
  previewUpgrade,
  createUpgradedDraft: vi.fn(),
}));
vi.mock('~/actions/importProtocol', () => ({
  inspectImport,
  importProtocol: vi.fn(),
  importNextVersion,
}));
vi.mock('~/actions/protocols', () => ({ cleanupUploadedFiles }));
vi.mock('~/actions/draftSummary', () => ({ readDraftSummary: vi.fn() }));
vi.mock('~/lib/uploadAssets', () => ({
  uploadAssets: (files: File[]) =>
    Promise.resolve(
      files.map(({ name, size }) => ({ name, size, key: `key-${name}` })),
    ),
}));
vi.mock('~/lib/posthog-client', () => ({
  captureClientEvent: vi.fn(),
  captureClientException: vi.fn(),
}));

const correctedFile = async () => {
  const zip = new JSZip();
  zip.file(
    'protocol.json',
    JSON.stringify({
      schemaVersion: 8,
      name: 'Corrected',
      lastModified: '2026-09-05T00:00:00.000Z',
      assetManifest: {
        photo: {
          id: 'photo',
          type: 'image',
          name: 'Photo',
          source: 'photo.png',
        },
      },
      codebook: { node: {}, edge: {}, ego: {} },
      stages: [
        {
          id: 'welcome',
          type: 'Information',
          label: 'Welcome',
          title: 'Welcome',
          items: [{ id: 'item', type: 'text', content: 'Hello' }],
        },
      ],
    }),
  );
  zip.file('assets/photo.png', 'photo');
  return new File(
    [await zip.generateAsync({ type: 'arraybuffer' })],
    'corrected.netcanvas',
  );
};

const page = (draft: typeof studySummary.draft) => (
  <NuqsTestingAdapter searchParams="?dialog=upgrade" hasMemory>
    <ShowInFresco>
      <LeaveGuardProvider>
        <ConnectedWorkspace
          userId="ada"
          summary={{ ...studySummary, draft }}
          source="v1"
        >
          <p>Page</p>
        </ConnectedWorkspace>
      </LeaveGuardProvider>
    </ShowInFresco>
  </NuqsTestingAdapter>
);

const refusalName = /cannot be upgraded yet$/;

/** Loads a corrected file, whose first request waits for an answer. */
async function loadCorrectedFile() {
  const answer = Promise.withResolvers<unknown>();
  importNextVersion.mockReturnValueOnce(answer.promise);
  const { rerender } = await act(async () => render(page(null)));
  const refusal = await screen.findByRole('dialog', { name: refusalName });
  const chooser = refusal.querySelector('input[type="file"]');
  if (!chooser) throw new Error('No input');
  fireEvent.change(chooser, { target: { files: [await correctedFile()] } });
  await waitFor(() => expect(importNextVersion).toHaveBeenCalledOnce());
  return {
    answer: answer.resolve,
    refusal,
    showDraft: () => rerender(page(studySummary.draft)),
  };
}

const needsMigration = {
  status: 'needsMigration',
  preview: { stageChanges: [], optionValueChanges: [], dataFileAttributes: [] },
};
const findQuestion = () =>
  screen.findByRole('dialog', { name: 'Upgrade “corrected.netcanvas”' });

const answerInSpanish = async () => {
  const question = await findQuestion();
  fireEvent.click(
    within(question).getByRole('combobox', {
      name: 'Language of the protocol',
    }),
  );
  fireEvent.click(
    await screen.findByRole('option', { name: /^Spanish \(es\)/ }),
  );
  fireEvent.click(
    within(question).getByRole('button', { name: 'Upgrade and import' }),
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  importNextVersion.mockReset();
  connectProtocolClient.mockImplementation(() =>
    fakeConnection({ protocol: fixtureProtocol() }),
  );
  listDataFiles.mockResolvedValue({
    status: 'ok',
    files: [],
    storageReady: true,
  });
  previewUpgrade.mockResolvedValue({
    status: 'refused',
    refusal: { kind: 'other', message: 'Not possible', reason: 'why' },
  });
  inspectImport.mockResolvedValue({
    status: 'new',
    filesToUpload: ['photo'],
  });
});

it.each(['open', 'closed'])(
  'asks for the language of a corrected file while the refusal is %s, and opens the draft',
  async (state) => {
    const { answer, refusal } = await loadCorrectedFile();
    if (state === 'closed') {
      const [close] = within(refusal).getAllByRole('button', { name: 'Close' });
      if (!close) throw new Error('No button');
      fireEvent.click(close);
      await waitFor(() => expect(refusal).not.toBeInTheDocument());
    }
    importNextVersion.mockResolvedValueOnce({
      status: 'draftReplaced',
      lineageId: 'study',
      missing: { files: [], issues: [] },
      savedCopy: null,
    });
    answer(needsMigration);
    await answerInSpanish();

    await waitFor(() =>
      expect(replace).toHaveBeenCalledExactlyOnceWith(
        '/dashboard/protocols/study/draft/stages',
      ),
    );
    expect(importNextVersion).toHaveBeenLastCalledWith(
      expect.objectContaining({ lineageId: 'study', authoringLocale: 'es' }),
    );
    expect(cleanupUploadedFiles).not.toHaveBeenCalled();
  },
);

it('shows the refusal again, and deletes the uploads, when the question is cancelled', async () => {
  const { answer, refusal } = await loadCorrectedFile();
  answer(needsMigration);
  const question = await findQuestion();
  // Not only hidden from assistive technology by the question.
  await waitFor(() => expect(refusal).not.toBeInTheDocument());
  fireEvent.click(within(question).getByRole('button', { name: 'Cancel' }));
  await screen.findByRole('dialog', { name: refusalName });
  expect(cleanupUploadedFiles).toHaveBeenCalledExactlyOnceWith([
    'key-photo.png',
  ]);
  expect(replace).not.toHaveBeenCalled();
});

it('says what a corrected file lacks when the page has the new draft already', async () => {
  const { answer, refusal, showDraft } = await loadCorrectedFile();
  showDraft();
  await waitFor(() => expect(refusal).not.toBeInTheDocument());
  answer({
    status: 'draftReplaced',
    lineageId: 'study',
    missing: {
      files: [{ assetId: 'map', name: 'Map of the town', type: 'image' }],
      issues: [],
    },
    savedCopy: null,
  });
  const problems = await screen.findByRole('dialog', {
    name: /was imported as a draft$/,
  });
  expect(problems).toHaveTextContent('Map of the town');
  fireEvent.click(
    within(problems).getByRole('button', { name: 'Open the draft' }),
  );
  expect(replace).toHaveBeenCalledExactlyOnceWith(
    '/dashboard/protocols/study/draft/stages',
  );
});
