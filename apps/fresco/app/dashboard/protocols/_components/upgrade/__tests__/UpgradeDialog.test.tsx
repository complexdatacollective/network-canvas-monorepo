import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MigrationRefusal } from '~/lib/protocol-draft/migrateForEditing';

import ShowInFresco from '../../testing/ShowInFresco';
import UpgradeDialog from '../UpgradeDialog';

const {
  listDataFiles,
  checkDataFile,
  previewUpgrade,
  createUpgradedDraft,
  importProtocols,
  importOptions,
  download,
} = vi.hoisted(() => ({
  importOptions: { current: { onOpenDraft: () => {} } },
  listDataFiles: vi.fn(),
  checkDataFile: vi.fn(),
  previewUpgrade: vi.fn(),
  createUpgradedDraft: vi.fn(),
  importProtocols: vi.fn(),
  download: vi.fn(),
}));
vi.mock('~/actions/upgradeProtocol', () => ({
  listDataFiles,
  checkDataFile,
  previewUpgrade,
  createUpgradedDraft,
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/hooks/useProtocolImport', () => ({
  useProtocolImport: (options: typeof importOptions.current) => {
    importOptions.current = options;
    return { importProtocols, isAsking: false };
  },
}));
vi.mock(
  import('~/lib/protocol-editing/downloadProtocol'),
  async (original) => ({
    ...(await original()),
    downloadProtocol: download,
  }),
);
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const onCreated = vi.fn();
const onOpenChange = vi.fn();
const version = { lineageId: 'health', versionId: 'row-1' };

const view = ({ isLive = true, total = 126, open = true } = {}) => (
  <ShowInFresco>
    <UpgradeDialog
      open={open}
      lineageId="health"
      name="Health Study 2024"
      fromVersion={{
        rowId: 'row-1',
        versionNumber: 1,
        isLive,
        interviews: { total },
      }}
      onOpenChange={onOpenChange}
      onCreated={onCreated}
    />
  </ShowInFresco>
);
const show = (options?: Parameters<typeof view>[0]) => render(view(options));

const findConfirmation = () =>
  screen.findByRole('dialog', { name: 'Upgrade “Health Study 2024”' });
const chooseSpanish = async (dialog: HTMLElement) => {
  fireEvent.click(
    within(dialog).getByRole('combobox', { name: 'Language of the protocol' }),
  );
  fireEvent.click(
    await screen.findByRole('option', { name: /^Spanish \(es\)/ }),
  );
};
const createButton = (dialog: HTMLElement) =>
  within(dialog).getByRole('button', { name: 'Create the draft' });

beforeEach(() => {
  vi.resetAllMocks();
  listDataFiles.mockResolvedValue({
    status: 'ok',
    files: [
      { assetId: 'places', name: 'Places' },
      { assetId: 'people', name: 'People' },
    ],
    storageReady: true,
  });
  checkDataFile.mockResolvedValue({ status: 'ok' });
  previewUpgrade.mockResolvedValue({
    status: 'needsMigration',
    preview: {
      stageChanges: [
        { kind: 'introduction', stage: 'People you know' },
        { kind: 'layouts', stage: 'Closeness', count: 2 },
      ],
      optionValueChanges: [
        {
          owner: 'Person',
          attribute: 'Contact',
          from: 'Weekly ',
          to: 'Weekly',
        },
      ],
      dataFileAttributes: [
        { file: 'Clinic', type: 'Person', columns: ['site', 'age'] },
        { file: 'Towns', type: 'Place', columns: ['district'] },
      ],
    },
  });
  createUpgradedDraft.mockResolvedValue({ status: 'open' });
});

describe('an upgrade that ends after the person has left the page', () => {
  it('does not open the draft', async () => {
    const draft = Promise.withResolvers<{ status: 'open' }>();
    createUpgradedDraft.mockReturnValue(draft.promise);
    const { unmount } = show();
    const dialog = await findConfirmation();
    await chooseSpanish(dialog);
    fireEvent.click(createButton(dialog));
    await waitFor(() => expect(createUpgradedDraft).toHaveBeenCalledOnce());
    unmount();
    draft.resolve({ status: 'open' });
    await draft.promise;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onCreated).not.toHaveBeenCalled();
  });
});

describe('the confirmation of an upgrade', () => {
  it('says what stays, what changes, and the old and new option values', async () => {
    show();
    const dialog = await findConfirmation();
    expect(dialog).toHaveTextContent(
      'Version 1 stays as it is. It remains live, and its 126 interviews do not change.',
    );
    const stages = within(dialog).getByRole('list', {
      name: 'Changes that participants may notice',
    });
    expect(stages).toHaveTextContent('People you know');
    expect(stages).toHaveTextContent('This Sociogram becomes 2 stages');
    const values = within(dialog).getByRole('list', {
      name: 'Changes to the data that you collect',
    });
    expect(values).toHaveTextContent('Contact, Person');
    // The two values differ only in a space, so it must be preserved.
    expect(within(values).getByText('“Weekly ”', { normalizer: String })).toBe(
      within(values).getAllByText(/Weekly/)[0],
    );
    expect(
      within(values).getByText('“Weekly”', { normalizer: String }),
    ).toBeVisible();
    const [, clinic, towns] = within(values).getAllByRole('listitem');
    expect(clinic).toHaveTextContent(
      'ClinicIts columns “site” and “age” become attributes of “Person”.',
    );
    expect(towns).toHaveTextContent(
      'TownsIts column “district” becomes an attribute of “Place”.',
    );
  });

  it('says when the names of the resources are lost, and otherwise does not', async () => {
    const title = 'The names of the resources could not be recovered';
    show();
    expect(await findConfirmation()).not.toHaveTextContent(title);
    cleanup();

    const outcome: unknown = await previewUpgrade();
    previewUpgrade.mockResolvedValue(
      Object.assign({}, outcome, { namesLost: true }),
    );
    show();
    expect(await findConfirmation()).toHaveTextContent(title);
  });

  it('requires a language, proposes none, and creates nothing before that', async () => {
    show();
    const dialog = await findConfirmation();
    const language = within(dialog).getByRole('combobox', {
      name: 'Language of the protocol',
    });
    expect(language).toHaveTextContent('Choose a language');
    fireEvent.click(createButton(dialog));
    await waitFor(() => expect(language).toBeInvalid());
    expect(createUpgradedDraft).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();

    await chooseSpanish(dialog);
    fireEvent.click(createButton(dialog));
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce());
    expect(createUpgradedDraft).toHaveBeenCalledExactlyOnceWith({
      ...version,
      authoringLocale: 'es',
    });
  });

  it('creates nothing when it is cancelled', async () => {
    show();
    const dialog = await findConfirmation();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(createUpgradedDraft).not.toHaveBeenCalled();
  });

  it('says why when the upgrade is refused after the confirmation', async () => {
    createUpgradedDraft.mockResolvedValue({
      status: 'refused',
      refusal: { kind: 'other', message: 'Not possible', reason: 'why' },
    });
    show();
    const dialog = await findConfirmation();
    await chooseSpanish(dialog);
    fireEvent.click(createButton(dialog));
    expect(
      await screen.findByRole('dialog', {
        name: '“Health Study 2024” cannot be upgraded yet',
      }),
    ).toHaveTextContent('Not possible');
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('opens the draft that somebody else made in the meantime', async () => {
    previewUpgrade.mockResolvedValue({ status: 'open' });
    show();
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce());
    expect(createUpgradedDraft).not.toHaveBeenCalled();
  });
});

describe('the data files of an upgrade', () => {
  it('reads one failed file again, and only that file', async () => {
    checkDataFile.mockImplementation(({ assetId }: { assetId: string }) =>
      Promise.resolve({ status: assetId === 'people' ? 'failed' : 'ok' }),
    );
    show();
    const retry = await screen.findByRole('button', {
      name: 'Try again: People',
    });
    expect(
      screen.queryByRole('button', { name: 'Try again: Places' }),
    ).not.toBeInTheDocument();
    expect(previewUpgrade).not.toHaveBeenCalled();
    expect(checkDataFile).toHaveBeenCalledTimes(2);

    checkDataFile.mockResolvedValue({ status: 'ok' });
    fireEvent.click(retry);
    await findConfirmation();
    expect(checkDataFile).toHaveBeenCalledTimes(3);
    expect(checkDataFile).toHaveBeenLastCalledWith({
      ...version,
      assetId: 'people',
    });
    expect(previewUpgrade).toHaveBeenCalledOnce();
  });

  it('keeps the focus in the dialog when the pressed button disappears', async () => {
    checkDataFile.mockImplementation(({ assetId }: { assetId: string }) =>
      Promise.resolve({ status: assetId === 'people' ? 'failed' : 'ok' }),
    );
    show();
    const retry = await screen.findByRole('button', {
      name: 'Try again: People',
    });
    checkDataFile.mockReturnValue(new Promise(() => undefined));
    retry.focus();
    fireEvent.click(retry);
    expect(await screen.findByText('Reading…')).toBeVisible();
    expect(retry).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveFocus();
  });

  it('can start again after an error', async () => {
    listDataFiles.mockRejectedValueOnce(new Error('offline'));
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await findConfirmation();
  });
});

describe('a refused upgrade', () => {
  const refusals: MigrationRefusal[] = [
    {
      kind: 'content',
      problems: [
        {
          path: ['stages', 2, 'prompts', 0],
          place: 'Stage “Closeness”, prompt 1',
          message: 'The prompt is empty.',
        },
      ],
    },
    {
      kind: 'file',
      problem: {
        kind: 'missing',
        file: 'places.csv',
        place: { kind: 'stage', stage: 'People you know' },
      },
      message: 'The file is missing.',
    },
    { kind: 'other', message: 'Two attributes share a name.', reason: 'why' },
  ];
  it.each(refusals)(
    'offers a download and a corrected file ($kind)',
    async (refusal) => {
      download.mockResolvedValue({ status: 'downloaded' });
      previewUpgrade.mockResolvedValue({ status: 'refused', refusal });
      show();
      const dialog = await screen.findByRole('dialog', {
        name: '“Health Study 2024” cannot be upgraded yet',
      });
      const problems = within(dialog).getByRole('list', {
        name: 'What needs to be corrected',
      });
      if (refusal.kind === 'content') {
        expect(problems).toHaveTextContent('Stage “Closeness”, prompt 1');
        expect(problems).toHaveTextContent('The prompt is empty.');
      } else {
        expect(problems).toHaveTextContent(refusal.message);
      }
      expect(dialog).toHaveTextContent('Version 1 is still live.');

      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Download this version' }),
      );
      await waitFor(() =>
        expect(download).toHaveBeenCalledWith(
          '/api/protocol-versions/row-1/file?withoutMissingFiles=true',
          'Health Study 2024',
        ),
      );

      const chooser = document.querySelector('input[type="file"]');
      if (!(chooser instanceof HTMLInputElement)) throw new Error('No input');
      const browse = vi.spyOn(chooser, 'click');
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Load a corrected file' }),
      );
      expect(browse).toHaveBeenCalledOnce();
      const file = new File(['corrected'], 'corrected.netcanvas');
      fireEvent.change(chooser, { target: { files: [file] } });
      expect(importProtocols).toHaveBeenCalledWith([file], {
        lineageId: 'health',
        name: 'Health Study 2024',
      });
      expect(createUpgradedDraft).not.toHaveBeenCalled();
    },
  );

  it('opens the draft of a corrected file only while the dialog is open', async () => {
    previewUpgrade.mockResolvedValue({
      status: 'refused',
      refusal: { kind: 'other', message: 'Not possible', reason: 'why' },
    });
    const { rerender } = show();
    await screen.findByText('Not possible');

    rerender(view({ open: false }));
    importOptions.current.onOpenDraft();
    expect(onCreated).not.toHaveBeenCalled();

    rerender(view());
    importOptions.current.onOpenDraft();
    expect(onCreated).toHaveBeenCalledOnce();
  });
});
