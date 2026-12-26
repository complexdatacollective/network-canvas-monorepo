import { Toast } from '@base-ui/react/toast';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppI18nProvider } from '@codaco/app-i18n/react';
import { Toaster } from '@codaco/fresco-ui/Toast';
import type { ExportWarning } from '@codaco/network-exporters/output';
import {
  ExportProgressProvider,
  useExportProgress,
} from '~/components/ExportProgressProvider';
import { frescoLocales } from '~/i18n/locales';
import { frescoCatalogSource } from '~/src/locales/catalogs';

const { runBatchedExport } = vi.hoisted(() => ({ runBatchedExport: vi.fn() }));
vi.mock('~/lib/export/runBatchedExport', () => ({ runBatchedExport }));
const { commitInterviewExport, download } = vi.hoisted(() => ({
  commitInterviewExport: vi.fn(),
  download: vi.fn(),
}));
vi.mock('~/actions/interviews', () => ({ commitInterviewExport }));
vi.mock('~/hooks/useDownload', () => ({ useDownload: () => download }));
vi.mock('~/lib/posthog-client', () => ({ captureClientException: vi.fn() }));

const finished = vi.fn();

function StartExport() {
  const { startExport } = useExportProgress();
  return (
    <button
      type="button"
      onClick={() =>
        void startExport(['interview-1'], {
          exportCSV: true,
          exportGraphML: true,
          globalOptions: {
            useScreenLayoutCoordinates: false,
            screenLayoutHeight: 800,
            screenLayoutWidth: 1200,
          },
        }).then(finished)
      }
    >
      Start test export
    </button>
  );
}

const view = (
  <AppI18nProvider
    locale="en"
    locales={frescoLocales}
    messages={frescoCatalogSource.peek('en')}
  >
    <Toast.Provider>
      <ExportProgressProvider>
        <StartExport />
        <Toaster />
      </ExportProgressProvider>
    </Toast.Provider>
  </AppI18nProvider>
);

const finishedExport = (warnings: ExportWarning[]) => ({
  blob: new Blob(['zip'], { type: 'application/zip' }),
  exportedIds: ['interview-1'],
  failedIds: [],
  excludedIds: [],
  warnings,
});

beforeEach(() => {
  finished.mockReset();
  runBatchedExport.mockReset();
  download.mockReset();
  commitInterviewExport.mockReset().mockResolvedValue({ error: null });
  URL.createObjectURL = vi.fn(() => 'blob:export');
  URL.revokeObjectURL = vi.fn();
});

describe('the end of an export', () => {
  it('is reported after the interviews were marked as exported', async () => {
    const commit = Promise.withResolvers<{ error: null }>();
    commitInterviewExport.mockReturnValue(commit.promise);
    runBatchedExport.mockResolvedValue(finishedExport([]));
    render(view);
    fireEvent.click(screen.getByRole('button', { name: 'Start test export' }));
    await waitFor(() => expect(commitInterviewExport).toHaveBeenCalledOnce());
    expect(finished).not.toHaveBeenCalled();
    commit.resolve({ error: null });
    await waitFor(() => expect(finished).toHaveBeenCalledOnce());
  });

  it('is reported when the export failed', async () => {
    runBatchedExport.mockRejectedValue(new Error('down'));
    render(view);
    fireEvent.click(screen.getByRole('button', { name: 'Start test export' }));
    await waitFor(() => expect(finished).toHaveBeenCalledOnce());
    expect(await screen.findByText('Export failed')).toBeVisible();
  });
});

describe('the warning after an export that removed characters from GraphML', () => {
  it('names the affected interviews and variables, and says the CSV files are unchanged', async () => {
    runBatchedExport.mockResolvedValue(
      finishedExport([
        {
          kind: 'xml-illegal-characters',
          sessionId: 'session-1',
          caseId: 'P-7',
          variables: ['Nickname', 'ニックネーム'],
          caseIdChanged: false,
        },
        {
          kind: 'xml-illegal-characters',
          sessionId: 'session-2',
          caseId: 'P-9',
          variables: ['Notes'],
          caseIdChanged: true,
        },
      ]),
    );
    render(view);

    fireEvent.click(screen.getByRole('button', { name: 'Start test export' }));

    expect(
      await screen.findByRole('heading', {
        name: 'Some characters were removed from the GraphML files',
      }),
    ).toBeVisible();
    expect(
      screen.getByText(/removed from the GraphML files only/),
    ).toBeVisible();
    expect(
      screen.getByText(/CSV files keep every answer unchanged/),
    ).toBeVisible();
    expect(
      screen.getAllByRole('listitem').map((item) => item.textContent),
    ).toEqual([
      'Interview P-7: Nickname and ニックネーム',
      'Interview P-9: Case ID and Notes',
    ]);
  });

  it('is not raised for an export that lost nothing', async () => {
    runBatchedExport.mockResolvedValue(finishedExport([]));
    render(view);

    fireEvent.click(screen.getByRole('button', { name: 'Start test export' }));

    expect(
      await screen.findByRole('heading', { name: 'Export complete' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('heading', {
        name: 'Some characters were removed from the GraphML files',
      }),
    ).toBeNull();
  });
});

describe('the warnings after an export that renamed columns', () => {
  it('raises a toast for the warning, listing each renamed column', async () => {
    runBatchedExport.mockResolvedValue(
      finishedExport([
        {
          kind: 'column-renamed',
          protocolName: 'Friendship study',
          format: 'csv',
          entity: 'node',
          entityTypeName: 'Person',
          variable: 'nodeID',
          column: 'nodeID',
          renamedTo: 'nodeID_2',
        },
        {
          kind: 'column-renamed',
          protocolName: 'Friendship study',
          format: 'graphml',
          entity: 'node',
          entityTypeName: 'Person',
          variable: 'Colour',
          column: 'Colour_red',
          renamedTo: 'Colour_red_2',
        },
      ]),
    );
    render(view);

    fireEvent.click(screen.getByRole('button', { name: 'Start test export' }));

    const renamedTitle = await screen.findByRole('heading', {
      name: 'Some columns were given new names',
    });
    expect(renamedTitle).toBeVisible();
    expect(screen.getByText(/so that no answers are lost/i)).toBeVisible();
    expect(
      screen.getAllByRole('listitem').map((item) => item.textContent),
    ).toEqual(
      expect.arrayContaining([
        'In the CSV files of Friendship study, the Person column “nodeID” was written as “nodeID_2”.',
        'In the GraphML files of Friendship study, the Person column “Colour_red”, from the variable Colour, was written as “Colour_red_2”.',
      ]),
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });
});

describe('an export that leaves out test interviews', () => {
  const startWith = (
    result: Partial<
      Record<'exportedIds' | 'failedIds' | 'excludedIds', string[]>
    >,
  ) => {
    runBatchedExport.mockResolvedValue({ ...finishedExport([]), ...result });
    render(view);
    fireEvent.click(screen.getByRole('button', { name: 'Start test export' }));
  };

  it('states how many it left out', async () => {
    startWith({ excludedIds: ['test-1', 'test-2'] });

    expect(
      await screen.findByRole('heading', { name: 'Export complete' }),
    ).toBeVisible();
    expect(
      screen.getByText(
        'Your export has downloaded. 2 test interviews were left out.',
      ),
    ).toBeVisible();
    expect(commitInterviewExport).toHaveBeenCalledWith(['interview-1']);
  });

  it('states how many it left out when the interviews could not be marked', async () => {
    commitInterviewExport.mockResolvedValue({ error: 'not saved' });
    startWith({ excludedIds: ['test-1'] });

    expect(
      await screen.findByRole('heading', { name: 'Export downloaded' }),
    ).toBeVisible();
    expect(screen.getByText(/1 test interview was left out\.$/)).toBeVisible();
  });

  it('says that nothing was exported when it left out every interview', async () => {
    startWith({ exportedIds: [], excludedIds: ['test-1', 'test-2'] });

    expect(
      await screen.findByRole('heading', { name: 'Nothing was exported' }),
    ).toBeVisible();
    expect(
      screen.getByText(/All 2 selected interviews are test interviews/),
    ).toBeVisible();
    expect(screen.queryByText(/has downloaded|Export complete/)).toBeNull();
    expect(download).not.toHaveBeenCalled();
    expect(commitInterviewExport).not.toHaveBeenCalled();
  });

  it('reports a failure when no interview could be exported', async () => {
    startWith({
      exportedIds: [],
      failedIds: ['interview-1'],
      excludedIds: ['test-1'],
    });

    expect(
      await screen.findByRole('heading', { name: 'Export failed' }),
    ).toBeVisible();
    expect(
      screen.getByText(
        '1 interview could not be exported. 1 test interview was left out.',
      ),
    ).toBeVisible();
    expect(download).not.toHaveBeenCalled();
    expect(commitInterviewExport).not.toHaveBeenCalled();
  });

  it('says so when there was no interview to export', async () => {
    startWith({ exportedIds: [] });

    expect(
      await screen.findByText('There were no interviews to export.'),
    ).toBeVisible();
    expect(download).not.toHaveBeenCalled();
  });
});
