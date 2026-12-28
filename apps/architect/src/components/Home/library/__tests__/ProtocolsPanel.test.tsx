import { configureStore } from '@reduxjs/toolkit';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UnresolvedAssetsError } from '@codaco/protocol-builder-core/download/bundleProtocol';
import { renderQueuedMessage } from '~/test/renderQueuedMessage';
import SavedProtocols from '~/test/SavedProtocols';
import type { LegacyProtocolChoice, StoredProtocolRow } from '~/utils/assetDB';
import { whenCriticalOperationsSettle } from '~/utils/criticalOperation';
import type { LegacyStoredProtocolRow } from '~/utils/legacyProtocolLibrary';

const downloadProtocolAsNetcanvasMock = vi.fn();
const downloadLegacyProtocolAsNetcanvasMock = vi.fn();

vi.mock('~/utils/downloadNetcanvas', () => ({
  downloadProtocolAsNetcanvas: (...args: unknown[]) =>
    downloadProtocolAsNetcanvasMock(...args),
  downloadLegacyProtocolAsNetcanvas: (...args: unknown[]) =>
    downloadLegacyProtocolAsNetcanvasMock(...args),
}));

const bundledLegacyArchitect = vi.hoisted(() => ({
  current: null as { version: string; path: '/v8/' } | null,
}));

vi.mock('~/utils/legacyArchitect', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/utils/legacyArchitect')>()),
  getBundledLegacyArchitect: () => bundledLegacyArchitect.current,
}));

const countLegacyAssetsMock = vi.hoisted(() => vi.fn());

vi.mock('~/utils/legacyProtocolLibrary', () => ({
  countLegacyAssets: countLegacyAssetsMock,
}));

const openDialogMock = globalThis.__architectDialogMocks.openDialog;

vi.mock('~/ducks/modules/userActions/userActions', () => ({
  deleteLibraryProtocol: vi.fn(() => ({
    type: 'webUserActions/deleteLibraryProtocol',
  })),
}));

const useProtocolLibraryMock = vi.fn();

// Architect 8's library is empty, and both have been read, unless a test says
// otherwise.
vi.mock('~/hooks/useProtocolLibrary', () => ({
  useProtocolLibrary: () => ({
    status: 'read',
    legacyProtocols: [],
    legacyChoices: [],
    ...(useProtocolLibraryMock() as object),
  }),
}));

vi.mock('~/utils/reportError', () => ({
  reportError: vi.fn(),
}));

const makeProtocolRow = (overrides: Partial<StoredProtocolRow> = {}) =>
  ({
    id: 'protocol-1',
    name: 'My Protocol',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    protocol: {
      stages: [],
      codebook: { node: {}, edge: {} },
    },
    ...overrides,
  }) as unknown as StoredProtocolRow;

const store = configureStore({
  reducer: { placeholder: (state = {}) => state },
});

const wrap = ({ children }: { children: ReactNode }) => (
  <Provider store={store}>{children}</Provider>
);

const callbacks = {
  onOpenProtocol: vi.fn(),
  onOpenLegacyProtocol: vi.fn(),
  onUpgradeLegacyProtocol: vi.fn(),
  onOpenInLegacyArchitect: vi.fn(),
};

const renderPanel = () =>
  render(<SavedProtocols {...callbacks} />, { wrapper: wrap });

const makeRows = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    makeProtocolRow({
      id: `protocol-${index}`,
      name: `Study ${index}`,
      updatedAt: Date.now() - index * 60_000,
    }),
  );

const openMenuItem = async (name: RegExp) => {
  fireEvent.click(screen.getByRole('button', { name: /actions for/i }));
  const item = await screen.findByRole('menuitem', { name });
  fireEvent.click(item);
};

const openDownloadFromRow = () => openMenuItem(/download/i);

type DialogConfig = {
  title?: ReactNode;
  intent?: string;
  finalFocus?: () => HTMLElement | null;
};

const dialogCallWithTitle = (title: string): DialogConfig | undefined =>
  openDialogMock.mock.calls
    .map(([config]) => config as DialogConfig)
    .find((config) => renderQueuedMessage(config.title) === title);

describe('<ProtocolsPanel /> download', () => {
  beforeEach(() => {
    downloadProtocolAsNetcanvasMock.mockReset();
    openDialogMock.mockClear();
    useProtocolLibraryMock.mockReturnValue({
      protocols: [makeProtocolRow()],
      isLoaded: true,
    });
  });

  it('names the resources it could not read when the download is refused', async () => {
    downloadProtocolAsNetcanvasMock.mockRejectedValueOnce(
      new UnresolvedAssetsError(['missing-image.png']),
    );

    renderPanel();
    await openDownloadFromRow();

    await waitFor(() => {
      expect(openDialogMock).toHaveBeenCalled();
    });

    // Destructive, not a warning: nothing was written. Writing the file
    // without the resource would drop its manifest entry while the stages
    // referencing it keep the id, and that file opens nowhere.
    const refusalCall = openDialogMock.mock.calls.find(
      ([config]) =>
        (config as { type?: string; intent?: string }).type === 'acknowledge' &&
        (config as { type?: string; intent?: string }).intent === 'destructive',
    );
    expect(refusalCall).toBeDefined();
    expect(
      renderQueuedMessage(
        (refusalCall![0] as { description: ReactNode }).description,
      ),
    ).toContain('missing-image.png');
  });

  it('does not warn when every asset was included', async () => {
    downloadProtocolAsNetcanvasMock.mockResolvedValueOnce(undefined);

    renderPanel();
    await openDownloadFromRow();

    await waitFor(() => {
      expect(downloadProtocolAsNetcanvasMock).toHaveBeenCalled();
    });
    // Let the resolved-download continuation (the warn-or-not decision) run so
    // the negative assertion below isn't vacuous.
    await new Promise((resolve) => setTimeout(resolve, 0));

    const warningCall = openDialogMock.mock.calls.find(
      ([config]) =>
        (config as { type?: string; intent?: string }).type === 'acknowledge' &&
        (config as { type?: string; intent?: string }).intent === 'warning',
    );
    expect(warningCall).toBeUndefined();
  });
});

describe('<ProtocolsPanel /> row action focus', () => {
  beforeEach(() => {
    downloadProtocolAsNetcanvasMock.mockReset();
    openDialogMock.mockClear();
    useProtocolLibraryMock.mockReturnValue({
      protocols: [makeProtocolRow()],
      isLoaded: true,
    });
  });

  it('sends focus back to the row Actions trigger after the delete is cancelled', async () => {
    openDialogMock.mockResolvedValue(false);
    renderPanel();
    await openMenuItem(/delete/i);

    await waitFor(() => {
      expect(dialogCallWithTitle('Delete protocol?')).toBeDefined();
    });

    // The dialog's own remembered opener is the menu item, which has already
    // unmounted by the time focus is returned, so this resolver is the only
    // thing standing between the researcher and the page header.
    const resolved = dialogCallWithTitle('Delete protocol?')!.finalFocus!();
    expect(resolved).toBe(screen.getByRole('button', { name: /actions for/i }));
  });

  const resolveFocusAfterDeleting = async (remaining: StoredProtocolRow[]) => {
    openDialogMock.mockResolvedValue(false);
    useProtocolLibraryMock.mockReturnValue({
      protocols: [makeProtocolRow(), ...remaining],
      isLoaded: true,
    });
    const { rerender } = renderPanel();
    fireEvent.click(
      screen.getByRole('button', { name: 'Actions for My Protocol' }),
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: /delete/i }));
    await waitFor(() => {
      expect(dialogCallWithTitle('Delete protocol?')).toBeDefined();
    });
    const resolveFocus = dialogCallWithTitle('Delete protocol?')!.finalFocus!;

    // The confirm branch: the action removes the row, and the Actions trigger
    // that opened the dialog goes with it. Naming that trigger would resolve to
    // a detached node and drop focus onto <body>.
    useProtocolLibraryMock.mockReturnValue({
      protocols: remaining,
      isLoaded: true,
    });
    rerender(<SavedProtocols {...callbacks} />);
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: 'Actions for My Protocol' }),
      ).not.toBeInTheDocument();
    });
    return resolveFocus();
  };

  it('falls through to the enclosing list when the confirmed delete removes the row', async () => {
    const resolved = await resolveFocusAfterDeleting(makeRows(1));
    expect(resolved).toBe(
      screen.getByRole('grid', { name: 'Open a protocol' }),
    );
  });

  it('moves the focus to the list when the row that it is in is removed', async () => {
    useProtocolLibraryMock.mockReturnValue({
      protocols: [makeProtocolRow(), ...makeRows(1)],
      isLoaded: true,
    });
    const { rerender } = renderPanel();
    screen.getByRole('button', { name: 'Actions for My Protocol' }).focus();

    useProtocolLibraryMock.mockReturnValue({
      protocols: makeRows(1),
      isLoaded: true,
    });
    rerender(<SavedProtocols {...callbacks} />);
    await waitFor(() =>
      expect(screen.getAllByRole('gridcell')).toHaveLength(1),
    );
    expect(screen.getByRole('grid').contains(document.activeElement)).toBe(
      true,
    );
  });

  it('falls through to the page heading when the last protocol is deleted', async () => {
    const resolved = await resolveFocusAfterDeleting([]);
    expect(resolved).toBe(screen.getByRole('heading', { level: 1 }));
  });

  it('sends focus back to the row Actions trigger after a failed download is acknowledged', async () => {
    downloadProtocolAsNetcanvasMock.mockRejectedValueOnce(
      new Error('bundling failed'),
    );
    renderPanel();
    await openDownloadFromRow();

    await waitFor(() => {
      expect(dialogCallWithTitle('Download failed')).toBeDefined();
    });
    expect(dialogCallWithTitle('Download failed')!.finalFocus!()).toBe(
      screen.getByRole('button', { name: /actions for/i }),
    );
  });

  it('keeps the Actions trigger focusable while a download is in flight', async () => {
    // A disabled control cannot hold focus. Disabling the trigger while the
    // download runs drops focus to <body> at exactly the moment the menu hands
    // it back, and locks the researcher out of Delete and See more info too.
    let settleDownload: (value: unknown[]) => void = () => undefined;
    downloadProtocolAsNetcanvasMock.mockReturnValueOnce(
      new Promise((resolve) => {
        settleDownload = resolve;
      }),
    );
    renderPanel();
    await openDownloadFromRow();

    const trigger = await screen.findByRole('button', {
      name: /actions for/i,
    });
    expect(trigger).not.toBeDisabled();
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    settleDownload([]);
  });
});

// #1397 filed long names as dominating the page generally. On this surface it
// did NOT reproduce: the row name was already clamped to two lines with the
// full value on `title`. The clamp is measured in e2e/specs/responsive.spec.ts;
// this pins the full value and `dir="auto"`, which the row was missing, so an
// RTL name's clamp truncates from its own end.
describe('<ProtocolsPanel /> protocol row name', () => {
  const longRtlName = 'مشروع بحث الشبكات الاجتماعية الحضرية والريفية'.repeat(8);

  // Its own setup rather than a shared one: the focus block above needs a
  // default-named row and reset download/dialog mocks, this block needs the
  // long RTL row and touches neither.
  beforeEach(() => {
    useProtocolLibraryMock.mockReturnValue({
      protocols: [makeProtocolRow({ name: longRtlName })],
      isLoaded: true,
    });
  });

  it('exposes the whole name in its own direction however long it is', () => {
    renderPanel();

    const label = screen.getByTitle(longRtlName);
    expect(label).toHaveAttribute('dir', 'auto');
    expect(label).toHaveTextContent(longRtlName);
  });
});

describe('<ProtocolsPanel /> list', () => {
  const names = () =>
    screen
      .getAllByRole('gridcell')
      .map((row) => row.querySelector('[title]')?.textContent);

  beforeEach(() => {
    openDialogMock.mockReset();
    for (const callback of Object.values(callbacks)) callback.mockReset();
  });

  it('lists every protocol, most recently edited first, and opens one', () => {
    useProtocolLibraryMock.mockReturnValue({
      protocols: makeRows(6).toReversed(),
      isLoaded: true,
    });
    renderPanel();

    expect(names()).toEqual([
      'Study 0',
      'Study 1',
      'Study 2',
      'Study 3',
      'Study 4',
      'Study 5',
    ]);
    fireEvent.click(screen.getByRole('gridcell', { name: /Study 5/ }));
    expect(callbacks.onOpenProtocol).toHaveBeenCalledExactlyOnceWith(
      'protocol-5',
    );
  });

  it('shows the description of a protocol', () => {
    useProtocolLibraryMock.mockReturnValue({
      protocols: [
        makeProtocolRow({
          protocol: {
            description: 'About rural carers',
            stages: [],
            codebook: { node: {}, edge: {} },
          } as unknown as StoredProtocolRow['protocol'],
        }),
      ],
      isLoaded: true,
    });
    renderPanel();
    expect(screen.getByText('About rural carers')).toBeInTheDocument();
  });

  it('says where protocols are stored, and asks before it clears them', async () => {
    openDialogMock.mockResolvedValue(false);
    useProtocolLibraryMock.mockReturnValue({
      protocols: makeRows(1),
      isLoaded: true,
    });
    renderPanel();

    expect(
      screen.getByText(/^Your protocols are saved only on this device/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'saving and backing up your work' }),
    ).toBeInTheDocument();
    expect(dialogCallWithTitle('Remove all data?')).toBeUndefined();

    const clear = screen.getByRole('button', {
      name: 'Clear all locally saved protocols',
    });
    fireEvent.click(clear);
    await waitFor(() =>
      expect(dialogCallWithTitle('Remove all data?')).toBeDefined(),
    );
    expect(dialogCallWithTitle('Remove all data?')!.finalFocus!()).toBe(clear);
  });

  it('replaces the list, and all that is about it, when the last protocol goes', async () => {
    useProtocolLibraryMock.mockReturnValue({
      protocols: makeRows(1),
      isLoaded: true,
    });
    const { rerender } = renderPanel();
    expect(
      screen.queryByText('You have no saved protocols yet'),
    ).not.toBeInTheDocument();
    screen
      .getByRole('button', { name: 'Clear all locally saved protocols' })
      .focus();

    useProtocolLibraryMock.mockReturnValue({ protocols: [], isLoaded: true });
    rerender(<SavedProtocols {...callbacks} />);

    expect(
      await screen.findByRole('heading', {
        name: 'You have no saved protocols yet',
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    // The focus was in what has gone.
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
  });
});

describe('<ProtocolsPanel /> without a library that has been read', () => {
  const clearAll = () =>
    screen.queryByRole('button', { name: 'Clear all locally saved protocols' });

  it('says that the protocols are being read, politely, until they have been', async () => {
    useProtocolLibraryMock.mockReturnValue({
      protocols: [],
      isLoaded: true,
      status: 'reading',
    });
    const { rerender } = renderPanel();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your protocols are being read.',
    );
    expect(screen.queryByText(/no saved protocols/)).not.toBeInTheDocument();

    useProtocolLibraryMock.mockReturnValue({
      protocols: makeRows(1),
      isLoaded: true,
    });
    rerender(<SavedProtocols {...callbacks} />);
    expect(await screen.findByRole('grid')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(clearAll()).toBeInTheDocument();
  });

  it.each([
    [
      'Architect 8’s protocols are',
      () => ({ protocols: makeRows(1), legacyProtocols: [] }),
    ],
    [
      'its own protocols are',
      () => ({ protocols: [], legacyProtocols: [makeLegacyRow()] }),
    ],
  ])(
    'says below the list that it may not be complete while %s still being read',
    async (_, listed) => {
      const library = { ...listed(), isLoaded: true };
      useProtocolLibraryMock.mockReturnValue({ ...library, status: 'reading' });
      const { rerender } = renderPanel();
      const list = screen.getByRole('grid');
      expect(within(list).getAllByRole('row')).toHaveLength(1);
      const status = screen.getByRole('status');
      expect(status).toHaveTextContent('Your protocols are being read.');
      expect(
        list.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(clearAll()).not.toBeInTheDocument();

      useProtocolLibraryMock.mockReturnValue(library);
      rerender(<SavedProtocols {...callbacks} />);
      await waitFor(() => expect(clearAll()).toBeInTheDocument());
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.getByRole('grid')).toBe(list);
    },
  );

  it('says that they could not be read, and reads them again', async () => {
    const readAgain = vi.fn();
    useProtocolLibraryMock.mockReturnValue({
      protocols: [],
      isLoaded: true,
      status: 'unreadable',
      readAgain,
    });
    const { rerender } = renderPanel();
    const alert = screen.getByRole('alert');
    expect(
      within(alert).getByRole('heading', {
        name: 'Your protocols could not be read',
      }),
    ).toBeInTheDocument();
    expect(alert).not.toHaveTextContent(/Architect 8/);
    expect(screen.queryByText(/no saved protocols/)).not.toBeInTheDocument();
    expect(clearAll()).not.toBeInTheDocument();

    const retry = within(alert).getByRole('button', { name: 'Try again' });
    retry.focus();
    fireEvent.click(retry);
    expect(readAgain).toHaveBeenCalledOnce();

    useProtocolLibraryMock.mockReturnValue({
      protocols: [],
      isLoaded: true,
      status: 'reading',
    });
    rerender(<SavedProtocols {...callbacks} />);
    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('status')).toBeInTheDocument();
    // The focus was in what has gone.
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
  });

  it('shows a new error when another attempt fails at once', async () => {
    useProtocolLibraryMock.mockReturnValue({
      protocols: [],
      isLoaded: true,
      status: 'unreadable',
      readAgain: vi.fn(),
    });
    renderPanel();
    const alert = screen.getByRole('alert');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(alert).not.toBeInTheDocument());
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('still lists Architect 8’s protocols, without the button that clears the others', async () => {
    const legacyProtocols = [makeLegacyRow()];
    useProtocolLibraryMock.mockReturnValue({
      protocols: [],
      legacyProtocols,
      isLoaded: true,
      status: 'unreadable',
    });
    const { rerender } = renderPanel();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The list below contains only your Architect 8 protocols.',
    );
    expect(
      screen.getByRole('gridcell', { name: /Schema 8 Study/ }),
    ).toBeInTheDocument();
    expect(clearAll()).not.toBeInTheDocument();

    useProtocolLibraryMock.mockReturnValue({
      protocols: [],
      legacyProtocols,
      isLoaded: true,
    });
    rerender(<SavedProtocols {...callbacks} />);
    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
    );
    expect(clearAll()).toBeInTheDocument();
  });
});

const makeLegacyRow = (
  overrides: Partial<LegacyStoredProtocolRow> = {},
): LegacyStoredProtocolRow =>
  ({
    id: '0b6c1f8e-6c0e-4d2a-9a51-2f7d3c9e8a10',
    name: 'Schema 8 Study',
    schemaVersion: 8,
    createdAt: 1_000,
    updatedAt: 2_000,
    protocol: {
      schemaVersion: 8,
      description: 'Kept in Architect 8',
      stages: [{}, {}],
      codebook: { node: { person: {} }, edge: {} },
    },
    ...overrides,
  }) as LegacyStoredProtocolRow;

describe('<ProtocolsPanel /> Architect 8 protocols', () => {
  const withLibrary = ({
    protocols = [],
    legacyProtocols = [makeLegacyRow()],
    legacyChoices = [],
  }: {
    protocols?: StoredProtocolRow[];
    legacyProtocols?: LegacyStoredProtocolRow[];
    legacyChoices?: LegacyProtocolChoice[];
  } = {}) =>
    useProtocolLibraryMock.mockReturnValue({
      protocols,
      legacyProtocols,
      legacyChoices,
      isLoaded: true,
    });

  const openActions = async () => {
    fireEvent.click(screen.getByRole('button', { name: /actions for/i }));
    return await screen.findByRole('menu');
  };

  beforeEach(() => {
    bundledLegacyArchitect.current = null;
    openDialogMock.mockClear();
    downloadLegacyProtocolAsNetcanvasMock.mockReset();
    countLegacyAssetsMock.mockReset();
    for (const callback of Object.values(callbacks)) callback.mockReset();
  });

  it('lists them with their schema version and number of stages', () => {
    withLibrary({
      legacyProtocols: [makeLegacyRow({ schemaVersion: 7 })],
    });
    renderPanel();

    const row = screen.getByRole('gridcell', { name: /Schema 8 Study/ });
    expect(within(row).getByText('Schema 7')).toBeInTheDocument();
    expect(within(row).getByText(/, 2 stages$/)).toBeInTheDocument();
  });

  it('merges both libraries, most recently edited first', () => {
    withLibrary({
      protocols: [
        makeProtocolRow({ id: 'newest', name: 'Newest', updatedAt: 3_000 }),
        makeProtocolRow({ id: 'oldest', name: 'Oldest', updatedAt: 1_000 }),
      ],
      legacyProtocols: [makeLegacyRow({ updatedAt: 2_000 })],
    });
    renderPanel();

    expect(
      screen
        .getAllByRole('gridcell')
        .map((option) => option.querySelector('[title]')?.textContent),
    ).toEqual(['Newest', 'Schema 8 Study', 'Oldest']);
  });

  it('opens through the choice, with a focus fallback, when the row is clicked', () => {
    withLibrary();
    renderPanel();

    const row = screen.getByRole('gridcell', { name: /Schema 8 Study/ });
    fireEvent.click(row);

    expect(callbacks.onOpenLegacyProtocol).toHaveBeenCalledExactlyOnceWith(
      makeLegacyRow().id,
      expect.any(Function),
    );
    const resolveFocus = callbacks.onOpenLegacyProtocol.mock
      .calls[0]![1] as () => HTMLElement | null;
    expect(resolveFocus()).toBe(row);
    expect(callbacks.onOpenProtocol).not.toHaveBeenCalled();
  });

  it('offers Upgrade, Download and info, but never Delete or Architect 8 when it is not bundled', async () => {
    withLibrary();
    renderPanel();

    const menu = await openActions();
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Upgrade to schema 9', 'See more info', 'Download']);
  });

  it('offers to open it in Architect 8 when Architect 8 is bundled', async () => {
    bundledLegacyArchitect.current = { version: '8.5.0', path: '/v8/' };
    withLibrary();
    renderPanel();

    const menu = await openActions();
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Open in Architect 8',
      'Upgrade to schema 9',
      'See more info',
      'Download',
    ]);

    fireEvent.click(
      within(menu).getByRole('menuitem', { name: 'Open in Architect 8' }),
    );
    await waitFor(() =>
      expect(callbacks.onOpenInLegacyArchitect).toHaveBeenCalledWith(
        makeLegacyRow().id,
      ),
    );
    expect(callbacks.onOpenLegacyProtocol).not.toHaveBeenCalled();
  });

  it('asks to upgrade from the menu, returning focus to the Actions trigger', async () => {
    withLibrary();
    renderPanel();

    await openMenuItem(/upgrade to schema 9/i);

    await waitFor(() =>
      expect(callbacks.onUpgradeLegacyProtocol).toHaveBeenCalled(),
    );
    const [id, resolveFocus] = callbacks.onUpgradeLegacyProtocol.mock
      .calls[0] as [string, () => HTMLElement | null];
    expect(id).toBe(makeLegacyRow().id);
    expect(resolveFocus()).toBe(
      screen.getByRole('button', { name: /actions for/i }),
    );
  });

  it('downloads it from Architect 8’s library, not this one', async () => {
    downloadLegacyProtocolAsNetcanvasMock.mockResolvedValueOnce(undefined);
    const legacy = makeLegacyRow();
    withLibrary({ legacyProtocols: [legacy] });
    renderPanel();

    await openMenuItem(/download/i);

    await waitFor(() =>
      expect(downloadLegacyProtocolAsNetcanvasMock).toHaveBeenCalledWith(
        legacy,
      ),
    );
    expect(downloadProtocolAsNetcanvasMock).not.toHaveBeenCalled();
  });

  it('holds a departure for Architect 8 until its download has been saved', async () => {
    // The row menu stays usable while a download runs, so "Open in Architect
    // 8" can be chosen before the zip is ready. That leaves by a full page
    // load, which waits on `whenCriticalOperationsSettle`; were the download
    // not counted there, the page would go and take the download with it.
    let finishZip: () => void = () => undefined;
    downloadLegacyProtocolAsNetcanvasMock.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finishZip = resolve;
      }),
    );
    withLibrary();
    renderPanel();

    await openMenuItem(/download/i);
    await waitFor(() =>
      expect(downloadLegacyProtocolAsNetcanvasMock).toHaveBeenCalled(),
    );

    let left = false;
    const leave = async () => {
      await whenCriticalOperationsSettle();
      left = true;
    };
    const leaving = leave();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(left).toBe(false);

    finishZip();
    await leaving;
    expect(left).toBe(true);
  });

  it('names the resources it could not read when its download is refused', async () => {
    downloadLegacyProtocolAsNetcanvasMock.mockRejectedValueOnce(
      new UnresolvedAssetsError(['old-map.png']),
    );
    withLibrary();
    renderPanel();

    await openMenuItem(/download/i);

    await waitFor(() =>
      expect(
        dialogCallWithTitle('Some resources could not be read'),
      ).toBeDefined(),
    );
  });

  it('counts its resources in Architect 8’s library for the info dialog', async () => {
    countLegacyAssetsMock.mockResolvedValueOnce(4);
    withLibrary();
    renderPanel();

    await openMenuItem(/see more info/i);

    const dialog = await screen.findByRole('dialog');
    expect(countLegacyAssetsMock).toHaveBeenCalledWith(makeLegacyRow().id);
    expect(within(dialog).getByText('Kept in Architect 8')).toBeInTheDocument();
    const cells = within(dialog)
      .getAllByRole('row')
      .map((tableRow) => tableRow.textContent);
    expect(cells).toContain('Stages2');
    expect(cells).toContain('Node types1');
    expect(cells).toContain('Assets4');
  });
});
