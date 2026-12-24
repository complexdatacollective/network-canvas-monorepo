import { Toast } from '@base-ui/react/toast';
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

import { ToolbarButton } from '@codaco/fresco-ui/SegmentedToolbar';
import { EditorHostProvider } from '@codaco/protocol-builder/host/EditorHostProvider';
import { createMemoryEditorHost } from '@codaco/protocol-builder/testing/memoryEditorHost';
import { fixtureProtocol } from '@codaco/protocol-builder/testing/protocolFixture';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { renderQueuedMessage } from '~/test/renderQueuedMessage';

import { ActionToolbarProvider } from '../ProjectNav/ActionToolbar';
import ProjectActions from '../ProjectNav/ProjectActions';

const mockNavigate = vi.fn();
const mockLocation = vi.fn(() => '/protocol');

vi.mock('wouter', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('wouter');
  return {
    ...actual,
    useLocation: () => [mockLocation(), mockNavigate],
  };
});

const openDialogMock = globalThis.__architectDialogMocks.openDialog;

// The real thunks return what the activation did, which useProtocolUndoRedo
// turns into its polite announcement — so the mocks are thunks returning an
// outcome, not plain actions.
const undoMock = vi.fn(() => ({ applied: true, navigatedTo: null }));
const redoMock = vi.fn(() => ({ applied: true, navigatedTo: null }));
const clearActiveProtocolMock = vi.fn(() => ({
  type: 'activeProtocol/clearActiveProtocol',
}));

vi.mock('~/ducks/modules/activeProtocol', () => ({
  // useProtocolUndoRedo dispatches the navigation-aware variants on the main timeline.
  undoWithNavigation: () => () => undoMock(),
  redoWithNavigation: () => () => redoMock(),
  clearActiveProtocol: () => clearActiveProtocolMock(),
  updateProtocolName: vi.fn((args: unknown) => ({
    type: 'activeProtocol/updateProtocolName',
    payload: args,
  })),
  updateProtocolDescription: vi.fn((args: unknown) => ({
    type: 'activeProtocol/updateProtocolDescription',
    payload: args,
  })),
}));

const exportUnwrap = vi.fn();
// Records the protocol the export would write, not the thunk's argument: the
// real thunk falls back to the active protocol when given no override, and
// the mock does the same so the record says which protocol reaches the file.
const exportNetcanvasMock = vi.fn(
  (_protocol: CurrentProtocol, _protocolId: string | undefined) => ({
    type: 'webUserActions/exportNetcanvas',
    unwrap: exportUnwrap,
  }),
);

vi.mock('~/ducks/modules/userActions/userActions', () => ({
  exportNetcanvas:
    (options: { protocol?: CurrentProtocol; protocolId?: string } = {}) =>
    (
      _dispatch: unknown,
      getState: () => {
        app: { activeProtocolId: string };
        activeProtocol: { present: CurrentProtocol };
      },
    ) =>
      exportNetcanvasMock(
        options.protocol ?? getState().activeProtocol.present,
        options.protocolId ?? getState().app.activeProtocolId,
      ),
}));

const sourceAuthoringMock = vi.hoisted(() => ({
  enabled: false,
  saveProtocolSource: vi.fn(),
}));

vi.mock('~/templates/source-authoring', () => ({
  get isProtocolSourceAuthoringEnabled() {
    return sourceAuthoringMock.enabled;
  },
  saveProtocolSource: (...args: unknown[]) =>
    sourceAuthoringMock.saveProtocolSource(...args),
}));

const protocolLibraryMock = vi.hoisted(() => ({
  getStoredProtocol: vi.fn(),
}));

vi.mock('~/utils/protocolLibrary', () => ({
  getStoredProtocol: (...args: unknown[]) =>
    protocolLibraryMock.getStoredProtocol(...args),
}));

const protocol: CurrentProtocol = {
  name: 'Test',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  stages: [],
  codebook: {
    node: {},
    edge: {},
    ego: {},
  },
  assetManifest: {},
};

const createTestStore = ({
  activeProtocolId = 'protocol-1',
  canUndo = true,
  canRedo = true,
} = {}) =>
  configureStore({
    reducer: {
      app: (
        state = {
          activeProtocolId,
        },
      ) => state,
      activeProtocol: (
        state = {
          past: canUndo ? [{}] : [],
          present: protocol,
          future: canRedo ? [{}] : [],
        },
      ) => state,
      // ProjectActions now reads draft undo/redo state via useProtocolUndoRedo.
      // On the '/protocol' route the draft scope is inactive, but the hook
      // still reads these selectors unconditionally, so the slice must exist.
    },
  });

type TestStore = ReturnType<typeof createTestStore>;

const editorHost = createMemoryEditorHost({ protocol: fixtureProtocol() });

const wrap = (store: TestStore) => {
  return ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <Toast.Provider>
        <ActionToolbarProvider>
          <EditorHostProvider host={editorHost}>{children}</EditorHostProvider>
        </ActionToolbarProvider>
      </Toast.Provider>
    </Provider>
  );
};

// Download and Send to Interviewer live in the Export menu, which renders its
// items only while open.
const chooseExportItem = async (name: RegExp) => {
  fireEvent.click(screen.getByRole('button', { name: /^export$/i }));
  fireEvent.click(await screen.findByRole('menuitem', { name }));
};

describe('<ProjectActions />', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockLocation.mockReturnValue('/protocol');
    undoMock.mockClear();
    redoMock.mockClear();
    clearActiveProtocolMock.mockClear();
    exportNetcanvasMock.mockClear();
    exportUnwrap.mockReset();
    openDialogMock.mockClear();
    sourceAuthoringMock.enabled = false;
    sourceAuthoringMock.saveProtocolSource.mockReset();
    protocolLibraryMock.getStoredProtocol.mockReset();
    protocolLibraryMock.getStoredProtocol.mockResolvedValue(undefined);
  });

  it('dispatches undo when the Undo button is clicked', () => {
    const store = createTestStore();
    render(<ProjectActions />, { wrapper: wrap(store) });

    fireEvent.click(screen.getByRole('button', { name: /undo/i }));
    expect(undoMock).toHaveBeenCalledTimes(1);
  });

  it('dispatches redo when the Redo button is clicked', () => {
    const store = createTestStore();
    render(<ProjectActions />, { wrapper: wrap(store) });

    fireEvent.click(screen.getByRole('button', { name: /redo/i }));
    expect(redoMock).toHaveBeenCalledTimes(1);
  });

  it('hides history actions when neither undo nor redo is available', () => {
    const store = createTestStore({ canUndo: false, canRedo: false });
    render(<ProjectActions />, { wrapper: wrap(store) });

    expect(screen.queryByRole('button', { name: /undo/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /redo/i })).toBeNull();
    // Nor a separator with nothing before it.
    expect(
      within(screen.getByRole('toolbar', { name: 'Navigation' })).queryByRole(
        'separator',
      ),
    ).toBeNull();
  });

  it('keeps both history controls visible and disables only the unavailable action', () => {
    const store = createTestStore({ canUndo: true, canRedo: false });
    render(<ProjectActions />, { wrapper: wrap(store) });

    const navigation = screen.getByRole('toolbar', { name: 'Navigation' });
    expect(
      within(navigation).getByRole('button', { name: /undo/i }),
    ).not.toHaveAttribute('aria-disabled', 'true');
    expect(
      within(navigation).getByRole('button', { name: /redo/i }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(within(navigation).getAllByRole('separator')).toHaveLength(1);
  });

  const buttonNames = (toolbar: string) =>
    within(screen.getByRole('toolbar', { name: toolbar }))
      .getAllByRole('button')
      .map((button) => {
        // Without the hidden text that describes the button.
        const shown = button.cloneNode(true) as HTMLElement;
        for (const hidden of shown.querySelectorAll('[hidden]')) {
          hidden.remove();
        }
        return button.getAttribute('aria-label') ?? shown.textContent;
      });

  it('puts the actions of the Stages page in one toolbar and the navigation in the other', () => {
    const store = createTestStore();
    render(<ProjectActions />, { wrapper: wrap(store) });

    expect(buttonNames('Actions')).toEqual([
      'Preview',
      'Preview settings',
      'Export',
      'Feedback',
    ]);
    expect(
      within(screen.getByRole('toolbar', { name: 'Actions' })).queryByRole(
        'separator',
      ),
    ).toBeNull();
    expect(buttonNames('Navigation')).toEqual([
      'Undo',
      'Redo',
      'Close protocol',
    ]);
  });

  it.each([
    '/protocol/assets',
    '/protocol/codebook',
    '/protocol/experiments',
    '/protocol/localization',
    '/protocol/summary',
  ])('does not offer Export or Preview on %s', (route) => {
    mockLocation.mockReturnValue(route);
    const store = createTestStore();
    render(<ProjectActions />, { wrapper: wrap(store) });

    expect(buttonNames('Actions')).toEqual(['Feedback']);
    expect(buttonNames('Navigation')).toEqual([
      'Undo',
      'Redo',
      'Return to Stages',
    ]);
  });

  // The `report` mode gates authoring only. History recovery is not authoring,
  // and #1389 requires undo/redo to work identically on every page carrying the
  // toolbar — Summary included.
  it('keeps undo/redo available on a report page', () => {
    const store = createTestStore();
    render(<ProjectActions mode="report" />, { wrapper: wrap(store) });

    fireEvent.click(screen.getByRole('button', { name: /undo/i }));
    expect(undoMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /redo/i }));
    expect(redoMock).toHaveBeenCalledTimes(1);
  });

  it('hides save-to-source on a report page', async () => {
    sourceAuthoringMock.enabled = true;
    protocolLibraryMock.getStoredProtocol.mockResolvedValueOnce({
      id: 'protocol-1',
      name: 'Test',
      protocol,
      schemaVersion: 9,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      sourceRef: { kind: 'sample', id: 'sample' },
    });
    const store = createTestStore();

    render(<ProjectActions mode="report" />, { wrapper: wrap(store) });

    // The source ref resolves asynchronously; wait for the point at which a
    // writable page would have shown the action.
    await waitFor(() => {
      expect(protocolLibraryMock.getStoredProtocol).toHaveBeenCalled();
    });
    expect(
      screen.queryByRole('button', { name: /save to source/i }),
    ).toBeNull();
  });

  // The other kind of read-only: another tab owns the saved copy, so a history
  // operation would rewind the screen and be dropped on the way to disk.
  it('offers no undo or redo when the protocol cannot be saved from here', () => {
    const store = createTestStore();
    render(<ProjectActions mode="locked" />, { wrapper: wrap(store) });

    expect(screen.queryByRole('button', { name: /undo/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /redo/i })).toBeNull();
    expect(
      screen.getByRole('button', { name: /^export$/i }),
    ).toBeInTheDocument();
  });

  it('announces an applied undo in a live region', () => {
    const store = createTestStore();
    render(<ProjectActions />, { wrapper: wrap(store) });

    fireEvent.click(screen.getByRole('button', { name: /undo/i }));

    expect(screen.getByRole('status')).toHaveTextContent('Change undone.');
  });

  it('says nothing when the timeline refused the operation', () => {
    undoMock.mockReturnValueOnce({ applied: false, navigatedTo: null });
    const store = createTestStore();
    render(<ProjectActions />, { wrapper: wrap(store) });

    fireEvent.click(screen.getByRole('button', { name: /undo/i }));

    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('renders additional page actions separately from Undo/Redo', () => {
    const store = createTestStore();
    render(
      <ProjectActions
        additionalActions={
          <ToolbarButton onClick={vi.fn()}>Print</ToolbarButton>
        }
      />,
      { wrapper: wrap(store) },
    );

    expect(screen.getByRole('button', { name: /print/i })).toBeInTheDocument();
    expect(screen.getByRole('toolbar', { name: 'Actions' })).toContainElement(
      screen.getByRole('button', { name: /print/i }),
    );
    expect(
      screen.getByRole('toolbar', { name: 'Navigation' }),
    ).toContainElement(screen.getByRole('button', { name: /undo/i }));
  });

  it('offers Download, then Send to Interviewer, from the Export menu', async () => {
    const store = createTestStore();
    render(<ProjectActions />, { wrapper: wrap(store) });

    fireEvent.click(screen.getByRole('button', { name: /^export$/i }));
    const menu = await screen.findByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Download', 'Send to Interviewer']);
  });

  it('shows Downloading... then Downloaded on the Export button during a download', async () => {
    const store = createTestStore();
    exportUnwrap.mockResolvedValueOnce({ skippedAssets: [] });

    render(<ProjectActions />, { wrapper: wrap(store) });

    await chooseExportItem(/^download$/i);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /downloaded/i }),
      ).toBeInTheDocument();
    });
    expect(exportNetcanvasMock).toHaveBeenCalled();
  });

  // The saved copy is what a tab that no longer holds the cross-tab lock may
  // offer: its own buffer is a snapshot from before the owning tab started
  // saving over the library row.
  it('exports the saved library copy, not the tab buffer, when the protocol is locked', async () => {
    const savedProtocol: CurrentProtocol = {
      ...protocol,
      name: 'Saved in library',
    };
    protocolLibraryMock.getStoredProtocol.mockResolvedValue({
      id: 'protocol-1',
      name: savedProtocol.name,
      protocol: savedProtocol,
      schemaVersion: 8,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    exportUnwrap.mockResolvedValueOnce({ status: 'exported' });
    const store = createTestStore();

    render(<ProjectActions mode="locked" />, { wrapper: wrap(store) });

    await chooseExportItem(/^download$/i);

    await waitFor(() => {
      expect(exportNetcanvasMock).toHaveBeenCalledTimes(1);
    });
    expect(protocolLibraryMock.getStoredProtocol).toHaveBeenCalledWith(
      'protocol-1',
    );
    expect(exportNetcanvasMock).toHaveBeenCalledWith(
      savedProtocol,
      'protocol-1',
    );
    expect(exportNetcanvasMock).not.toHaveBeenCalledWith(protocol);
  });

  it('exports the tab buffer when the protocol is not locked', async () => {
    protocolLibraryMock.getStoredProtocol.mockResolvedValue({
      id: 'protocol-1',
      name: 'Saved in library',
      protocol: { ...protocol, name: 'Saved in library' },
      schemaVersion: 8,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    exportUnwrap.mockResolvedValueOnce({ status: 'exported' });
    const store = createTestStore();

    render(<ProjectActions />, { wrapper: wrap(store) });

    await chooseExportItem(/^download$/i);

    await waitFor(() => {
      expect(exportNetcanvasMock).toHaveBeenCalledTimes(1);
    });
    expect(exportNetcanvasMock).toHaveBeenCalledWith(protocol, 'protocol-1');
    expect(protocolLibraryMock.getStoredProtocol).not.toHaveBeenCalled();
  });

  it('goes to the start screen when Close protocol is clicked', () => {
    const store = createTestStore();
    render(<ProjectActions />, { wrapper: wrap(store) });

    fireEvent.click(screen.getByRole('button', { name: /close protocol/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it.each([
    '/protocol/assets',
    '/protocol/codebook',
    '/protocol/localization',
    '/protocol/summary',
  ])('returns from %s to the timeline', (route) => {
    mockLocation.mockReturnValue(route);
    const store = createTestStore();
    render(<ProjectActions />, { wrapper: wrap(store) });

    fireEvent.click(screen.getByRole('button', { name: /Return to Stages/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/protocol');
    expect(
      screen.queryByRole('button', { name: /close protocol/i }),
    ).toBeNull();
  });

  it('hides save-to-source outside source authoring mode', () => {
    const store = createTestStore();
    render(<ProjectActions />, { wrapper: wrap(store) });

    expect(
      screen.queryByRole('button', { name: /save to source/i }),
    ).toBeNull();
  });

  it('saves the active source-linked protocol when authoring mode is enabled', async () => {
    sourceAuthoringMock.enabled = true;
    protocolLibraryMock.getStoredProtocol.mockResolvedValueOnce({
      id: 'protocol-1',
      name: 'Test',
      protocol,
      schemaVersion: 9,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      sourceRef: { kind: 'sample', id: 'sample' },
    });
    sourceAuthoringMock.saveProtocolSource.mockResolvedValueOnce({
      ok: true,
      writtenProtocolPath: 'sample/protocol.json',
      writtenAssets: [],
      removedAssets: [],
    });
    const store = createTestStore();

    render(<ProjectActions />, { wrapper: wrap(store) });

    const saveButton = await screen.findByRole('button', {
      name: /save to source/i,
    });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(sourceAuthoringMock.saveProtocolSource).toHaveBeenCalledWith({
        sourceRef: { kind: 'sample', id: 'sample' },
        protocol,
        protocolId: 'protocol-1',
      });
    });

    const successCall = openDialogMock.mock.calls.find(
      ([config]) =>
        (config as { type?: string; title?: ReactNode }).type ===
          'acknowledge' &&
        renderQueuedMessage(
          (config as { type?: string; title?: ReactNode }).title,
        ) === 'Protocol source saved',
    );
    expect(successCall).toBeDefined();
  });
});
